const { playlistKey } = require("../../../../lib/music/settings");
const { reply, replyError } = require("../../../../lib/music/ui");
const { trackLine } = require("../../../../lib/music/format");

module.exports = {
	commandId: "f883f841-f3f8-4be3-be51-67616b10d96c",
	name: "show",
	parent: "playlist",
	aliases: ["view"],
	description: "Show the songs in a saved playlist.",
	usage: "music playlist show <name>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const nameKey = playlistKey(args.join(" "));
		if (!nameKey) return replyError(message, "Give a playlist name.");
		const row = await message.client.db.prisma.musicPlaylist.findUnique({
			where: { guildId_ownerId_nameKey: { guildId: message.guild.id, ownerId: message.author.id, nameKey } },
		});
		if (!row) return replyError(message, "I couldn't find that playlist.");
		const tracks = Array.isArray(row.tracks) ? row.tracks : [];
		if (!tracks.length) return reply(message, `**${row.name}** is empty.`);
		return reply(message, [`**${row.name}**`, ...tracks.slice(0, 15).map((track, i) => trackLine(track, i + 1))].join("\n"));
	},
};
