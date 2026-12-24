const { requireSession, voteSkipNeeded } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "aa2b22f4-aab5-487c-8af1-c28c4beb662a",
	name: "voteskip",
	parent: "music",
	aliases: ["vs"],
	description: "Vote to skip the current song.",
	usage: "music voteskip",
	slash: false,
	dmUse: false,

	async execute(message) {
		const session = await requireSession(message, { control: true });
		if (session.error) return replyError(message, session.error);
		if (!session.settings.voteSkip) {
			return replyError(message, "Vote skip is turned off in this server. Use \`music skip\` if you are the DJ.");
		}
		if (!session.player.queue.current) return replyError(message, "Nothing is playing.");
		session.player.votes.add(message.author.id);
		const listeners = session.voiceChannel.members.filter((member) => !member.user.bot).size;
		const needed = voteSkipNeeded(listeners, session.settings.voteSkipPercent || 50);
		if (session.player.votes.size >= needed) {
			const skipped = session.player.queue.current;
			session.player.skip();
			return replyOk(message, `Vote skip passed. Skipped **${skipped.title}**.`);
		}
		return replyOk(message, `Vote counted · **${session.player.votes.size}/${needed}**.`);
	},
};
