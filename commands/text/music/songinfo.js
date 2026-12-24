const { requireSession } = require("../../../lib/music/player");
const { reply, replyError } = require("../../../lib/music/ui");
const { formatDuration } = require("../../../lib/music/time");

module.exports = {
	commandId: "b06beab3-d9d3-4c34-95fb-c096c99cca4b",
	name: "songinfo",
	parent: "music",
	aliases: ["trackinfo"],
	description: "Show details about the current song.",
	usage: "music songinfo",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true });
		if (session.error) return replyError(message, session.error);
		const track = session.player.queue.current;
		if (!track) return replyError(message, "Nothing is playing.");
		return reply(message, [
			`**${track.title}**`,
			track.uploader ? `Uploader: ${track.uploader}` : null,
			`Source: **${track.source}**`,
			`Duration: **${track.duration != null ? formatDuration(track.duration) : "live"}**`,
			track.requestedBy ? `Requested by <@${track.requestedBy}>` : null,
			track.webpageUrl ? track.webpageUrl : null,
		].filter(Boolean).join("\n"));
	},
};
