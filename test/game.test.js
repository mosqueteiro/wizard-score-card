import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  addPlayer,
  createGame,
  currentRound,
  dealerOf,
  movePlayerTo,
  placeBid,
  recordTrick,
  removePlayer,
  startGame,
  startRound,
  tricksTaken,
  turnOrder,
} from "../src/game.js";
// commitTricks and abandonGame are imported separately below for clarity.
import { abandonGame, commitTricks } from "../src/game.js";

/** @typedef {import("../src/game.js").Game} Game */
/** @typedef {import("../src/game.js").Player} Player */

/**
 * @param {number} playerCount
 * @returns {Game}
 */
function setupGame(playerCount) {
  const game = createGame();
  for (let i = 1; i <= playerCount; i++) addPlayer(game, `Player ${i}`);
  startGame(game);
  return game;
}

/**
 * @param {Game} game
 * @param {number} index
 * @returns {Player}
 */
function nth(game, index) {
  const player = game.players[index];
  assert.ok(player, `no player at index ${index}`);
  return player;
}

/**
 * @param {Game} game
 * @param {number[]} bids
 * @param {number[]} winnerIds
 */
function playRound(game, bids, winnerIds) {
  startRound(game, null);
  game.players.forEach((player, i) => {
    const bid = bids[i];
    assert.ok(bid !== undefined, "missing bid for player");
    placeBid(game, player.id, bid);
  });
  for (const winnerId of winnerIds) recordTrick(game, winnerId);
}

test("startGame requires at least 3 players", () => {
  const game = createGame();
  addPlayer(game, "P1");
  addPlayer(game, "P2");
  assert.throws(() => startGame(game), /at least 3 players/);
});

test("totalRounds is 60 divided by the player count", () => {
  for (let count = 3; count <= 6; count++) {
    const game = setupGame(count);
    assert.equal(game.totalRounds, 60 / count);
    assert.equal(game.state, "playing");
  }
});

test("player management", () => {
  const game = createGame();
  addPlayer(game, "Alice");
  addPlayer(game, "Bob");
  assert.throws(() => addPlayer(game, "Alice"), /already exists/);
  assert.throws(() => addPlayer(game, "  "), /not be empty/);
  const alice = nth(game, 0);
  removePlayer(game, alice.id);
  assert.equal(game.players.length, 1);
  assert.throws(() => removePlayer(game, 9999), /Unknown player/);
  addPlayer(game, "Carol");
  addPlayer(game, "Dave");
  addPlayer(game, "Eve");
  startGame(game);
  assert.throws(() => addPlayer(game, "Faythe"), /before the game starts/);
  assert.throws(() => removePlayer(game, alice.id), /before the game starts/);
});

test("players are capped at 6", () => {
  const game = createGame();
  for (let i = 1; i <= MAX_PLAYERS; i++) addPlayer(game, `P${i}`);
  assert.throws(() => addPlayer(game, "Extra"), /at most 6/);
});

test("movePlayerTo places a player at any position in the seating order", () => {
  const game = createGame();
  addPlayer(game, "Alice");
  addPlayer(game, "Bob");
  addPlayer(game, "Carol");
  addPlayer(game, "Dave");
  const names = () => game.players.map((p) => p.name);

  movePlayerTo(game, nth(game, 0).id, 2); // Alice to the middle
  assert.deepEqual(names(), ["Bob", "Carol", "Alice", "Dave"]);

  movePlayerTo(game, nth(game, 3).id, 0); // Dave to the top
  assert.deepEqual(names(), ["Dave", "Bob", "Carol", "Alice"]);

  movePlayerTo(game, nth(game, 2).id, 2); // same position is a no-op
  assert.deepEqual(names(), ["Dave", "Bob", "Carol", "Alice"]);

  // Out-of-range positions, non-integers and unknown players are rejected.
  assert.throws(() => movePlayerTo(game, nth(game, 0).id, -1), /Invalid player position/);
  assert.throws(() => movePlayerTo(game, nth(game, 0).id, 4), /Invalid player position/);
  assert.throws(() => movePlayerTo(game, nth(game, 0).id, 1.5), /Invalid player position/);
  assert.throws(() => movePlayerTo(game, 9999, 0), /Unknown player/);
  assert.deepEqual(names(), ["Dave", "Bob", "Carol", "Alice"]);
});

test("the seating order drives dealer rotation and turn order", () => {
  const game = createGame();
  addPlayer(game, "Alice");
  addPlayer(game, "Bob");
  addPlayer(game, "Carol");
  movePlayerTo(game, nth(game, 1).id, 0); // Bob now first
  startGame(game);

  const dealer = dealerOf(game, 1);
  assert.ok(dealer);
  assert.equal(dealer.name, "Bob");
  assert.deepEqual(turnOrder(game, 1).map((p) => p.name), ["Alice", "Carol", "Bob"]);
});

test("players can only be reordered before the game starts", () => {
  const game = setupGame(3);
  assert.throws(() => movePlayerTo(game, nth(game, 0).id, 2), /before the game starts/);
});

test("a new round cannot start while the previous one is unfinished", () => {
  const game = setupGame(3);
  startRound(game, null);
  assert.throws(() => startRound(game, "hearts"), /not finished/);
});

test("bids must be within 0..roundNumber", () => {
  const game = setupGame(3);
  startRound(game, "hearts");
  const p1 = nth(game, 0);
  assert.throws(() => placeBid(game, p1.id, -1), /between 0 and 1/);
  assert.throws(() => placeBid(game, p1.id, 2), /between 0 and 1/);
  assert.throws(() => placeBid(game, p1.id, 1.5), /whole number/);
  placeBid(game, p1.id, 1);
  assert.throws(() => placeBid(game, p1.id, 0), /already bid/);
});

test("bidding advances to trick play once every player has bid", () => {
  const game = setupGame(3);
  startRound(game, null);
  placeBid(game, nth(game, 0).id, 0);
  assert.equal(currentRound(game)?.phase, "bidding");
  placeBid(game, nth(game, 1).id, 0);
  assert.equal(currentRound(game)?.phase, "bidding");
  placeBid(game, nth(game, 2).id, 0);
  assert.equal(currentRound(game)?.phase, "trick_play");
  assert.throws(() => placeBid(game, nth(game, 0).id, 0), /bidding phase/);
});

test("trick recording validates and auto-scores the round", () => {
  const game = setupGame(3);
  startRound(game, null);
  assert.throws(() => recordTrick(game, nth(game, 0).id), /trick play/);

  // Round 1: one trick; p1 takes it with bid 0 (overbid by 1).
  const p1 = nth(game, 0);
  const p2 = nth(game, 1);
  const p3 = nth(game, 2);
  placeBid(game, p1.id, 0);
  placeBid(game, p2.id, 0);
  placeBid(game, p3.id, 0);
  recordTrick(game, p1.id);
  assert.equal(currentRound(game)?.phase, "scored");
  assert.equal(p1.totalScore, -10);
  assert.equal(p2.totalScore, 20);
  assert.equal(p3.totalScore, 20);

  // Round 2: two tricks; p1 bids 1 and takes 1, p2 bids 0 and takes 1.
  startRound(game, "hearts");
  placeBid(game, p1.id, 1);
  placeBid(game, p2.id, 0);
  placeBid(game, p3.id, 1);
  assert.throws(() => recordTrick(game, p1.id + 999), /Unknown player/);
  recordTrick(game, p2.id);
  assert.equal(currentRound(game)?.phase, "trick_play");
  recordTrick(game, p1.id);
  assert.equal(currentRound(game)?.phase, "scored");
  assert.throws(() => recordTrick(game, p3.id), /trick play/);
  // Totals: p1 -10 + 30 = 20; p2 20 - 10 = 10; p3 20 - 10 = 10.
  assert.equal(p1.totalScore, 20);
  assert.equal(p2.totalScore, 10);
  assert.equal(p3.totalScore, 10);
  assert.equal(game.state, "playing");
});

test("the game ends after the last round is scored", () => {
  const game = setupGame(3); // 20 rounds
  const p1 = nth(game, 0);
  const p2 = nth(game, 1);
  const p3 = nth(game, 2);
  for (let round = 1; round <= game.totalRounds; round++) {
    playRound(game, [0, 0, 0], Array(round).fill(p1.id));
    assert.equal(currentRound(game)?.phase, "scored");
  }
  assert.equal(game.state, "game_over");
  assert.equal(game.rounds.length, game.totalRounds);
  // p1 bid 0 and took every trick in every round: -10 * (1+2+...+20) = -2100.
  // p2 and p3 bid 0, took 0: +20 per round = 400.
  assert.equal(p1.totalScore, -2100);
  assert.equal(p2.totalScore, 400);
  assert.equal(p3.totalScore, 400);
  assert.throws(() => startRound(game, "hearts"), /not in progress/);
});

test("dealer and turn order rotate by round", () => {
  const game = setupGame(3);
  const p1 = nth(game, 0);
  const p2 = nth(game, 1);
  const p3 = nth(game, 2);
  // Dealer rotates: p1 deals round 1, then p2, p3, wrapping to p1.
  assert.equal(dealerOf(game, 1)?.id, p1.id);
  assert.equal(dealerOf(game, 2)?.id, p2.id);
  assert.equal(dealerOf(game, 3)?.id, p3.id);
  assert.equal(dealerOf(game, 4)?.id, p1.id);
  // Bidding starts left of the dealer and wraps around.
  assert.deepEqual(turnOrder(game, 1).map((p) => p.id), [p2.id, p3.id, p1.id]);
  assert.deepEqual(turnOrder(game, 3).map((p) => p.id), [p1.id, p2.id, p3.id]);
  assert.deepEqual(turnOrder(game, 2).map((p) => p.id), [p3.id, p1.id, p2.id]);
});

test("abandonGame keeps players, resets scores, and allows a fresh game", () => {
  const game = setupGame(3);
  const p1 = nth(game, 0);
  playRound(game, [0, 0, 0], [p1.id]); // p1: -10, others: +20
  assert.notEqual(p1.totalScore, 0);

  abandonGame(game);
  assert.equal(game.state, "lobby");
  assert.equal(game.rounds.length, 0);
  assert.equal(game.totalRounds, 0);
  assert.equal(game.players.length, 3);
  assert.equal(p1.id, nth(game, 0).id); // same players, same order
  assert.equal(p1.totalScore, 0);

  assert.throws(() => abandonGame(game), /no game to abandon/);

  // The kept players can immediately start a new game.
  startGame(game);
  assert.equal(game.state, "playing");
  assert.equal(game.totalRounds, 20);
  startRound(game, null);
  assert.equal(currentRound(game)?.roundNumber, 1);
});

test("abandonGame returns a finished game to the lobby with players kept", () => {
  const game = setupGame(6); // 10 rounds
  const p1 = nth(game, 0);
  for (let round = 1; round <= game.totalRounds; round++) {
    playRound(game, [0, 0, 0, 0, 0, 0], Array(round).fill(p1.id));
  }
  assert.equal(game.state, "game_over");

  abandonGame(game);
  assert.equal(game.state, "lobby");
  assert.equal(game.rounds.length, 0);
  assert.equal(game.totalRounds, 0);
  assert.equal(game.players.length, 6);
  for (const player of game.players) assert.equal(player.totalScore, 0);
});

test("commitTricks validates the total and scores the round", () => {
  const game = setupGame(3);
  const p1 = nth(game, 0);
  const p2 = nth(game, 1);
  const p3 = nth(game, 2);

  // Round 1: one trick, p1 takes it (bid 1).
  startRound(game, null);
  placeBid(game, p1.id, 1);
  placeBid(game, p2.id, 0);
  placeBid(game, p3.id, 0);
  assert.throws(() => commitTricks(game, new Map([[p2.id, 2]])), /Expected exactly 1 tricks, got 2/);
  commitTricks(game, new Map([[p1.id, 1]]));
  assert.equal(currentRound(game)?.phase, "scored");
  assert.equal(p1.totalScore, 30);
  assert.equal(p2.totalScore, 20);
  assert.equal(p3.totalScore, 20);

  // Round 2: two tricks; wrong totals are rejected, correct ones scored.
  startRound(game, "hearts");
  placeBid(game, p1.id, 1);
  placeBid(game, p2.id, 0);
  placeBid(game, p3.id, 1);
  assert.throws(() => commitTricks(game, new Map([[p1.id, 1]])), /Expected exactly 2 tricks, got 1/);
  commitTricks(game, new Map([
    [p1.id, 0],
    [p2.id, 1],
    [p3.id, 1],
  ]));
  assert.equal(currentRound(game)?.phase, "scored");
  // Totals: p1 30 - 10 = 20; p2 20 - 10 = 10; p3 20 + 30 = 50.
  assert.equal(p1.totalScore, 20);
  assert.equal(p2.totalScore, 10);
  assert.equal(p3.totalScore, 50);
  assert.equal(game.state, "playing");
});
