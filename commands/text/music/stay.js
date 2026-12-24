const { PermissionsBitField } = require("discord.js");
const { requireSession } = require("../../../lib/music/player");
const { updateSettings } = require("../../../lib/music/settings");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "707e0dd3-0499-4281-b00b-ef7b4331543c",
	name: "stay",
	parent: "music",
	aliases: ["247", "24/7"],
	description: "Keep Cassie in the voice channel after the queue ends.",
	usage: "music stay [on|off]",
	slash: false,
	dmUse: false,
	requiredUserPermissions: [PermissionsBitField.Flags.ManageGuild],

	async execute(message, args) {
		const session = await requireSession(message, { join: true });
		if (session.error) return replyError(message, session.error);

		const raw = (args[0] || "").toLowerCase();
		let next = !session.player.stay247;
		if (raw === "on") next = true;
		if (raw === "off") next = false;

		session.player.stay247 = next;
		await updateSettings(message.client.db.prisma, message.guild.id, { stay247: next });
		return replyOk(
			message,
			next
				? "24/7 mode is on. I'll stay in the burrow until someone asks me to leave."
				: "24/7 mode is off. I'll leave when the queue is quiet.",
		);
	},
};
