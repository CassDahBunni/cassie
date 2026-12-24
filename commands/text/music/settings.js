const { PermissionsBitField } = require("discord.js");
const { getSettings, updateSettings } = require("../../../lib/music/settings");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "df294bfe-3f60-47d8-974c-6cf34f9509c3",
	name: "settings",
	parent: "music",
	aliases: ["config"],
	description: "Show or change this server's music settings.",
	usage: "music settings [voteskip on|off] [percent n] [maxlength seconds] [announce on|off]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		if (!message.guild) {
			return replyError(message, "Music commands only work in a server.");
		}

		const prisma = message.client.db.prisma;
		const settings = await getSettings(prisma, message.guild.id);
		if (!args.length) {
			return reply(message, [
				"**Music settings**",
				`DJ role: ${settings.djRoleId ? `<@&${settings.djRoleId}>` : "none"}`,
				`24/7: **${settings.stay247 ? "on" : "off"}**`,
				`Default autoplay: **${settings.autoplay ? "on" : "off"}**`,
				`Vote skip: **${settings.voteSkip ? "on" : "off"}** at **${settings.voteSkipPercent}%**`,
				`Default volume: **${settings.defaultVolume}%**`,
				`Max track length: **${settings.maxTrackSeconds || "none"}**`,
				`Announce: **${settings.announce ? "on" : "off"}**`,
			].join("\n"));
		}

		if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
			return replyError(message, "You need Manage Server to change music settings.");
		}

		const patch = {};
		for (let i = 0; i < args.length; i++) {
			const key = args[i].toLowerCase();
			const value = (args[i + 1] || "").toLowerCase();
			if (key === "voteskip") patch.voteSkip = value !== "off";
			if (key === "percent") {
				patch.voteSkipPercent = Math.min(100, Math.max(1, Number(value) || 50));
			}
			if (key === "maxlength") {
				patch.maxTrackSeconds = value === "off" ? null : Number(value) || null;
			}
			if (key === "announce") patch.announce = value !== "off";
			if (key === "autoplay") patch.autoplay = value !== "off";
			if (key === "volume") {
				patch.defaultVolume = Math.min(100, Math.max(0, Number(value) || 80));
			}
		}

		const next = await updateSettings(prisma, message.guild.id, patch);
		return replyOk(
			message,
			`Updated music settings. Vote skip is **${next.voteSkip ? "on" : "off"}**.`,
		);
	},
};
