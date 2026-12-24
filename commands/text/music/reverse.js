const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "60981886-0e23-489b-ade3-413913a5f0fc",
	name: "reverse",
	parent: "music",
	description: "Reverse the upcoming queue.",
	usage: "music reverse",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		if (session.player.queue.size < 2) return replyError(message, "Need at least two queued songs to reverse.");
		session.player.queue.reverse();
		return replyOk(message, "Reversed the upcoming queue.");
	},
};
