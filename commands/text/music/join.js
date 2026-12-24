const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "b12f1189-690d-460b-a864-bcdb7ae3eece",
	name: "join",
	parent: "music",
	aliases: ["summon", "connect"],
	description: "Join your voice channel.",
	usage: "music join",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);
		return replyOk(message, `Hopped into ${session.voiceChannel}.`);
	},
};
