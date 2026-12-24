const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "34cf0364-8495-47cc-8f33-56e65ca2c506",
	name: "grab",
	parent: "music",
	aliases: ["save"],
	description: "DM yourself the current song title and link.",
	usage: "music grab",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true });
		if (session.error) return replyError(message, session.error);
		const track = session.player.queue.current;
		if (!track) return replyError(message, "Nothing is playing.");
		try {
			await message.author.send(`**${track.title}**\n${track.webpageUrl || ""}`);
		} catch {
			return replyError(message, "I couldn't DM you. Open your DMs and try again.");
		}
		return replyOk(message, "Sent the current song to your DMs.");
	},
};
