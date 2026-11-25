import { test } from "node:test";
import assert from "node:assert/strict";
import { roundScore } from "../src/scoring.js";

test("a correct bid scores 20 plus 10 per bid level", () => {
  assert.equal(roundScore(0, 0), 20);
  assert.equal(roundScore(1, 1), 30);
  assert.equal(roundScore(5, 5), 70);
});

test("an overbid loses 10 per extra trick taken", () => {
  assert.equal(roundScore(1, 2), -10);
  assert.equal(roundScore(0, 3), -30);
});

test("an underbid loses 10 per missing trick", () => {
  assert.equal(roundScore(3, 1), -20);
  assert.equal(roundScore(2, 0), -20);
});
