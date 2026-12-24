const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "f96b302f-ff7c-4174-9a9d-cb921c654add",
	name: "skipto",
	parent: "music",
	aliases: ["jump"],
	description: "Skip ahead to a queued song by position.",
	usage: "music skipto <position>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const position = Number(args[0]);
		const result = await session.player.skipTo(position);
		if (result.error) return replyError(message, "Give a queue position from \`music queue\`.");
		return replyOk(message, `Skipped to **${result.current.title}**.`);
	},
};
