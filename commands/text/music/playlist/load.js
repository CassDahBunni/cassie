const { requireSession } = require("../../../../lib/music/player");
const { playlistKey } = require("../../../../lib/music/settings");
const { replyError, replyOk } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "68a6a99f-3fb6-4329-9025-bac2d08d9970",
	name: "load",
	parent: "playlist",
	description: "Queue every song from a saved playlist.",
	usage: "music playlist load <name>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const nameKey = playlistKey(args.join(" "));
		if (!nameKey) return replyError(message, "Give a playlist name.");
		const row = await message.client.db.prisma.musicPlaylist.findUnique({
			where: { guildId_ownerId_nameKey: { guildId: message.guild.id, ownerId: message.author.id, nameKey } },
		});
		if (!row) return replyError(message, "I couldn't find that playlist.");
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);
		const tracks = (Array.isArray(row.tracks) ? row.tracks : []).map((track) => ({
			...track,
			requestedBy: message.author.id,
			direct: false,
		}));
		const result = await session.player.enqueueMany(tracks);
		if (!result.results?.length) return replyError(message, "That playlist is empty.");
		return replyOk(message, `Queued **${result.results.length}** songs from **${row.name}**.`);
	},
};
