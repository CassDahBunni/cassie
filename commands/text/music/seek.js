const { requireSession } = require("../../../lib/music/player");
const { parseSeek, formatDuration } = require("../../../lib/music/time");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "dcd348d9-63eb-4e2d-b920-9c3a615a2912",
	name: "seek",
	parent: "music",
	aliases: ["jumpto", "windto"],
	description: "Jump to a time in the current song.",
	usage: "music seek <time>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);

		const seconds = parseSeek(args.join(""));
		if (seconds == null) {
			return replyError(message, "Give a time like `90`, `1:30`, or `1m20s`.");
		}

		const result = await session.player.seekTo(seconds);
		if (result.error) return replyError(message, "Nothing is playing.");
		return replyOk(message, `Seeked to **${formatDuration(result.seconds)}**.`);
	},
};
