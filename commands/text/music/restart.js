const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "e43b7be3-c23f-4c0b-a096-ed5d8289e61e",
	name: "restart",
	parent: "music",
	aliases: ["replay"],
	description: "Restart the current song from the beginning.",
	usage: "music restart",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const result = await session.player.restartTrack();
		if (result.error) return replyError(message, "Nothing is playing.");
		return replyOk(message, "Restarted the current song.");
	},
};
