const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "09e2e8a8-09d0-4d21-a5bf-169817319ea4",
	name: "move",
	parent: "music",
	description: "Move a queued song to another position.",
	usage: "music move <from> <to>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const result = session.player.queue.move(args[0], args[1]);
		if (result.error) return replyError(message, "Give two queue positions, like \`music move 4 1\`.");
		return replyOk(message, `Moved **${result.track.title}** to position **${result.to}**.`);
	},
};
