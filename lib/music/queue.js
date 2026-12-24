"use strict";

const MAX_QUEUE = 100;

/**
 * Per-guild upcoming-track list. Positions are 1-based and always
 * consecutive, so removing a song does not leave a hole.
 */
class MusicQueue {
	constructor() {
		this.current = null;
		this.tracks = [];
		this.history = [];
	}

	get size() {
		return this.tracks.length;
	}

	enqueue(track) {
		if (this.tracks.length >= MAX_QUEUE) {
			return { error: "full" };
		}
		this.tracks.push(track);
		return { position: this.tracks.length, track };
	}

	enqueueMany(tracks) {
		const added = [];
		for (const track of tracks) {
			const result = this.enqueue(track);
			if (result.error) return { error: "full", added };
			added.push(result);
		}
		return { added };
	}

	insertNext(track) {
		if (this.tracks.length >= MAX_QUEUE) return { error: "full" };
		this.tracks.unshift(track);
		return { position: 1, track };
	}

	/**
	 * Remove the upcoming song at a 1-based position.
	 * Remaining songs keep their relative order and get fresh 1..n numbers.
	 */
	remove(position) {
		const index = Number(position);
		if (!Number.isInteger(index) || index < 1 || index > this.tracks.length) {
			return { error: "bad_position", length: this.tracks.length };
		}
		const [removed] = this.tracks.splice(index - 1, 1);
		return { removed, position: index };
	}

	removeLast() {
		if (!this.tracks.length) return { error: "empty" };
		const removed = this.tracks.pop();
		return { removed, position: this.tracks.length + 1 };
	}

	removeRange(start, end) {
		const from = Number(start);
		const to = Number(end);
		if (
			!Number.isInteger(from) ||
			!Number.isInteger(to) ||
			from < 1 ||
			to < from ||
			to > this.tracks.length
		) {
			return { error: "bad_range", length: this.tracks.length };
		}
		const removed = this.tracks.splice(from - 1, to - from + 1);
		return { removed, start: from, end: to };
	}

	removeUser(userId) {
		const kept = [];
		const removed = [];
		for (const track of this.tracks) {
			if (track.requestedBy === userId) removed.push(track);
			else kept.push(track);
		}
		this.tracks = kept;
		return { removed };
	}

	removeDuplicates() {
		const seen = new Set();
		const kept = [];
		let removed = 0;
		const keyOf = (track) =>
			String(track.webpageUrl || track.title || "").toLowerCase();
		if (this.current) seen.add(keyOf(this.current));
		for (const track of this.tracks) {
			const key = keyOf(track);
			if (seen.has(key)) {
				removed += 1;
				continue;
			}
			seen.add(key);
			kept.push(track);
		}
		this.tracks = kept;
		return { removed };
	}

	clear() {
		const count = this.tracks.length;
		this.tracks = [];
		return count;
	}

	reverse() {
		this.tracks.reverse();
		return this.tracks.length;
	}

	move(from, to) {
		const start = Number(from);
		const dest = Number(to);
		if (
			!Number.isInteger(start) ||
			!Number.isInteger(dest) ||
			start < 1 ||
			dest < 1 ||
			start > this.tracks.length ||
			dest > this.tracks.length
		) {
			return { error: "bad_position", length: this.tracks.length };
		}
		const [track] = this.tracks.splice(start - 1, 1);
		this.tracks.splice(dest - 1, 0, track);
		return { track, from: start, to: dest };
	}

	swap(a, b) {
		const left = Number(a);
		const right = Number(b);
		if (
			!Number.isInteger(left) ||
			!Number.isInteger(right) ||
			left < 1 ||
			right < 1 ||
			left > this.tracks.length ||
			right > this.tracks.length
		) {
			return { error: "bad_position", length: this.tracks.length };
		}
		[this.tracks[left - 1], this.tracks[right - 1]] = [
			this.tracks[right - 1],
			this.tracks[left - 1],
		];
		return { left, right };
	}

	sort(kind = "title") {
		const copy = [...this.tracks];
		if (kind === "duration") {
			copy.sort((a, b) => (a.duration || 0) - (b.duration || 0));
		} else if (kind === "requester") {
			copy.sort((a, b) =>
				String(a.requestedBy || "").localeCompare(String(b.requestedBy || "")),
			);
		} else {
			copy.sort((a, b) =>
				String(a.title || "").localeCompare(String(b.title || ""), undefined, {
					sensitivity: "base",
				}),
			);
		}
		this.tracks = copy;
		return this.tracks.length;
	}

	skipTo(position) {
		const index = Number(position);
		if (!Number.isInteger(index) || index < 1 || index > this.tracks.length) {
			return { error: "bad_position", length: this.tracks.length };
		}
		if (this.current) this.history.push(this.current);
		const skipped = this.tracks.splice(0, index - 1);
		this.history.push(...skipped);
		this.current = this.tracks.shift() || null;
		return { current: this.current, skipped: skipped.length };
	}

	previous() {
		if (!this.history.length) return { error: "no_history" };
		if (this.current) this.tracks.unshift(this.current);
		this.current = this.history.pop();
		return { current: this.current };
	}

	shuffle(random = Math.random) {
		for (let i = this.tracks.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[this.tracks[i], this.tracks[j]] = [this.tracks[j], this.tracks[i]];
		}
		return this.tracks.length;
	}

	/**
	 * Advance to the next song.
	 * `skipped` is true when the user asked to skip, which always leaves
	 * the current track even if loop-track is on.
	 */
	advance({ loop = "off", skipped = false } = {}) {
		if (!skipped && loop === "track" && this.current) {
			return this.current;
		}

		if (this.current) this.history.push(this.current);

		if (loop === "queue" && this.current) {
			this.tracks.push(this.current);
		}

		this.current = this.tracks.shift() || null;
		return this.current;
	}

	snapshot() {
		return {
			current: this.current,
			upcoming: this.tracks.map((track, i) => ({
				position: i + 1,
				track,
			})),
			history: this.history.slice(-10),
		};
	}
}

module.exports = { MusicQueue, MAX_QUEUE };
