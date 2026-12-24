const test = require("node:test");
const assert = require("node:assert/strict");
const { MusicQueue } = require("../lib/music/queue");
const {
	isHttpUrl,
	looksLikeDirectMedia,
	isYoutubeUrl,
	isBlockedHostedCatalog,
	isSpotifyUrl,
	resolveLocalPath,
} = require("../lib/music/resolve");
const {
	parseSpotifyLink,
	searchQueryFor,
	resolveSpotifyQueries,
	resetSpotifyTokenCache,
} = require("../lib/music/spotify");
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
	assert.equal(isSpotifyUrl("https://open.spotify.com/track/11dFghVXANMlKmJXsNCbNl"), true);
	assert.deepEqual(parseSpotifyLink("https://open.spotify.com/intl-de/album/abc123"), {
		type: "album",
		id: "abc123",
	});
	assert.equal(searchQueryFor({ name: "Song", artists: [{ name: "Artist" }] }), "Artist - Song");
	assert.equal(isBlockedHostedCatalog("https://open.spotify.com/track/abc"), false);
	assert.equal(isBlockedHostedCatalog("https://www.deezer.com/track/1"), true);
	assert.equal(resolveLocalPath("../secret.mp3"), null);
	assert.equal(voteSkipNeeded(4, 50), 2);
	assert.equal(playlistKey("  Road Trip "), "road trip");
});

test("spotify links resolve to search queries without streaming spotify audio", async () => {
	const previousId = process.env.SPOTIFY_CLIENT_ID;
	const previousSecret = process.env.SPOTIFY_CLIENT_SECRET;
	const previousFetch = global.fetch;
	process.env.SPOTIFY_CLIENT_ID = "test-id";
	process.env.SPOTIFY_CLIENT_SECRET = "test-secret";
	resetSpotifyTokenCache();

	global.fetch = async (url) => {
		const href = String(url);
		if (href.includes("/api/token")) {
			return {
				ok: true,
				json: async () => ({ access_token: "token", expires_in: 3600 }),
			};
		}
		if (href.includes("/v1/tracks/")) {
			return {
				ok: true,
				text: async () => JSON.stringify({
					name: "Song",
					artists: [{ name: "Artist" }],
					duration_ms: 120000,
					external_urls: { spotify: "https://open.spotify.com/track/abc" },
				}),
			};
		}
		throw new Error(`unexpected fetch ${href}`);
	};

	try {
		const queries = await resolveSpotifyQueries("https://open.spotify.com/track/abc");
		assert.equal(queries[0].query, "Artist - Song");
		assert.equal(queries[0].duration, 120);
	} finally {
		global.fetch = previousFetch;
		resetSpotifyTokenCache();
		if (previousId === undefined) delete process.env.SPOTIFY_CLIENT_ID;
		else process.env.SPOTIFY_CLIENT_ID = previousId;
		if (previousSecret === undefined) delete process.env.SPOTIFY_CLIENT_SECRET;
		else process.env.SPOTIFY_CLIENT_SECRET = previousSecret;
	}
});
