module.exports = {
	commandId: "ba07bf3c-5570-4d77-8e04-bbc9c53f4f96",
	name: "playlist",
	parent: "music",
	aliases: ["pl", "collection"],
	description: "Save and load local music playlists.",
	usage: "music playlist [list|create|save|load|show|delete]",
	slash: false,
	dmUse: false,
	defaultSubcommand: "list",
};
