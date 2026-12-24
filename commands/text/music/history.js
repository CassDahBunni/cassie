const { reply, replyError } = require("../../../lib/music/ui");
const { trackLine } = require("../../../lib/music/format");

module.exports = {
	commandId: "34194889-2996-4348-a080-318bd17dbb60",
	name: "history",
	parent: "music",
	aliases: ["recent", "recentlyplayed"],
	description: "Show recently played tracks in this server.",
	usage: "music history",
	slash: false,
	dmUse: false,

	async execute(message) {
		if (!message.guild) return replyError(message, "Music commands only work in a server.");
		const prisma = message.client.db.prisma;
		if (!prisma?.musicHistory) return replyError(message, "History is not available right now.");
		const rows = await prisma.musicHistory.findMany({
			where: { guildId: message.guild.id },
			orderBy: { playedAt: "desc" },
			take: 10,
		});
		if (!rows.length) return reply(message, "No songs have been played here yet.");
		const lines = ["**Recently played**"];
		rows.forEach((row, i) => {
			lines.push(trackLine({ title: row.title, webpageUrl: row.webpageUrl, duration: row.duration, requestedBy: row.userId }, i + 1));
		});
		return reply(message, lines.join("\n"));
	},
};
