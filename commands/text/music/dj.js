const { PermissionsBitField } = require("discord.js");
const { updateSettings, getSettings } = require("../../../lib/music/settings");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "aaff45ee-b052-4b9d-957f-87f912c8f31f",
	name: "dj",
	parent: "music",
	description: "Set or clear the DJ role that can control playback.",
	usage: "music dj [@role|off]",
	slash: false,
	dmUse: false,
	requiredUserPermissions: [PermissionsBitField.Flags.ManageGuild],

	async execute(message, args) {
		if (!message.guild) {
			return replyError(message, "Music commands only work in a server.");
		}

		const prisma = message.client.db.prisma;
		if (!args[0]) {
			const settings = await getSettings(prisma, message.guild.id);
			return reply(
				message,
				settings.djRoleId
					? `DJ role is <@&${settings.djRoleId}>.`
					: "No DJ role is set. Anyone in the voice channel can control music.",
			);
		}

		if (["off", "clear", "none"].includes(args[0].toLowerCase())) {
			await updateSettings(prisma, message.guild.id, { djRoleId: null });
			return replyOk(message, "DJ role cleared. Everyone in voice can control music again.");
		}

		const role = message.mentions.roles.first() || message.guild.roles.cache.get(args[0]);
		if (!role) {
			return replyError(message, "Mention a role, or use `music dj off`.");
		}

		await updateSettings(prisma, message.guild.id, { djRoleId: role.id });
		return replyOk(
			message,
			`DJ role set to ${role}. Managers and the song requester can still control playback.`,
		);
	},
};
