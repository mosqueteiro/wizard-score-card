import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_HISTORY, addGameToHistory, clearHistory, loadHistory } from "../src/history.js";

/** @returns {import("../src/history.js").StorageLike} */
function mockStorage() {
  const map = new Map();
  return {
    getItem: (/** @type {string} */ key) => (map.has(key) ? /** @type {string} */ (map.get(key)) : null),
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => {
      map.set(key, String(value));
    },
    removeItem: (/** @type {string} */ key) => {
      map.delete(key);
    },
  };
}

/**
 * @param {string} name
 * @param {number} score
 * @returns {import("../src/history.js").HistoryEntry}
 */
function entry(name, score) {
  return { finishedAt: "2026-11-24T12:00:00.000Z", players: [{ name, totalScore: score }] };
}

test("history round-trips newest first", () => {
  const storage = mockStorage();
  addGameToHistory(storage, entry("Alice", 30));
  addGameToHistory(storage, entry("Bob", 50));
  const history = loadHistory(storage);
  assert.equal(history.length, 2);
  assert.equal(history[0]?.players[0]?.name, "Bob");
  assert.equal(history[1]?.players[0]?.name, "Alice");
});

test("history is capped to the most recent games", () => {
  const storage = mockStorage();
  for (let i = 0; i < MAX_HISTORY + 5; i++) {
    addGameToHistory(storage, entry(`P${i}`, i));
  }
  const history = loadHistory(storage);
  assert.equal(history.length, MAX_HISTORY);
  // Newest first: the last game added is present, the five oldest dropped.
  assert.equal(history[0]?.players[0]?.name, `P${MAX_HISTORY + 4}`);
  assert.equal(history[MAX_HISTORY - 1]?.players[0]?.name, "P5");
});

test("invalid stored history yields an empty list", () => {
  const storage = mockStorage();
  storage.setItem("wizard-scorecard-history-v1", "{not json");
  assert.deepEqual(loadHistory(storage), []);
  for (const bad of [
    {},
    [42],
    [{ finishedAt: 2026, players: [] }],
    [{ finishedAt: "2026-11-24", players: [{ name: 1, totalScore: 0 }] }],
  ]) {
    storage.setItem("wizard-scorecard-history-v1", JSON.stringify(bad));
    assert.deepEqual(loadHistory(storage), [], JSON.stringify(bad));
  }
});

test("clearHistory removes all records", () => {
  const storage = mockStorage();
  addGameToHistory(storage, entry("Alice", 30));
  clearHistory(storage);
  assert.deepEqual(loadHistory(storage), []);
});
