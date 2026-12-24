const { requireSession } = require("../../../lib/music/player");
const { replyError, replyOk } = require("../../../lib/music/ui");

module.exports = {
	commandId: "cf93f148-43f2-40a2-88cc-240e66657fe0",
	name: "sort",
	parent: "music",
	description: "Sort the upcoming queue by title, duration, or requester.",
	usage: "music sort [title|duration|requester]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const session = await requireSession(message, { control: true, dj: true });
		if (session.error) return replyError(message, session.error);
		const kind = (args[0] || "title").toLowerCase();
		if (!["title", "duration", "requester"].includes(kind)) {
			return replyError(message, "Sort by \`title\`, \`duration\`, or \`requester\`.");
		}
		session.player.queue.sort(kind);
		return replyOk(message, `Sorted the queue by **${kind}**.`);
	},
};
