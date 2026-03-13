const assert = require("node:assert/strict");
const { getCurrentSeason } = require("../backend/utils/season");

const tests = [
  () => assert.equal(getCurrentSeason(new Date("2026-01-11T00:00:00.000Z")), "2026-Q1"),
  () => assert.equal(getCurrentSeason(new Date("2026-05-11T00:00:00.000Z")), "2026-Q2"),
  () => assert.equal(getCurrentSeason(new Date("2026-08-11T00:00:00.000Z")), "2026-Q3"),
  () => assert.equal(getCurrentSeason(new Date("2026-11-11T00:00:00.000Z")), "2026-Q4")
];

for (const test of tests) test();
console.log("All tests passed.");
