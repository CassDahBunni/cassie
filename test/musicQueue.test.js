const test = require("node:test");
const assert = require("node:assert/strict");
const { MusicQueue } = require("../lib/music/queue");
const {
	isHttpUrl,
	looksLikeDirectMedia,
	isYoutubeUrl,
	isBlockedHostedCatalog,
	resolveLocalPath,
} = require("../lib/music/resolve");
const { formatQueue } = require("../lib/music/format");
const { parseSeek } = require("../lib/music/time");
const { resolveFilterName, buildFilterGraph } = require("../lib/music/filters");
const { voteSkipNeeded } = require("../lib/music/player");
const { playlistKey } = require("../lib/music/settings");
const reloadTextCommands = require("../startup-lib/reloadTextcommands");

function track(title) {
	return { title, webpageUrl: `https://example.com/${title}.mp3`, duration: 12 };
}

test("removing a queued song keeps later positions consecutive", () => {
	const queue = new MusicQueue();
	queue.enqueue(track("a"));
	queue.enqueue(track("b"));
	queue.enqueue(track("c"));

	const removed = queue.remove(2);
	assert.equal(removed.removed.title, "b");
	assert.deepEqual(
		queue.snapshot().upcoming.map((item) => [item.position, item.track.title]),
		[
			[1, "a"],
			[2, "c"],
		],
	);
});

test("bad remove positions are rejected", () => {
	const queue = new MusicQueue();
	queue.enqueue(track("a"));
	assert.equal(queue.remove(0).error, "bad_position");
	assert.equal(queue.remove(2).error, "bad_position");
	assert.equal(queue.remove(1.5).error, "bad_position");
	assert.equal(queue.size, 1);
});

test("skip leaves a looping track and queue loop wraps", () => {
	const queue = new MusicQueue();
	queue.current = track("now");
	queue.enqueue(track("next"));

	const replay = queue.advance({ loop: "track", skipped: false });
	assert.equal(replay.title, "now");

	const skipped = queue.advance({ loop: "track", skipped: true });
	assert.equal(skipped.title, "next");

	queue.current = track("last");
	const wrapped = queue.advance({ loop: "queue", skipped: true });
	assert.equal(wrapped.title, "last");
});

test("direct audio urls are recognized", () => {
	assert.equal(isHttpUrl("https://cdn.example/song.mp3"), true);
	assert.equal(looksLikeDirectMedia("https://cdn.example/song.mp3"), true);
	assert.equal(isYoutubeUrl("https://youtu.be/dQw4w9wgGcQ"), true);
	assert.equal(isHttpUrl("never gonna"), false);
});

test("queue listing shows now playing and numbered upcoming songs", () => {
	const player = {
		paused: false,
		loop: "off",
		volume: 80,
		queue: new MusicQueue(),
	};
	player.queue.current = track("now");
	player.queue.enqueue(track("later"));
	const text = formatQueue(player);
	assert.match(text, /Now playing/);
	assert.match(text, /\*\*1\.\*\*/);
	assert.match(text, /later/);
});

test("music commands load under the music router", () => {
	const client = {};
	const result = reloadTextCommands(client);
	const unexpected = result.failed.filter((file) => !/botowner\.js$|reloadtextcommands\.js$/.test(file));
	assert.deepEqual(unexpected, [], unexpected.join("\n"));
	const music = client.textCommands.get("music");
	assert.ok(music, "missing music");
	assert.equal(client.textAliases.get("play"), "music");
	assert.equal(client.textAliases.get("m"), "music");
	for (const sub of [
		"play",
		"queue",
		"nowplaying",
		"skip",
		"pause",
		"resume",
		"stop",
		"clear",
		"remove",
		"shuffle",
		"loop",
		"volume",
		"search",
		"insert",
		"previous",
		"skipto",
		"voteskip",
		"seek",
		"forward",
		"backward",
		"autoplay",
		"stay",
		"dj",
		"filter",
		"playlist",
		"lyrics",
		"history",
		"settings",
	]) {
		assert.ok(music.subcommands[sub], `music ${sub}`);
	}
	assert.ok(music.subcommands.playlist.subcommands.load, "music playlist load");
	assert.equal(music.slash, false);
	assert.ok(client.textCommands.has("skip"), "action skip gif must stay top-level");
	assert.equal(client.textCommands.get("skip").category.name, "Actions");
	assert.ok(client.textCommands.has("lyrics"), "existing lyrics command stays top-level");
});

test("queue can insert, move, reverse, and remember history", () => {
	const queue = new MusicQueue();
	queue.current = track("now");
	queue.enqueue(track("a"));
	queue.enqueue(track("b"));
	queue.insertNext(track("next"));
	assert.equal(queue.tracks[0].title, "next");
	queue.move(1, 3);
	assert.equal(queue.tracks[2].title, "next");
	queue.reverse();
	assert.equal(queue.tracks[0].title, "next");
	const previous = queue.previous();
	assert.equal(previous.error, "no_history");
	queue.advance({ skipped: true });
	assert.equal(queue.previous().current.title, "now");
});

test("seek times, filters, local paths, and vote skip math stay local", () => {
	assert.equal(parseSeek("1:30"), 90);
	assert.equal(parseSeek("2m5s"), 125);
	assert.equal(parseSeek("nope"), null);
	assert.equal(resolveFilterName("bass"), "bassboost");
	assert.match(buildFilterGraph({ nightcore: true }), /asetrate/);
	assert.equal(isBlockedHostedCatalog("https://open.spotify.com/track/abc"), true);
	assert.equal(resolveLocalPath("../secret.mp3"), null);
	assert.equal(voteSkipNeeded(4, 50), 2);
	assert.equal(playlistKey("  Road Trip "), "road trip");
});
