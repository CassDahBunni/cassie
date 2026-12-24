"use strict";

/** Parse 90, 1:30, 1:02:03, 90s, 2m, 1h into seconds. */
function parseSeek(input) {
	const raw = String(input || "").trim().toLowerCase();
	if (!raw) return null;
	if (/^\d+(\.\d+)?$/.test(raw)) return Math.max(0, Number(raw));

	const clock = raw.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})$/);
	if (clock) {
		const hours = Number(clock[1] || 0);
		const minutes = Number(clock[2]);
		const seconds = Number(clock[3]);
		if (minutes > 59 || seconds > 59) return null;
		return hours * 3600 + minutes * 60 + seconds;
	}

	const parts = [...raw.matchAll(/(\d+(?:\.\d+)?)(h|m|s)/g)];
	if (!parts.length || parts.map((part) => part[0]).join("") !== raw) return null;
	let total = 0;
	for (const part of parts) {
		const value = Number(part[1]);
		if (part[2] === "h") total += value * 3600;
		else if (part[2] === "m") total += value * 60;
		else total += value;
	}
	return total;
}

function formatDuration(seconds) {
	if (!Number.isFinite(seconds) || seconds < 0) return "live";
	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0) {
		return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
	}
	return `${m}:${String(s).padStart(2, "0")}`;
}

module.exports = { parseSeek, formatDuration };
