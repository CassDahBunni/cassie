const { requireSession } = require("../../../lib/music/player");
const { resolveFilterName, listFilters } = require("../../../lib/music/filters");
const { reply, replyError, replyOk } = require("../../../lib/music/ui");

function invokedFilter(message) {
	const parts = String(message.content || "")
		.trim()
		.split(/\s+/)
		.slice(1)
		.map((part) => part.toLowerCase());
	for (const part of parts) {
		const name = resolveFilterName(part);
		if (name) return name;
	}
	return null;
}

module.exports = {
	commandId: "d584cb2c-2d5c-4104-be26-f7e801437bf0",
	name: "filter",
	parent: "music",
	aliases: ["filters", "bassboost", "nightcore", "vaporwave", "8d", "karaoke"],
	description: "Apply or clear a local FFmpeg audio filter.",
	usage: "music filter <name|off> [level]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);

		let name = (args[0] || "").toLowerCase();
		let level = args[1];
		if (!resolveFilterName(name) && !["off", "clear", "none", ""].includes(name)) {
			level = args[0];
			name = invokedFilter(message) || name;
		} else if (!name) {
			const aliasHit = invokedFilter(message);
			if (aliasHit) {
				name = aliasHit;
				level = args[0];
			}
		}

		if (!name) {
			const active = Object.keys(session.player.filters);
			return reply(message, active.length
				? `Active filters: **${active.join(", ")}**. Available: ${listFilters().join(", ")}.`
				: `No filters are on. Available: ${listFilters().join(", ")}.`);
		}
		if (["off", "clear", "none"].includes(name)) {
			session.player.filters = {};
			await session.player.applyFilters();
			return replyOk(message, "Cleared audio filters.");
		}
		const resolved = resolveFilterName(name);
		if (!resolved) return replyError(message, `Unknown filter. Try: ${listFilters().join(", ")}.`);
		if (["off", "clear"].includes((level || "").toLowerCase())) {
			delete session.player.filters[resolved];
		} else {
			session.player.filters[resolved] = level || true;
		}
		await session.player.applyFilters();
		const active = Object.keys(session.player.filters);
		return replyOk(message, active.length
			? `Filters now: **${active.join(", ")}**.`
			: "Cleared audio filters.");
	},
};
