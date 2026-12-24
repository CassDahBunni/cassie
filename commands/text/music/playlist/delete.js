const { playlistKey } = require("../../../../lib/music/settings");
const { replyError, replyOk } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "d7f8a074-2f59-4f7c-b740-77931e6da975",
	name: "delete",
	parent: "playlist",
	aliases: ["remove"],
	description: "Delete one of your saved playlists.",
	usage: "music playlist delete <name>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const nameKey = playlistKey(args.join(" "));
		if (!nameKey) return replyError(message, "Give a playlist name.");
		try {
			await message.client.db.prisma.musicPlaylist.delete({
				where: { guildId_ownerId_nameKey: { guildId: message.guild.id, ownerId: message.author.id, nameKey } },
			});
		} catch {
			return replyError(message, "I couldn't find that playlist.");
		}
		return replyOk(message, "Deleted that playlist.");
	},
};
