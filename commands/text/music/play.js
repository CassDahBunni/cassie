const { PermissionsBitField } = require("discord.js");
const { ArgsBuilder } = require("../../../lib/argsBuilder");
const { requireSession, resolveTracks } = require("../../../lib/music/player");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "233b56c1-65cf-44a8-92d3-f9512534d4a5",
	name: "play",
	parent: "music",
	description: "Join your voice channel and play a search, URL, Spotify link, attachment, or local file.",
	usage: "music play <song or url>",
	slash: false,
	dmUse: false,
	args: ArgsBuilder.create().string("query", {
		description: "Song name, URL, local file, or attach audio",
	}),
	requiredBotPermissions: [
		PermissionsBitField.Flags.SendMessages,
		PermissionsBitField.Flags.ReadMessageHistory,
		PermissionsBitField.Flags.EmbedLinks,
	],

	async execute(message, args) {
		const query = args.join(" ").trim();
		if (!query && !message.attachments?.size) {
			return replyError(message, "Give a song name, a URL, a local file, or attach audio. Example: `music play never gonna give you up`");
		}

		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);

		await reply(message, query
			? `Looking through the burrow for **${query.slice(0, 150)}**…`
			: "Checking that attachment…");

		let tracks;
		try {
			tracks = await resolveTracks(query, message.author.id, { message });
		} catch (err) {
			if (err.code === "not_found" || err.code === "empty") {
				return replyError(
					message,
					err.detail || "Search found nothing. Try a different name or a direct link.",
				);
			}
			return replyError(
				message,
				err.detail || "Playback failed while looking that track up.",
			);
		}

		const result = await session.player.enqueueMany(tracks);
		if (result.error === "full") {
			return replyError(message, "The queue is full (100 songs). Remove something first.");
		}
		if (!result.results.length) {
			return replyError(message, "Those tracks are longer than this server allows.");
		}
		const first = result.results[0];
		if (result.results.length > 1) {
			return replyOk(message, `Queued **${result.results.length}** tracks. First up: ${trackLine(first.track)}`);
		}
		if (first.started) {
			return replyOk(message, `Playing ${trackLine(first.track)}`);
		}
		return replyOk(
			message,
			`Queued ${trackLine(first.track)} at position **${first.position}**.`,
		);
	},
};
