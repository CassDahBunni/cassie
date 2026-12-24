const { requireSession, resolveTracks } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "a9194ec9-376b-413a-bc0a-7ba20ec0f1b2",
	name: "playleave",
	parent: "music",
	description: "Queue a track, then leave after it finishes.",
	usage: "music playleave <song or url>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const query = args.join(" ").trim();
		if (!query) return replyError(message, "Give a song name or URL.");
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);
		let tracks;
		try {
			tracks = await resolveTracks(query, message.author.id, { single: true, message });
		} catch (err) {
			return replyError(message, err.detail || "I couldn't find that track.");
		}
		session.player.leaveAfterCurrent = true;
		const result = await session.player.enqueueAndMaybeStart(tracks[0]);
		if (result.error) return replyError(message, "Could not queue that track.");
		return replyOk(message, `Playing ${trackLine(tracks[0])}, then I'll leave.`);
	},
};
