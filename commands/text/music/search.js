const { requireSession } = require("../../../lib/music/player");
const { searchTracks } = require("../../../lib/music/resolve");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "5ca1740b-5df9-4990-909b-67324915eb32",
	name: "search",
	parent: "music",
	description: "Search for a track and queue the pick you choose.",
	usage: "music search <song> [number]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		if (!args.length) {
			return replyError(message, "Give a song name to search for.");
		}

		const maybePick = Number(args[args.length - 1]);
		const picking = Number.isInteger(maybePick) && args.length > 1;
		const query = (picking ? args.slice(0, -1) : args).join(" ").trim();

		let results;
		try {
			results = await searchTracks(query, message.author.id, 5);
		} catch (err) {
			return replyError(message, err.detail || "Search failed.");
		}
		if (!results.length) {
			return replyError(message, "Search found nothing. Try a different name.");
		}

		if (!picking) {
			const lines = [
				"**Search results** · reply with `music search <song> <number>`",
			];
			results.forEach((track, i) => lines.push(trackLine(track, i + 1)));
			return reply(message, lines.join("\n"));
		}

		const chosen = results[maybePick - 1];
		if (!chosen) {
			return replyError(message, "Pick a number from the search list.");
		}

		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);

		const queued = await session.player.enqueueAndMaybeStart(chosen);
		if (queued.error === "full") {
			return replyError(message, "The queue is full.");
		}
		if (queued.error === "too_long") {
			return replyError(message, "That track is longer than this server allows.");
		}
		if (queued.started) {
			return replyOk(message, `Now playing ${trackLine(chosen)}`);
		}
		return replyOk(
			message,
			`Queued ${trackLine(chosen)} at position **${queued.position}**.`,
		);
	},
};
