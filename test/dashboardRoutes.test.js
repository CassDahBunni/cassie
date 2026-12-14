const test = require("node:test");
const assert = require("node:assert/strict");

test("dashboard guard and community routes load", () => {
	const { guard } = require("../lib/dashboardGuard");
	assert.equal(typeof guard, "function");

	for (const file of [
		"guild-autoreplies.js",
		"guild-autoreplies-update.js",
		"guild-confessions.js",
		"guild-confessions-update.js",
		"guild-suggestions.js",
		"guild-suggestions-update.js",
		"guild-shop.js",
		"guild-shop-update.js",
	]) {
		const route = require(`../routes/api/data/${file}`);
		assert.equal(typeof route.handler, "function", file);
		assert.ok(route.path, file);
	}
});
