"use strict";

const { URL } = require("url");
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");
const { spawn } = require("child_process");
const youtubedl = require("youtube-dl-exec");
const { getLogger } = require("../logger");
const { resolveFfmpegPath } = require("./ffmpeg");
const { buildFilterGraph } = require("./filters");
const { isSpotifyUrl, resolveSpotifyQueries } = require("./spotify");

const log = getLogger("MusicResolve");

const DIRECT_EXT = /\.(mp3|ogg|oga|opus|wav|flac|m4a|aac|webm|mp4)(\?|$)/i;
const YOUTUBE_HOST = /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/i;
const BLOCKED_HOST = /(^|\.)tidal\.com$|(^|\.)deezer\.com$|(^|\.)music\.apple\.com$/i;
const LOCAL_ROOT = path.resolve(__dirname, "..", "..", "data", "music");
const MAX_PLAYLIST = 50;

function isHttpUrl(value) {
	try {
		const parsed = new URL(value);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

function looksLikeDirectMedia(url) {
	try {
		const parsed = new URL(url);
		return DIRECT_EXT.test(parsed.pathname);
	} catch {
		return false;
	}
}

function isYoutubeUrl(url) {
	try {
		return YOUTUBE_HOST.test(new URL(url).hostname);
	} catch {
		return false;
	}
}

function isBlockedHostedCatalog(url) {
	try {
		return BLOCKED_HOST.test(new URL(url).hostname);
	} catch {
		return false;
	}
}

function isAudioAttachment(attachment) {
	if (!attachment) return false;
	const name = String(attachment.name || attachment.url || "");
	const type = String(attachment.contentType || "");
	return type.startsWith("audio/") || DIRECT_EXT.test(name);
}

function resolveLocalPath(input) {
	const raw = String(input || "").trim();
	if (!raw || isHttpUrl(raw)) return null;
	const candidate = path.resolve(LOCAL_ROOT, raw.replace(/^[/\\]+/, ""));
	if (!candidate.startsWith(LOCAL_ROOT + path.sep) && candidate !== LOCAL_ROOT) {
		return null;
	}
	if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return null;
	if (!DIRECT_EXT.test(candidate)) return null;
	return candidate;
}

function looksLikePlaylist(url) {
	try {
		const parsed = new URL(url);
		return parsed.searchParams.has("list") || /\/(playlist|sets|album)\b/i.test(parsed.pathname);
	} catch {
		return false;
	}
}

function firstAttachment(message) {
	const attachments = message?.attachments;
	if (!attachments) return null;
	if (typeof attachments.find === "function") {
		return attachments.find(isAudioAttachment) || null;
	}
	return [...(attachments.values?.() || [])].find(isAudioAttachment) || null;
}

function friendlyExtractorError(err) {
	const text = String(err?.stderr || err?.message || err || "");
	if (/sign in to confirm|not a bot|confirm you.re not a bot/i.test(text)) {
		return "YouTube blocked this host. Try a SoundCloud link, a direct audio URL, or a search that SoundCloud can find.";
	}
	if (/ffmpeg|ffprobe/i.test(text) && /not found|ENOENT/i.test(text)) {
		return "Playback needs FFmpeg on this host.";
	}
	if (/video unavailable|private video|removed/i.test(text)) {
		return "That track is unavailable.";
	}
	return null;
}

async function dumpInfo(query, extra = {}) {
	return youtubedl(query, {
		dumpSingleJson: true,
		noWarnings: true,
		skipDownload: true,
		noCheckCertificates: true,
		noPlaylist: true,
		preferFreeFormats: true,
		...extra,
	});
}

function firstEntry(info) {
	if (!info) return null;
	if (Array.isArray(info.entries)) {
		return info.entries.find(Boolean) || null;
	}
	return info;
}

function trackFromInfo(info, requestedBy, source) {
	if (!info) return null;
	const title = info.title || info.fulltitle || info.id || "Unknown track";
	const webpageUrl = info.webpage_url || info.original_url || info.url;
	if (!webpageUrl) return null;
	return {
		title: String(title).slice(0, 200),
		webpageUrl,
		streamUrl: info.url && isHttpUrl(info.url) ? info.url : webpageUrl,
		duration: Number.isFinite(info.duration) ? Math.round(info.duration) : null,
		source: source || info.extractor_key || info.extractor || "unknown",
		requestedBy: requestedBy || null,
		direct: false,
	};
}

async function resolveDirectUrl(url, requestedBy) {
	let title = url;
	try {
		title = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || url);
	} catch {
		/* keep the raw url as the title */
	}
	return {
		title: String(title).slice(0, 200),
		webpageUrl: url,
		streamUrl: url,
		duration: null,
		source: "direct",
		requestedBy: requestedBy || null,
		direct: true,
	};
}

async function resolveWithYtDlp(query, requestedBy, source) {
	const info = firstEntry(await dumpInfo(query));
	const track = trackFromInfo(info, requestedBy, source);
	if (!track) {
		const err = new Error("not_found");
		err.code = "not_found";
		throw err;
	}
	return track;
}

function makeDirectTrack({ title, url, requestedBy, source, localPath = null }) {
	return {
		title: String(title).slice(0, 200),
		webpageUrl: url,
		streamUrl: url,
		duration: null,
		source,
		requestedBy: requestedBy || null,
		direct: true,
		localPath,
	};
}

async function resolvePlaylist(url, requestedBy) {
	const info = await dumpInfo(url, { flatPlaylist: true, noPlaylist: false });
	const entries = Array.isArray(info?.entries) ? info.entries.filter(Boolean) : [];
	if (!entries.length) {
		return [await resolveWithYtDlp(url, requestedBy, isYoutubeUrl(url) ? "youtube" : "url")];
	}
	const tracks = [];
	for (const entry of entries.slice(0, MAX_PLAYLIST)) {
		const webpageUrl =
			entry.webpage_url ||
			entry.url ||
			(entry.id && isYoutubeUrl(url) ? `https://www.youtube.com/watch?v=${entry.id}` : null);
		if (!webpageUrl) continue;
		tracks.push({
			title: String(entry.title || entry.id || "Unknown track").slice(0, 200),
			webpageUrl,
			streamUrl: webpageUrl,
			duration: Number.isFinite(entry.duration) ? Math.round(entry.duration) : null,
			source: isYoutubeUrl(url) ? "youtube" : "playlist",
			requestedBy: requestedBy || null,
			direct: false,
		});
	}
	return tracks;
}

/**
 * Turn a search query or URL into a playable track.
 * Direct audio URLs skip yt-dlp. Searches try YouTube, then SoundCloud.
 */
async function resolveTrack(query, requestedBy, options = {}) {
	const tracks = await resolveTracks(query, requestedBy, { ...options, single: true });
	return tracks[0];
}

async function resolveTracks(query, requestedBy, { single = false, message = null } = {}) {
	const attachment = firstAttachment(message);
	const input = String(query || "").trim();

	if (!input && attachment) {
		return [
			makeDirectTrack({
				title: attachment.name || "attachment",
				url: attachment.url,
				requestedBy,
				source: "attachment",
			}),
		];
	}

	if (!input) {
		const err = new Error("empty");
		err.code = "empty";
		throw err;
	}

	const localPath = resolveLocalPath(input);
	if (localPath) {
		return [
			makeDirectTrack({
				title: path.basename(localPath),
				url: localPath,
				requestedBy,
				source: "local",
				localPath,
			}),
		];
	}

	if (isSpotifyUrl(input)) {
		const queries = await resolveSpotifyQueries(input, { single });
		const tracks = [];
		for (const item of queries) {
			const track = await resolveTrack(item.query, requestedBy);
			tracks.push({
				...track,
				title: item.title || track.title,
				duration: track.duration ?? item.duration,
				spotifyUrl: item.spotifyUrl,
			});
		}
		return tracks;
	}

	if (isHttpUrl(input)) {
		if (isBlockedHostedCatalog(input)) {
			const err = new Error("hosted_catalog");
			err.code = "hosted_catalog";
			err.detail =
				"Tidal, Deezer, and Apple Music links need a hosted catalog. Search the song name, or paste a YouTube, SoundCloud, Spotify, or direct audio link.";
			throw err;
		}
		if (looksLikeDirectMedia(input) && !isYoutubeUrl(input)) {
			return [await resolveDirectUrl(input, requestedBy)];
		}
		try {
			if (!single && looksLikePlaylist(input)) {
				const tracks = await resolvePlaylist(input, requestedBy);
				if (tracks.length) return tracks;
			}
			return [await resolveWithYtDlp(input, requestedBy, isYoutubeUrl(input) ? "youtube" : "url")];
		} catch (err) {
			if (looksLikeDirectMedia(input)) {
				return [await resolveDirectUrl(input, requestedBy)];
			}
			const friendly = friendlyExtractorError(err);
			const wrapped = new Error(friendly || "playback_failed");
			wrapped.code = friendly ? "extractor" : "not_found";
			wrapped.detail = friendly;
			throw wrapped;
		}
	}

	const attempts = [
		{ query: `ytsearch1:${input}`, source: "youtube" },
		{ query: `scsearch1:${input}`, source: "soundcloud" },
	];

	let lastError = null;
	for (const attempt of attempts) {
		try {
			return [await resolveWithYtDlp(attempt.query, requestedBy, attempt.source)];
		} catch (err) {
			lastError = err;
			log.debug(`Search via ${attempt.source} failed:`, err.message || err);
		}
	}

	const friendly = friendlyExtractorError(lastError);
	const wrapped = new Error(friendly || "not_found");
	wrapped.code = "not_found";
	wrapped.detail = friendly;
	throw wrapped;
}

async function searchTracks(query, requestedBy, limit = 5) {
	const input = String(query || "").trim();
	if (!input) return [];
	const info = await dumpInfo(`ytsearch${limit}:${input}`, { flatPlaylist: true });
	const entries = Array.isArray(info?.entries) ? info.entries.filter(Boolean) : [info].filter(Boolean);
	return entries
		.slice(0, limit)
		.map((entry) => trackFromInfo(entry, requestedBy, "youtube"))
		.filter(Boolean);
}

async function relatedTrack(track, requestedBy) {
	const seed = track?.title || track?.webpageUrl;
	if (!seed) return null;
	try {
		return await resolveTrack(`${seed} audio`, requestedBy);
	} catch {
		return null;
	}
}

function pipeThroughFfmpeg(input, { seek = 0, filters = {} } = {}) {
	const bin = resolveFfmpegPath();
	if (!bin) {
		const err = new Error("ffmpeg_missing");
		err.code = "ffmpeg_missing";
		throw err;
	}
	const graph = buildFilterGraph(filters);
	const args = ["-hide_banner", "-loglevel", "error", "-i", "pipe:0"];
	if (seek > 0) args.push("-ss", String(seek));
	if (graph) args.push("-af", graph);
	args.push("-f", "s16le", "-ar", "48000", "-ac", "2", "pipe:1");
	const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
	input.pipe(child.stdin);
	child.stdin.on("error", () => {});
	child.stdout.on("error", () => {});
	child.stderr.on("error", () => {});
	child.on("error", () => {});
	return child;
}

async function streamTrack(track, { seek = 0, filters = {} } = {}) {
	let opened;
	if (track.localPath) {
		opened = { input: fs.createReadStream(track.localPath), process: null };
	} else if (track.direct) {
		// Fetch in Node and hand FFmpeg a pipe. Some FFmpeg builds (including
		// ffmpeg-static) fail to open HTTPS URLs even when they can decode audio.
		const response = await fetch(track.streamUrl, { redirect: "follow" });
		if (!response.ok || !response.body) {
			const err = new Error("playback_failed");
			err.code = "playback_failed";
			throw err;
		}
		opened = { input: Readable.fromWeb(response.body), process: null };
	} else {
		opened = null;
	}

	if (!opened) {
		// Fall through to the original yt-dlp stream below.
	} else if (seek > 0 || Object.keys(filters || {}).length) {
		const ffmpeg = pipeThroughFfmpeg(opened.input, { seek, filters });
		return {
			input: ffmpeg.stdout,
			process: {
				kill() {
					try { ffmpeg.kill("SIGKILL"); } catch { /* gone */ }
				},
				stdout: ffmpeg.stdout,
				killed: false,
			},
			raw: true,
		};
	} else {
		return opened;
	}

	const child = youtubedl.exec(
		track.webpageUrl,
		{
			output: "-",
			format: "bestaudio/best",
			quiet: true,
			noWarnings: true,
			noCheckCertificates: true,
			noPlaylist: true,
		},
		{ stdio: ["ignore", "pipe", "pipe"] },
	);

	// Skip/stop kills this process on purpose. Swallow the expected exit so a
	// killed yt-dlp cannot crash the shard.
	if (typeof child.catch === "function") child.catch(() => {});
	child.stdout?.on("error", () => {});
	child.stderr?.on("error", () => {});
	child.on?.("error", () => {});

	const openedYt = { input: child.stdout, process: child };
	if (seek > 0 || Object.keys(filters || {}).length) {
		const ffmpeg = pipeThroughFfmpeg(openedYt.input, { seek, filters });
		return {
			input: ffmpeg.stdout,
			process: {
				kill() {
					try { ffmpeg.kill("SIGKILL"); } catch { /* gone */ }
					try { child.kill("SIGKILL"); } catch { /* gone */ }
				},
				stdout: ffmpeg.stdout,
				killed: false,
			},
			raw: true,
		};
	}
	return openedYt;
}

module.exports = {
	isHttpUrl,
	looksLikeDirectMedia,
	isYoutubeUrl,
	isSpotifyUrl,
	isBlockedHostedCatalog,
	isAudioAttachment,
	resolveLocalPath,
	resolveTrack,
	resolveTracks,
	searchTracks,
	relatedTrack,
	streamTrack,
	friendlyExtractorError,
	LOCAL_ROOT,
};
