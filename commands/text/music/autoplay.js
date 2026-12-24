const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "8433c7e5-407b-4424-87bb-0cd1d5e014af",
	name: "autoplay",
	parent: "music",
	aliases: ["ap"],
	description: "Toggle autoplay when the queue runs out.",
	usage: "music autoplay [on|off]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);

		const raw = (args[0] || "").toLowerCase();
		if (raw === "on") session.player.autoplay = true;
		else if (raw === "off") session.player.autoplay = false;
		else session.player.autoplay = !session.player.autoplay;

		return replyOk(message, `Autoplay is **${session.player.autoplay ? "on" : "off"}**.`);
	},
};
