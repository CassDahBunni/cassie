"use strict";

/**
 * Local FFmpeg audio filters. Jockie charges for these; Cassie applies them
 * on this machine with the same FFmpeg already used for GIFs.
 */
const FILTERS = {
	bassboost: {
		aliases: ["bass", "bass boost"],
		graph: (level = "default") => {
			const gain = { soft: 5, default: 10, hard: 15, extreme: 20, unbearable: 25 }[level] || 10;
			return `bass=g=${gain}`;
		},
	},
	nightcore: { aliases: ["nc"], graph: () => "asetrate=48000*1.25,aresample=48000,atempo=1.06" },
	vaporwave: { aliases: ["vw"], graph: () => "asetrate=48000*0.8,aresample=48000,atempo=1.1" },
	"8d": { aliases: ["eightd"], graph: (speed = 2.5) => `apulsator=hz=${Math.min(10, Math.max(0.1, Number(speed) / 8 || 0.125))}` },
	karaoke: { aliases: [], graph: () => "stereotools=mlev=0.015625" },
	echo: { aliases: [], graph: () => "aecho=0.8:0.88:60:0.4" },
	distortion: { aliases: [], graph: () => "aeval='0.5*val+0.5*val*val*val'" },
	tremolo: { aliases: [], graph: () => "tremolo=f=5:d=0.5" },
	vibrato: { aliases: [], graph: () => "vibrato=f=5:d=0.5" },
	pulsator: { aliases: [], graph: () => "apulsator=hz=1" },
	speed: {
		aliases: [],
		graph: (percent = 100) => `atempo=${clampRate(percent)}`,
	},
	pitch: {
		aliases: [],
		graph: (percent = 100) => {
			const rate = clampRate(percent);
			return `asetrate=48000*${rate},aresample=48000`;
		},
	},
	rate: {
		aliases: [],
		graph: (percent = 100) => {
			const rate = clampRate(percent);
			return `asetrate=48000*${rate},aresample=48000,atempo=1`;
		},
	},
};

function clampRate(percent) {
	const value = Number(String(percent).replace(/x$/i, "").replace(/%$/, ""));
	if (!Number.isFinite(value) || value <= 0) return 1;
	const ratio = value > 4 ? value / 100 : value;
	return Math.min(2, Math.max(0.5, Number(ratio.toFixed(3))));
}

function resolveFilterName(input) {
	const raw = String(input || "").trim().toLowerCase();
	if (!raw) return null;
	if (FILTERS[raw]) return raw;
	for (const [name, spec] of Object.entries(FILTERS)) {
		if (spec.aliases.includes(raw)) return name;
	}
	return null;
}

function buildFilterGraph(active) {
	const parts = [];
	for (const [name, value] of Object.entries(active || {})) {
		const spec = FILTERS[name];
		if (!spec) continue;
		parts.push(spec.graph(value));
	}
	return parts.join(",");
}

function listFilters() {
	return Object.keys(FILTERS);
}

module.exports = {
	FILTERS,
	resolveFilterName,
	buildFilterGraph,
	listFilters,
	clampRate,
};
