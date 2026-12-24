const { requireSession } = require("../../../lib/music/player");
const { parseSeek, formatDuration } = require("../../../lib/music/time");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "a8ef1237-ae85-4faf-abc5-67b773e0af99",
	name: "backward",
	parent: "music",
	aliases: ["rewind", "rw"],
	description: "Rewind the current song.",
	usage: "music backward [time]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const delta = args.length ? parseSeek(args.join("")) : 10;
		if (delta == null) return replyError(message, "Give a time like \`10\` or \`30s\`.");
		const result = await session.player.seekTo(Math.max(0, session.player.elapsedSeconds() - delta));
		if (result.error) return replyError(message, "Nothing is playing.");
		return replyOk(message, `Rewound to **${formatDuration(result.seconds)}**.`);
	},
};
