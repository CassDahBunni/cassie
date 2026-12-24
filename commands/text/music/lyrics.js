const { requireSession } = require("../../../lib/music/player");
const { runLyrics } = require("../../../lib/utility/runText");
const { t } = require("../../../lib/utility/i18n");
const { languageFor } = require("../../../lib/utility/language");
const { reply, replyError } = require("../../../lib/music/ui");

module.exports = {
	commandId: "7c1e4a90-2b55-4d18-9f0a-6c8e1d2b3a44",
	name: "lyrics",
	parent: "music",
	description: "Look up lyrics for the current song, or a song name.",
	usage: "music lyrics [song]",
	slash: false,
	dmUse: false,

	async execute(message, args) {
		const lang = await languageFor(message);
		const tr = (key, vars) => t(lang, key, vars);
		let query = args.join(" ").trim();
		if (!query) {
			const session = await requireSession(message, { control: true });
			if (session.error) return replyError(message, session.error);
			query = session.player.queue.current?.title || "";
		}
		const result = await runLyrics(message, query ? [query] : [], { t: tr });
		if (result.error) return replyError(message, result.text);
		return reply(message, result.text);
	},
};
