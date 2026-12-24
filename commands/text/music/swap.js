const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "46e42bdd-e3d2-4b7c-a5ee-746fcd229345",
	name: "swap",
	parent: "music",
	description: "Swap two queued songs.",
	usage: "music swap <position> <position>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const result = session.player.queue.swap(args[0], args[1]);
		if (result.error) return replyError(message, "Give two queue positions to swap.");
		return replyOk(message, `Swapped positions **${result.left}** and **${result.right}**.`);
	},
};
