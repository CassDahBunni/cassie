const { getPlayer } = require("../../../../lib/music/player");
const { playlistKey } = require("../../../../lib/music/settings");
const { resolveTracks } = require("../../../../lib/music/resolve");
const { replyError, replyOk } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "2c9fcf3b-f6b2-49d4-a3cb-568c4400f067",
	name: "add",
	parent: "playlist",
	description: "Add the current song, or a search, to a playlist.",
	usage: "music playlist add <name> [song]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const nameKey = playlistKey(args[0] || "");
		if (!nameKey) return replyError(message, "Give a playlist name.");
		const row = await message.client.db.prisma.musicPlaylist.findUnique({
			where: { guildId_ownerId_nameKey: { guildId: message.guild.id, ownerId: message.author.id, nameKey } },
		});
		if (!row) return replyError(message, "I couldn't find that playlist.");
		let tracks = Array.isArray(row.tracks) ? [...row.tracks] : [];
		const query = args.slice(1).join(" ").trim();
		if (query) {
			try {
				const found = await resolveTracks(query, message.author.id, { single: true, message });
				tracks.push({ title: found[0].title, webpageUrl: found[0].webpageUrl, duration: found[0].duration, source: found[0].source });
			} catch (err) {
				return replyError(message, err.detail || "I couldn't find that track.");
			}
		} else {
			const current = getPlayer(message.guild.id)?.queue.current;
			if (!current) return replyError(message, "Nothing is playing, so give a song to add.");
			tracks.push({ title: current.title, webpageUrl: current.webpageUrl, duration: current.duration, source: current.source });
		}
		await message.client.db.prisma.musicPlaylist.update({
			where: { id: row.id },
			data: { tracks },
		});
		return replyOk(message, `**${row.name}** now has **${tracks.length}** songs.`);
	},
};
