const { requireSession, resolveTracks } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "7a23655a-5348-4c2c-bef6-00d807c21126",
	name: "insert",
	parent: "music",
	aliases: ["playnext", "nextup"],
	description: "Queue a track so it plays right after the current song.",
	usage: "music insert <song or url>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const query = args.join(" ").trim();
		if (!query && !message.attachments?.size) {
			return replyError(message, "Give a song name or URL to insert.");
		}
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);
		let tracks;
		try {
			tracks = await resolveTracks(query, message.author.id, { message, single: true });
		} catch (err) {
			return replyError(message, err.detail || "I couldn't find that track.");
		}
		const result = await session.player.enqueueAndMaybeStart(tracks[0], { insert: true });
		if (result.error === "full") return replyError(message, "The queue is full.");
		if (result.error === "too_long") return replyError(message, "That track is longer than this server allows.");
		if (result.started) return replyOk(message, `Now playing ${trackLine(result.track)}`);
		return replyOk(message, `Inserted ${trackLine(result.track)} as the next song.`);
	},
};
