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
		if (!message.guild) {
			return replyError(message, "Music commands only work in a server.");
		}

		const rows = await message.client.db.prisma.musicPlaylist.findMany({
			where: { guildId: message.guild.id, ownerId: message.author.id },
			orderBy: { name: "asc" },
		});
		if (!rows.length) {
			return reply(message, "You have no saved playlists yet. Use `music playlist create <name>`.");
		}

		const lines = ["**Your playlists**"];
		for (const row of rows) {
			const count = Array.isArray(row.tracks) ? row.tracks.length : 0;
			lines.push(`• **${row.name}** · ${count} songs`);
		}
		return reply(message, lines.join("\n"));
	},
};
