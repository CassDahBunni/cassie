const { requireSession } = require("../../../lib/music/player");
const { parseSeek, formatDuration } = require("../../../lib/music/time");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "686e81b3-c1c2-4f8d-b77e-783b58bac35e",
	name: "forward",
	parent: "music",
	aliases: ["ff"],
	description: "Skip forward in the current song.",
	usage: "music forward [time]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const delta = args.length ? parseSeek(args.join("")) : 10;
		if (delta == null) return replyError(message, "Give a time like \`10\` or \`30s\`.");
		const result = await session.player.seekTo(session.player.elapsedSeconds() + delta);
		if (result.error) return replyError(message, "Nothing is playing.");
		return replyOk(message, `Hopped forward to **${formatDuration(result.seconds)}**.`);
	},
};
