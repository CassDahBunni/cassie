const { requireSession } = require("../../../lib/music/player");
const { reply, replyError } = require("../../../lib/music/ui");
const { formatUpcoming } = require("../../../lib/music/format");

module.exports = {
	commandId: "ce94e719-ed97-429c-9d7f-c0d42c277050",
	name: "upcoming",
	parent: "music",
	aliases: ["nextuplist"],
	description: "Show only the songs waiting after the current one.",
	usage: "music upcoming",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true });
		if (session.error) return replyError(message, session.error);
		return reply(message, formatUpcoming(session.player));
	},
};
