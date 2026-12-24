"use strict";

const {
	joinVoiceChannel,
	createAudioPlayer,
	createAudioResource,
	AudioPlayerStatus,
	VoiceConnectionStatus,
	entersState,
	StreamType,
	NoSubscriberBehavior,
} = require("@discordjs/voice");
const { ChannelType, PermissionsBitField } = require("discord.js");
const { getLogger } = require("../logger");
const { MusicQueue } = require("./queue");
const { resolveTrack, resolveTracks, streamTrack, relatedTrack } = require("./resolve");
const { ensureFfmpegEnv } = require("./ffmpeg");
const { formatNowPlaying } = require("./format");
const { getSettings } = require("./settings");

const log = getLogger("MusicPlayer");

// guildId → GuildPlayer. Each shard process owns its own guilds, so an
// in-memory map is enough; a guild never lives on two shards at once.
const players = new Map();

const IDLE_LEAVE_MS = 60_000;
const EMPTY_LEAVE_MS = 30_000;
const DEFAULT_VOLUME = 80;

class GuildPlayer {
	constructor(guildId) {
		this.guildId = guildId;
		this.queue = new MusicQueue();
		this.connection = null;
		this.audioPlayer = createAudioPlayer({
			behaviors: { noSubscriber: NoSubscriberBehavior.Play },
		});
		this.voiceChannelId = null;
		this.textChannelId = null;
		this.volume = DEFAULT_VOLUME;
		this.loop = "off";
		this.paused = false;
		this.resource = null;
		this.streamProcess = null;
		this.idleTimer = null;
		this.emptyTimer = null;
		this.starting = false;
		this.skipping = false;
		this.destroyed = false;
		this.hasStarted = false;
		this.client = null;
		this.filters = {};
		this.autoplay = false;
		this.stay247 = false;
		this.announceEnabled = true;
		this.seekBase = 0;
		this.startedAt = 0;
		this.pausedAt = 0;
		this.leaveAfterCurrent = false;
		this.votes = new Set();
		this.maxTrackSeconds = null;

		this.audioPlayer.on(AudioPlayerStatus.Idle, () => {
			if (this.destroyed || !this.hasStarted) return;
			this.onTrackEnd().catch((err) => log.error("Track end failed:", err));
		});
		this.audioPlayer.on("error", (err) => {
			if (this.destroyed) return;
			log.error("Audio player error:", err);
			this.announce(`Playback failed for **${this.queue.current?.title || "that track"}**. Skipping it.`);
			this.onTrackEnd({ failed: true }).catch((error) =>
				log.error("Recovery after playback error failed:", error),
			);
		});
	}

	elapsedSeconds() {
		if (!this.queue.current) return 0;
		if (this.paused) {
			return this.seekBase + Math.max(0, (this.pausedAt - this.startedAt) / 1000);
		}
		if (!this.startedAt) return this.seekBase;
		return this.seekBase + Math.max(0, (Date.now() - this.startedAt) / 1000);
	}

	announce(text) {
		if (!this.announceEnabled || !this.client || !this.textChannelId) return;
		const channel = this.client.channels.cache.get(this.textChannelId);
		if (!channel || !channel.isTextBased()) return;
		const { buildMessage } = require("../v2Reply");
		channel.send(buildMessage(text)).catch(() => {});
	}

	clearTimers() {
		if (this.idleTimer) clearTimeout(this.idleTimer);
		if (this.emptyTimer) clearTimeout(this.emptyTimer);
		this.idleTimer = null;
		this.emptyTimer = null;
	}

	killStream() {
		if (this.streamProcess) {
			try {
				this.streamProcess.stdout?.destroy();
			} catch {
				/* already gone */
			}
			try {
				if (!this.streamProcess.killed) this.streamProcess.kill("SIGKILL");
			} catch {
				/* already gone */
			}
		}
		this.streamProcess = null;
	}

	async connect(voiceChannel) {
		ensureFfmpegEnv();
		this.voiceChannelId = voiceChannel.id;
		this.connection = joinVoiceChannel({
			channelId: voiceChannel.id,
			guildId: voiceChannel.guild.id,
			adapterCreator: voiceChannel.guild.voiceAdapterCreator,
			selfDeaf: true,
		});
		this.connection.subscribe(this.audioPlayer);
		this.connection.on(VoiceConnectionStatus.Disconnected, async () => {
			try {
				await Promise.race([
					entersState(this.connection, VoiceConnectionStatus.Signalling, 5_000),
					entersState(this.connection, VoiceConnectionStatus.Connecting, 5_000),
				]);
			} catch {
				this.destroy();
			}
		});
		await entersState(this.connection, VoiceConnectionStatus.Ready, 20_000);
	}

	async playCurrent({ announce = true, seek = 0 } = {}) {
		const track = this.queue.current;
		if (!track) {
			this.scheduleIdleLeave();
			return;
		}

		this.clearTimers();
		this.killStream();
		this.starting = true;
		this.votes = new Set();
		try {
			const streamed = await streamTrack(track, { seek, filters: this.filters });
			this.streamProcess = streamed.process;
			const resource = createAudioResource(streamed.input, {
				inlineVolume: true,
				inputType: streamed.raw ? StreamType.Raw : StreamType.Arbitrary,
				metadata: track,
			});
			if (resource.volume) {
				resource.volume.setVolume(this.volume / 100);
			}
			this.resource = resource;
			this.paused = false;
			this.hasStarted = true;
			this.seekBase = seek;
			this.startedAt = Date.now();
			this.pausedAt = 0;
			// Allow Idle/error handlers to advance if the stream dies immediately.
			this.starting = false;
			this.audioPlayer.play(resource);
			if (announce) this.announce(formatNowPlaying(this));
			this.recordHistory(track).catch(() => {});
		} catch (err) {
			this.starting = false;
			log.error("Failed to start track:", err);
			this.announce(`Playback failed for **${track.title}**. Skipping it.`);
			await this.onTrackEnd({ failed: true });
		}
	}

	async recordHistory(track) {
		const prisma = this.client?.db?.prisma;
		if (!prisma?.musicHistory || !track) return;
		await prisma.musicHistory.create({
			data: {
				guildId: this.guildId,
				userId: track.requestedBy || "unknown",
				title: track.title,
				webpageUrl: String(track.webpageUrl || ""),
				duration: track.duration,
			},
		});
	}

	async onTrackEnd({ failed = false } = {}) {
		if (this.starting) return;
		this.killStream();
		const skipped = failed || this.skipping;
		this.skipping = false;
		const finished = this.queue.current;
		const next = this.queue.advance({
			loop: failed ? "off" : this.loop,
			skipped,
		});
		if (this.leaveAfterCurrent) {
			this.announce("That was the last hop. Leaving the voice channel.");
			this.destroy();
			return;
		}
		if (!next) {
			if (this.autoplay && finished) {
				const related = await relatedTrack(finished, this.client?.user?.id);
				if (related) {
					this.queue.current = related;
					this.announce(`Autoplay hopped to **${related.title}**.`);
					await this.playCurrent();
					return;
				}
			}
			this.announce("Queue finished.");
			this.scheduleIdleLeave();
			return;
		}
		await this.playCurrent();
	}

	scheduleIdleLeave() {
		if (this.stay247) return;
		this.clearTimers();
		this.idleTimer = setTimeout(() => {
			this.announce("Leaving the voice channel because nothing is playing.");
			this.destroy();
		}, IDLE_LEAVE_MS);
	}

	scheduleEmptyLeave() {
		if (this.stay247) return;
		if (this.emptyTimer) return;
		this.emptyTimer = setTimeout(() => {
			this.announce("Leaving the voice channel because nobody else is here.");
			this.destroy();
		}, EMPTY_LEAVE_MS);
	}

	cancelEmptyLeave() {
		if (this.emptyTimer) clearTimeout(this.emptyTimer);
		this.emptyTimer = null;
	}

	tooLong(track) {
		return (
			this.maxTrackSeconds &&
			Number.isFinite(track.duration) &&
			track.duration > this.maxTrackSeconds
		);
	}

	async enqueueAndMaybeStart(track, { insert = false } = {}) {
		if (this.tooLong(track)) return { error: "too_long", track };
		const idle = !this.queue.current;
		if (idle) {
			this.queue.current = track;
			await this.playCurrent({ announce: false });
			return { started: true, position: 0, track };
		}
		const result = insert ? this.queue.insertNext(track) : this.queue.enqueue(track);
		return { started: false, ...result };
	}

	async enqueueMany(tracks, { insert = false } = {}) {
		const results = [];
		for (const track of tracks) {
			const result = await this.enqueueAndMaybeStart(track, { insert });
			if (result.error === "full") return { error: "full", results };
			if (result.error === "too_long") continue;
			results.push(result);
		}
		return { results };
	}

	skip() {
		if (!this.queue.current) return { error: "nothing" };
		const skipped = this.queue.current;
		this.skipping = true;
		this.killStream();
		this.audioPlayer.stop(true);
		return { skipped };
	}

	async skipTo(position) {
		const result = this.queue.skipTo(position);
		if (result.error) return result;
		this.skipping = true;
		this.killStream();
		this.starting = true;
		this.audioPlayer.stop(true);
		this.starting = false;
		await this.playCurrent();
		return result;
	}

	async previous() {
		const result = this.queue.previous();
		if (result.error) return result;
		this.skipping = true;
		this.killStream();
		this.starting = true;
		this.audioPlayer.stop(true);
		this.starting = false;
		await this.playCurrent();
		return result;
	}

	async seekTo(seconds) {
		if (!this.queue.current) return { error: "nothing" };
		const duration = this.queue.current.duration;
		let target = Math.max(0, Number(seconds) || 0);
		if (Number.isFinite(duration) && duration > 0) {
			target = Math.min(target, Math.max(0, duration - 1));
		}
		await this.playCurrent({ announce: false, seek: target });
		return { seconds: target };
	}

	async restartTrack() {
		if (!this.queue.current) return { error: "nothing" };
		await this.seekTo(0);
		return { ok: true };
	}

	pause() {
		if (!this.queue.current) return { error: "nothing" };
		if (this.paused) return { error: "already_paused" };
		const ok = this.audioPlayer.pause();
		if (!ok) return { error: "nothing" };
		this.paused = true;
		this.pausedAt = Date.now();
		return { ok: true };
	}

	resume() {
		if (!this.queue.current) return { error: "nothing" };
		if (!this.paused) return { error: "not_paused" };
		const ok = this.audioPlayer.unpause();
		if (!ok) return { error: "nothing" };
		this.paused = false;
		this.startedAt = Date.now() - (this.pausedAt - this.startedAt);
		this.pausedAt = 0;
		return { ok: true };
	}

	async applyFilters() {
		if (!this.queue.current) return;
		await this.playCurrent({ announce: false, seek: this.elapsedSeconds() });
	}

	setVolume(level) {
		this.volume = level;
		if (this.resource?.volume) {
			this.resource.volume.setVolume(level / 100);
		}
	}

	stopAndLeave() {
		this.destroy();
	}

	destroy() {
		this.destroyed = true;
		this.clearTimers();
		this.killStream();
		try {
			this.audioPlayer.stop(true);
		} catch {
			/* ignore */
		}
		try {
			this.connection?.destroy();
		} catch {
			/* ignore */
		}
		this.connection = null;
		this.queue = new MusicQueue();
		this.resource = null;
		this.paused = false;
		players.delete(this.guildId);
	}
}

function getPlayer(guildId) {
	return players.get(guildId) || null;
}

function getOrCreatePlayer(guildId) {
	let player = players.get(guildId);
	if (!player) {
		player = new GuildPlayer(guildId);
		players.set(guildId, player);
	}
	return player;
}

function memberVoiceChannel(message) {
	return message.member?.voice?.channel || null;
}

function botVoiceChannel(message) {
	const me = message.guild?.members?.me;
	return me?.voice?.channel || null;
}

function voicePermissionError(voiceChannel, me) {
	const perms = voiceChannel.permissionsFor(me);
	if (!perms) return "I can't see that voice channel.";
	const missing = [];
	if (!perms.has(PermissionsBitField.Flags.ViewChannel)) missing.push("View Channel");
	if (!perms.has(PermissionsBitField.Flags.Connect)) missing.push("Connect");
	if (!perms.has(PermissionsBitField.Flags.Speak)) missing.push("Speak");
	if (!missing.length) return null;
	return `I need **${missing.join("**, **")}** in ${voiceChannel} to play music.`;
}

/**
 * Shared checks for music commands that need the caller in a voice channel.
 * Control commands also require the caller to be in the same channel as Cassie.
 */
function isDj(message, settings, player) {
	if (!settings?.djRoleId) return true;
	if (message.member?.permissions?.has(PermissionsBitField.Flags.ManageGuild)) return true;
	if (message.member?.roles?.cache?.has(settings.djRoleId)) return true;
	if (player?.queue?.current?.requestedBy === message.author.id) return true;
	return false;
}

async function applyGuildSettings(player, message) {
	const settings = await getSettings(message.client?.db?.prisma, message.guild.id);
	player.stay247 = Boolean(settings.stay247);
	if (!player.hasStarted) {
		player.autoplay = Boolean(settings.autoplay);
		player.volume = settings.defaultVolume || DEFAULT_VOLUME;
	}
	player.announceEnabled = settings.announce !== false;
	player.maxTrackSeconds = settings.maxTrackSeconds || null;
	return settings;
}

function voteSkipNeeded(listenerCount, percent) {
	const listeners = Math.max(1, listenerCount);
	return Math.max(1, Math.ceil((listeners * percent) / 100));
}

async function requireSession(message, { join = false, control = false, dj = false } = {}) {
	if (!message.guild) {
		return { error: "Music commands only work in a server." };
	}

	const voiceChannel = memberVoiceChannel(message);
	if (!voiceChannel) {
		return { error: "Hop into a voice channel first." };
	}

	if (
		voiceChannel.type !== ChannelType.GuildVoice &&
		voiceChannel.type !== ChannelType.GuildStageVoice
	) {
		return { error: "Join a regular voice channel first." };
	}

	const me = message.guild.members.me || (await message.guild.members.fetchMe());
	const permError = voicePermissionError(voiceChannel, me);
	if (permError) return { error: permError };

	const player = getPlayer(message.guild.id);
	const botChannel = botVoiceChannel(message);

	if (botChannel && botChannel.id !== voiceChannel.id) {
		return {
			error: `I'm already in ${botChannel}. Join that channel to use music controls.`,
		};
	}

	if (control && !player) {
		return { error: "Nothing is playing." };
	}

	const settings = await getSettings(message.client?.db?.prisma, message.guild.id);
	if (dj && !isDj(message, settings, player)) {
		return { error: "Only the DJ, a manager, or whoever queued this song can do that." };
	}

	if (join) {
		const session = getOrCreatePlayer(message.guild.id);
		session.client = message.client;
		session.textChannelId = message.channelId;
		await applyGuildSettings(session, message);
		if (!session.connection || session.voiceChannelId !== voiceChannel.id) {
			try {
				await session.connect(voiceChannel);
			} catch (err) {
				log.error("Failed to join voice:", err);
				session.destroy();
				return { error: "I couldn't hop into your voice channel. Try again in a moment." };
			}
		}
		return { player: session, voiceChannel, settings };
	}

	if (!player) {
		return { error: "Nothing is playing." };
	}

	player.client = message.client;
	player.textChannelId = message.channelId;
	await applyGuildSettings(player, message);
	return { player, voiceChannel, settings };
}

async function handleVoiceState(client, oldState, newState) {
	const guildId = newState.guild?.id || oldState.guild?.id;
	if (!guildId) return;
	const player = getPlayer(guildId);
	if (!player) return;

	const botId = client.user?.id;
	const memberId = newState.id || oldState.id;

	if (memberId === botId) {
		if (!newState.channelId) {
			player.destroy();
			return;
		}
		player.voiceChannelId = newState.channelId;
		return;
	}

	const channelId = player.voiceChannelId;
	if (!channelId) return;
	const channel =
		newState.guild?.channels.cache.get(channelId) ||
		oldState.guild?.channels.cache.get(channelId);
	if (!channel) return;

	const humans = channel.members.filter((member) => !member.user.bot);
	if (humans.size === 0) player.scheduleEmptyLeave();
	else player.cancelEmptyLeave();
}

module.exports = {
	players,
	getPlayer,
	getOrCreatePlayer,
	requireSession,
	resolveTrack,
	resolveTracks,
	handleVoiceState,
	voteSkipNeeded,
	isDj,
	DEFAULT_VOLUME,
};
