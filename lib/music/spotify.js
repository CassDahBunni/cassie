"use strict";

const { getLogger } = require("../logger");

const log = getLogger("MusicSpotify");
const SPOTIFY_HOST = /(^|\.)spotify\.com$/i;
const MAX_SPOTIFY_TRACKS = 50;

let cachedToken = null;
let tokenExpiresAt = 0;

function readSpotifyConfig() {
	const envId = process.env.SPOTIFY_CLIENT_ID;
	const envSecret = process.env.SPOTIFY_CLIENT_SECRET;
	if (envId && envSecret) {
		return { clientId: envId, clientSecret: envSecret };
	}

	try {
		const config = require("../../config.json");
		const clientId = config?.spotify?.clientId;
		const clientSecret = config?.spotify?.clientSecret;
		if (clientId && clientSecret) return { clientId, clientSecret };
	} catch {
		// config.json is optional and gitignored.
	}
	return null;
}

function isSpotifyUrl(value) {
	const raw = String(value || "").trim();
	if (/^spotify:(track|album|playlist|artist):[A-Za-z0-9]+$/i.test(raw)) {
		return true;
	}
	try {
		return SPOTIFY_HOST.test(new URL(raw).hostname);
	} catch {
		return false;
	}
}

function parseSpotifyLink(value) {
	const raw = String(value || "").trim();
	const uri = raw.match(/^spotify:(track|album|playlist|artist):([A-Za-z0-9]+)$/i);
	if (uri) return { type: uri[1].toLowerCase(), id: uri[2] };

	try {
		const parsed = new URL(raw);
		if (!SPOTIFY_HOST.test(parsed.hostname)) return null;
		const parts = parsed.pathname.split("/").filter(Boolean);
		const typeIndex = parts.findIndex((part) =>
			["track", "album", "playlist", "artist"].includes(part),
		);
		if (typeIndex < 0 || !parts[typeIndex + 1]) return null;
		return {
			type: parts[typeIndex],
			id: parts[typeIndex + 1].split("?")[0],
		};
	} catch {
		return null;
	}
}

function artistNames(artists) {
	return (artists || [])
		.map((artist) => artist?.name)
		.filter(Boolean)
		.join(", ");
}

function searchQueryFor(item) {
	const title = item?.name || "";
	const artists = artistNames(item?.artists);
	return [artists, title].filter(Boolean).join(" - ");
}

async function spotifyFetch(url, token) {
	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: "application/json",
		},
		signal: AbortSignal.timeout(10000),
	});
	const text = await response.text();
	let data = null;
	try {
		data = text ? JSON.parse(text) : null;
	} catch {
		data = null;
	}
	if (!response.ok) {
		const err = new Error(data?.error?.message || `Spotify HTTP ${response.status}`);
		err.status = response.status;
		throw err;
	}
	return data;
}

async function getAccessToken() {
	const creds = readSpotifyConfig();
	if (!creds) {
		const err = new Error("spotify_unconfigured");
		err.code = "spotify_unconfigured";
		err.detail =
			"Spotify links need SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on this host. Search the song name, or paste a YouTube, SoundCloud, or direct audio link.";
		throw err;
	}

	if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;

	const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
	const response = await fetch("https://accounts.spotify.com/api/token", {
		method: "POST",
		headers: {
			Authorization: `Basic ${basic}`,
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: "grant_type=client_credentials",
		signal: AbortSignal.timeout(10000),
	});
	const data = await response.json().catch(() => null);
	if (!response.ok || !data?.access_token) {
		const err = new Error("spotify_auth");
		err.code = "spotify_auth";
		err.detail = "Spotify rejected the client ID or secret on this host.";
		throw err;
	}

	cachedToken = data.access_token;
	tokenExpiresAt = Date.now() + Math.max(30, (data.expires_in || 3600) - 60) * 1000;
	return cachedToken;
}

function playlistItemTrack(entry) {
	return entry?.item || entry?.track || null;
}

async function loadPlaylistTracks(token, playlistId, limit) {
	const tracks = [];
	let url = `https://api.spotify.com/v1/playlists/${playlistId}/items?limit=50`;
	let page;
	try {
		page = await spotifyFetch(url, token);
	} catch (err) {
		if (err.status !== 404) throw err;
		url = `https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=50`;
		page = await spotifyFetch(url, token);
	}
	while (page && tracks.length < limit) {
		for (const entry of page?.items || []) {
			const track = playlistItemTrack(entry);
			if (!track || track.is_local || track.type === "episode") continue;
			tracks.push(track);
			if (tracks.length >= limit) break;
		}
		url = page?.next || null;
		page = url && tracks.length < limit ? await spotifyFetch(url, token) : null;
	}
	return tracks;
}

async function loadAlbumTracks(token, albumId, limit) {
	const album = await spotifyFetch(`https://api.spotify.com/v1/albums/${albumId}`, token);
	const tracks = [];
	let url = `https://api.spotify.com/v1/albums/${albumId}/tracks?limit=50`;
	while (url && tracks.length < limit) {
		const page = await spotifyFetch(url, token);
		for (const item of page?.items || []) {
			tracks.push({
				...item,
				album: { name: album?.name, images: album?.images },
			});
			if (tracks.length >= limit) break;
		}
		url = page?.next || null;
	}
	return tracks;
}

/**
 * Read Spotify metadata only. Cassie still finds playable audio with yt-dlp.
 */
async function resolveSpotifyQueries(value, { single = false } = {}) {
	const link = parseSpotifyLink(value);
	if (!link) {
		const err = new Error("spotify_bad_link");
		err.code = "spotify_bad_link";
		err.detail = "That Spotify link is not a track, album, playlist, or artist.";
		throw err;
	}

	const token = await getAccessToken();
	const limit = single ? 1 : MAX_SPOTIFY_TRACKS;
	let items = [];

	try {
		if (link.type === "track") {
			items = [await spotifyFetch(`https://api.spotify.com/v1/tracks/${link.id}`, token)];
		} else if (link.type === "album") {
			items = await loadAlbumTracks(token, link.id, limit);
		} else if (link.type === "playlist") {
			items = await loadPlaylistTracks(token, link.id, limit);
		} else if (link.type === "artist") {
			const data = await spotifyFetch(
				`https://api.spotify.com/v1/artists/${link.id}/top-tracks?market=US`,
				token,
			);
			items = (data?.tracks || []).slice(0, limit);
		}
	} catch (err) {
		log.debug("Spotify metadata lookup failed:", err.message || err);
		const wrapped = new Error("spotify_lookup");
		wrapped.code = "spotify_lookup";
		wrapped.detail = "I couldn't read that Spotify link. It may be private or unavailable.";
		throw wrapped;
	}

	const queries = items
		.map((item) => ({
			query: searchQueryFor(item),
			title: item?.name || "Unknown track",
			spotifyUrl: item?.external_urls?.spotify || null,
			duration: Number.isFinite(item?.duration_ms) ? Math.round(item.duration_ms / 1000) : null,
		}))
		.filter((item) => item.query);

	if (!queries.length) {
		const err = new Error("not_found");
		err.code = "not_found";
		err.detail = "That Spotify link had no playable tracks.";
		throw err;
	}
	return queries;
}

function resetSpotifyTokenCache() {
	cachedToken = null;
	tokenExpiresAt = 0;
}

module.exports = {
	isSpotifyUrl,
	parseSpotifyLink,
	searchQueryFor,
	resolveSpotifyQueries,
	readSpotifyConfig,
	resetSpotifyTokenCache,
	MAX_SPOTIFY_TRACKS,
};
