const { reply, replyError } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "e31a1f12-0bac-4db2-861b-a9cbe637bf43",
	name: "list",
	parent: "playlist",
	description: "List your saved playlists.",
	usage: "music playlist list",
	slash: false,
	dmUse: false,

	async execute(message) {
		if (!message.guild) return replyError(message, "Music commands only work in a server.");
		const rows = await message.client.db.prisma.musicPlaylist.findMany({
			where: { guildId: message.guild.id, ownerId: message.author.id },
			orderBy: { name: "asc" },
		});
		if (!rows.length) return reply(message, "You have no saved playlists yet. Use \`music playlist create <name>\`.");
		return reply(message, ["**Your playlists**", ...rows.map((row) => `• **${row.name}** · ${Array.isArray(row.tracks) ? row.tracks.length : 0} songs`)].join("\n"));
	},
};
