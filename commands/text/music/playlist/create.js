const { playlistKey } = require("../../../../lib/music/settings");
const { replyError, replyOk } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "180fc0ed-098f-4b04-86d2-c42d0cf9efa6",
	name: "create",
	parent: "playlist",
	description: "Create an empty playlist.",
	usage: "music playlist create <name>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const name = args.join(" ").trim();
		const nameKey = playlistKey(name);
		if (!nameKey) return replyError(message, "Give the playlist a name.");
		try {
			await message.client.db.prisma.musicPlaylist.create({
				data: { guildId: message.guild.id, ownerId: message.author.id, name, nameKey, tracks: [] },
			});
		} catch {
			return replyError(message, "You already have a playlist with that name.");
		}
		return replyOk(message, `Created playlist **${name}**.`);
	},
};
