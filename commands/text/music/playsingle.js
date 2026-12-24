const { requireSession, resolveTracks } = require("../../../lib/music/player");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "9eb1b051-4b4f-471c-9bed-89d93d3ec1fc",
	name: "playsingle",
	parent: "music",
	aliases: ["single"],
	description: "Queue only the first track from a playlist URL.",
	usage: "music playsingle <url>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const query = args.join(" ").trim();
		if (!query) return replyError(message, "Give a playlist or track URL.");
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);
		await reply(message, "Picking a single track…");
		let tracks;
		try {
			tracks = await resolveTracks(query, message.author.id, { single: true, message });
		} catch (err) {
			return replyError(message, err.detail || "I couldn't open that link.");
		}
		const result = await session.player.enqueueAndMaybeStart(tracks[0]);
		if (result.error) return replyError(message, "Could not queue that track.");
		if (result.started) return replyOk(message, `Now playing ${trackLine(result.track)}`);
		return replyOk(message, `Queued ${trackLine(result.track)} at position **${result.position}**.`);
	},
};
