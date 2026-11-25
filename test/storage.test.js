import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addPlayer,
  commitTricks,
  createGame,
  placeBid,
  startGame,
  startRound,
} from "../src/game.js";
import { clearSavedGame, loadGame, saveGame } from "../src/storage.js";

/** @typedef {import("../src/game.js").Game} Game */

/** @returns {import("../src/storage.js").StorageLike} */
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

/** @returns {{ storage: ReturnType<mockStorage>, game: Game }} */
function setupSavedGame() {
  const storage = mockStorage();
  const game = createGame();
  addPlayer(game, "Alice");
  addPlayer(game, "Bob");
  addPlayer(game, "Charlie");
  startGame(game);
  startRound(game, "hearts");
  game.players.forEach((player) => placeBid(game, player.id, 0));
  const alice = /** @type {NonNullable<typeof game.players[number]>} */ (game.players[0]);
  commitTricks(game, new Map([[alice.id, 1]]));
  saveGame(storage, game, 4);
  return { storage, game };
}

test("a saved game round-trips through storage", () => {
  const { storage, game } = setupSavedGame();
  const loaded = loadGame(storage);
  assert.ok(loaded, "expected a saved game");
  assert.deepEqual(loaded.game, game);
  assert.equal(loaded.nextPlayerId, 4);
  assert.equal(loaded.game.state, "playing");
  // Alice bid 0 and took the trick: overbid by 1 -> -10.
  const savedAlice = /** @type {NonNullable<typeof loaded.game.players[number]>} */ (loaded.game.players[0]);
  assert.equal(savedAlice.totalScore, -10);
});

test("an empty storage yields null", () => {
  assert.equal(loadGame(mockStorage()), null);
});

test("corrupted JSON yields null", () => {
  const storage = mockStorage();
  storage.setItem("wizard-scorecard-game-v1", "{not json");
  assert.equal(loadGame(storage), null);
});

test("invalid save shapes yield null", () => {
  const storage = mockStorage();
  const cases = [
    {},
    { version: 2, nextPlayerId: 1, game: {} },
    { version: 1, nextPlayerId: 1.5, game: { state: "lobby", totalRounds: 0, players: [], rounds: [] } },
    { version: 1, nextPlayerId: 1, game: { state: "chaos", totalRounds: 0, players: [], rounds: [] } },
    {
      version: 1,
      nextPlayerId: 1,
      game: { state: "lobby", totalRounds: 0, rounds: [], players: [{ id: "x", name: "Alice", totalScore: 0 }] },
    },
  ];
  for (const bad of cases) {
    storage.setItem("wizard-scorecard-game-v1", JSON.stringify(bad));
    assert.equal(loadGame(storage), null, JSON.stringify(bad));
  }
});

test("clearSavedGame removes the save", () => {
  const { storage } = setupSavedGame();
  clearSavedGame(storage);
  assert.equal(loadGame(storage), null);
});
