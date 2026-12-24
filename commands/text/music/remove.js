const { ArgsBuilder } = require("../../../lib/argsBuilder");
const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "55325633-3ddc-49d0-b857-cef8ed1f2b84",
	name: "remove",
	parent: "music",
	aliases: ["rm"],
	description: "Remove a song from the queue by position, last, range, user, or duplicates.",
	usage: "music remove <position|last|duplicates|@user|start-end>",
	slash: false,
	dmUse: false,
	args: ArgsBuilder.create().integer("position", {
		required: true,
		description: "Queue position from `music queue`, starting at 1",
	}),

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);

		const queue = session.player.queue;
		const raw = (args[0] || "").toLowerCase();
		if (!raw) {
			return replyError(message, "Give a queue position, like `music remove 2`.");
		}
		if (raw === "last") {
			const last = queue.removeLast();
			if (last.error) return replyError(message, "The queue is empty.");
			return replyOk(message, `Removed **${last.removed.title}**.`);
		}
		if (raw === "duplicates" || raw === "dupes") {
			const dupes = queue.removeDuplicates();
			return replyOk(message, `Removed **${dupes.removed}** duplicate song${dupes.removed === 1 ? "" : "s"}.`);
		}
		const userId = message.mentions.users.first()?.id || (/^\d{16,}$/.test(raw) ? raw : null);
		if (userId && !/^\d+$/.test(raw) || message.mentions.users.size) {
			const gone = queue.removeUser(message.mentions.users.first()?.id || userId);
			return replyOk(message, `Removed **${gone.removed.length}** song${gone.removed.length === 1 ? "" : "s"} requested by that bunny.`);
		}
		const range = raw.match(/^(\d+)-(\d+)$/);
		if (range) {
			const span = queue.removeRange(range[1], range[2]);
			if (span.error) return replyError(message, "Give a valid range from the queue.");
			return replyOk(message, `Removed **${span.removed.length}** songs.`);
		}

		const position = Number(raw);
		if (!Number.isInteger(position)) {
			return replyError(message, "Give a queue position, like `music remove 2`.");
		}

		const result = queue.remove(position);
		if (result.error === "bad_position") {
			if (!result.length) {
				return replyError(message, "The queue is empty, so there is nothing to remove.");
			}
			return replyError(
				message,
				`Bad position. Pick a number from 1 to ${result.length}.`,
			);
		}
		return replyOk(
			message,
			`Removed **${result.removed.title}** from position **${result.position}**.`,
		);
	},
};
