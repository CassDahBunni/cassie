const { getPlayer } = require("../../../../lib/music/player");
const { playlistKey } = require("../../../../lib/music/settings");
const { replyError, replyOk } = require("../../../../lib/music/ui");

module.exports = {
	commandId: "54b5e5b6-c739-4b60-b69d-37d575b44e0a",
	name: "save",
	parent: "playlist",
	description: "Save the current queue as a playlist.",
	usage: "music playlist save <name>",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const name = args.join(" ").trim();
		const nameKey = playlistKey(name);
		if (!nameKey) return replyError(message, "Give the playlist a name.");
		const player = getPlayer(message.guild.id);
		if (!player?.queue.current && !player?.queue.size) {
			return replyError(message, "There is no queue to save.");
		}
		const tracks = [player.queue.current, ...player.queue.tracks].filter(Boolean).map((track) => ({
			title: track.title,
			webpageUrl: track.webpageUrl,
			duration: track.duration,
			source: track.source,
		}));
		await message.client.db.prisma.musicPlaylist.upsert({
			where: { guildId_ownerId_nameKey: { guildId: message.guild.id, ownerId: message.author.id, nameKey } },
			create: { guildId: message.guild.id, ownerId: message.author.id, name, nameKey, tracks },
			update: { name, tracks },
		});
		return replyOk(message, `Saved **${tracks.length}** songs to **${name}**.`);
	},
};
