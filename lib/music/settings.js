"use strict";

const DEFAULTS = Object.freeze({
	djRoleId: null,
	stay247: false,
	autoplay: false,
	voteSkip: true,
	voteSkipPercent: 50,
	defaultVolume: 80,
	maxTrackSeconds: null,
	announce: true,
});

const memory = new Map();

async function getSettings(prisma, guildId) {
	if (!prisma?.musicGuildConfig) {
		return { ...DEFAULTS, ...(memory.get(guildId) || {}), guildId };
	}
	try {
		const row = await prisma.musicGuildConfig.findUnique({ where: { guildId } });
		const settings = { ...DEFAULTS, ...(row || {}), guildId };
		memory.set(guildId, settings);
		return settings;
	} catch {
		return { ...DEFAULTS, ...(memory.get(guildId) || {}), guildId };
	}
}

async function updateSettings(prisma, guildId, patch) {
	const next = { ...(await getSettings(prisma, guildId)), ...patch, guildId };
	memory.set(guildId, next);
	if (!prisma?.musicGuildConfig) return next;
	try {
		await prisma.musicGuildConfig.upsert({
			where: { guildId },
			create: {
				guildId,
				djRoleId: next.djRoleId,
				stay247: next.stay247,
				autoplay: next.autoplay,
				voteSkip: next.voteSkip,
				voteSkipPercent: next.voteSkipPercent,
				defaultVolume: next.defaultVolume,
				maxTrackSeconds: next.maxTrackSeconds,
				announce: next.announce,
			},
			update: {
				djRoleId: next.djRoleId,
				stay247: next.stay247,
				autoplay: next.autoplay,
				voteSkip: next.voteSkip,
				voteSkipPercent: next.voteSkipPercent,
				defaultVolume: next.defaultVolume,
				maxTrackSeconds: next.maxTrackSeconds,
				announce: next.announce,
			},
		});
	} catch {
		/* keep the in-memory copy if the database is unavailable */
	}
	return next;
}

function playlistKey(name) {
	return String(name || "")
		.trim()
		.toLowerCase()
		.replace(/\s+/g, " ")
		.slice(0, 60);
}

module.exports = {
	DEFAULTS,
	getSettings,
	updateSettings,
	playlistKey,
	memory,
};
