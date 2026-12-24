const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "1fffcf5a-69a2-4e5b-af03-28177729ad6b",
	name: "previous",
	parent: "music",
	aliases: ["prev", "back"],
	description: "Play the previous song.",
	usage: "music previous",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const result = await session.player.previous();
		if (result.error) return replyError(message, "There is no previous song in this session.");
		return replyOk(message, `Hopped back to **${result.current.title}**.`);
	},
};
