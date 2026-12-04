// Game state and rules, mirroring specs/wizard-scorecard.allium.
// State is plain data; every mutation is validated here so views stay dumb.
import { roundScore } from "./scoring.js";

/**
 * @typedef {"lobby" | "playing" | "game_over"} GameState
 * @typedef {"bidding" | "trick_play" | "scored"} RoundPhase
 * @typedef {"hearts" | "diamonds" | "clubs" | "spades"} Suit
 */

/**
 * @typedef {Object} Player
 * @property {number} id
 * @property {string} name
 * @property {number} totalScore
 */

/**
 * @typedef {Object} Round
 * @property {number} roundNumber
 * @property {RoundPhase} phase
 * @property {Suit | null} trumpSuit
 * @property {Record<number, number>} bids - playerId -> bid amount
 * @property {Record<number, number>} tricks - trickNumber -> winner playerId
 */

/**
 * @typedef {Object} Game
 * @property {GameState} state
 * @property {number} totalRounds
 * @property {Player[]} players
 * @property {Round[]} rounds
 */

/** @type {Suit[]} */
export const SUITS = ["hearts", "diamonds", "clubs", "spades"];
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
const DECK_SIZE = 60;

let nextPlayerId = 1;

/** @returns {number} */
export function getNextPlayerId() {
  return nextPlayerId;
}

/** @param {number} value */
export function setNextPlayerId(value) {
  nextPlayerId = value;
}

/** @returns {Game} */
export function createGame() {
  return { state: "lobby", totalRounds: 0, players: [], rounds: [] };
}

/**
 * @param {Game} game
 * @param {string} name
 */
export function addPlayer(game, name) {
  if (game.state !== "lobby") throw new Error("Players can only be added before the game starts.");
  if (game.players.length >= MAX_PLAYERS) throw new Error(`A game supports at most ${MAX_PLAYERS} players.`);
  const trimmed = String(name).trim();
  if (trimmed.length === 0) throw new Error("Player name must not be empty.");
  if (game.players.some((p) => p.name === trimmed)) {
    throw new Error(`A player named "${trimmed}" already exists.`);
  }
  game.players.push({ id: nextPlayerId++, name: trimmed, totalScore: 0 });
}

/**
 * @param {Game} game
 * @param {number} playerId
 */
export function removePlayer(game, playerId) {
  if (game.state !== "lobby") throw new Error("Players can only be removed before the game starts.");
  const index = game.players.findIndex((p) => p.id === playerId);
  if (index === -1) throw new Error("Unknown player.");
  game.players.splice(index, 1);
}

/**
 * Move a player one position in the seating order (lobby only). Order
 * determines the dealer rotation and turn order once the game starts.
 * @param {Game} game
 * @param {number} playerId
 * @param {-1 | 1} offset -1 moves toward first (up), +1 toward last (down)
 */
export function movePlayer(game, playerId, offset) {
  if (game.state !== "lobby") throw new Error("Players can only be reordered before the game starts.");
  const index = game.players.findIndex((p) => p.id === playerId);
  if (index === -1) throw new Error("Unknown player.");
  const target = index + offset;
  if (target < 0 || target >= game.players.length) {
    throw new Error("The player is already at that end of the order.");
  }
  // Re-read both elements for noUncheckedIndexedAccess; the bounds checks
  // above guarantee they exist.
  const player = game.players[index];
  const neighbour = game.players[target];
  if (player === undefined || neighbour === undefined) throw new Error("Unknown player.");
  game.players[index] = neighbour;
  game.players[target] = player;
}

/** @param {Game} game */
export function startGame(game) {
  if (game.state !== "lobby") throw new Error("The game has already started.");
  const count = game.players.length;
  if (count < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players to start.`);
  game.state = "playing";
  game.totalRounds = DECK_SIZE / count;
}

/**
 * @param {Game} game
 * @param {Suit | null} [trumpSuit]
 */
export function startRound(game, trumpSuit = null) {
  if (game.state !== "playing") throw new Error("The game is not in progress.");
  const previous = currentRound(game);
  if (previous !== null && previous.phase !== "scored") {
    throw new Error("The current round is not finished yet.");
  }
  const roundNumber = game.rounds.length + 1;
  if (roundNumber > game.totalRounds) throw new Error("All rounds have been played.");
  if (trumpSuit !== null && !SUITS.includes(trumpSuit)) throw new Error("Invalid trump suit.");
  game.rounds.push({ roundNumber, phase: "bidding", trumpSuit, bids: {}, tricks: {} });
}

/** @param {Game} game @returns {Round | null} */
export function currentRound(game) {
  return game.rounds[game.rounds.length - 1] ?? null;
}

/**
 * Abandon the current or completed game: return to the lobby, keeping the
 * players with their scores reset. This is an explicit scorekeeper action —
 * undo/history remain out of scope (see the spec).
 * @param {Game} game
 */
export function abandonGame(game) {
  if (game.state === "lobby") throw new Error("There is no game to abandon.");
  for (const player of game.players) player.totalScore = 0;
  game.rounds = [];
  game.totalRounds = 0;
  game.state = "lobby";
}

/**
 * The dealer rotates through the player order by round number.
 * @param {Game} game
 * @param {number} roundNumber
 * @returns {Player | null}
 */
export function dealerOf(game, roundNumber) {
  return game.players[(roundNumber - 1) % game.players.length] ?? null;
}

/**
 * Turn order: bidding starts with the player left of the dealer.
 * @param {Game} game
 * @param {number} roundNumber
 * @returns {Player[]}
 */
export function turnOrder(game, roundNumber) {
  const dealer = dealerOf(game, roundNumber);
  if (dealer === null) return [...game.players];
  const start = game.players.indexOf(dealer) + 1;
  return [...game.players.slice(start), ...game.players.slice(0, start)];
}

/**
 * @param {Game} game
 * @param {number} playerId
 * @param {number} amount
 */
export function placeBid(game, playerId, amount) {
  const round = currentRound(game);
  if (round === null || round.phase !== "bidding") {
    throw new Error("Bids can only be placed during the bidding phase.");
  }
  if (!hasPlayer(game, playerId)) throw new Error("Unknown player.");
  if (!Number.isInteger(amount)) throw new Error("Bid must be a whole number.");
  if (amount < 0 || amount > round.roundNumber) {
    throw new Error(`Bid must be between 0 and ${round.roundNumber}.`);
  }
  if (round.bids[playerId] !== undefined) throw new Error("This player has already bid.");
  round.bids[playerId] = amount;
  // Rule AdvanceToTrickPlay: all players have bid.
  if (Object.keys(round.bids).length === game.players.length) {
    round.phase = "trick_play";
  }
}

/**
 * @param {Game} game
 * @param {number} winnerId
 */
export function recordTrick(game, winnerId) {
  const round = currentRound(game);
  if (round === null || round.phase !== "trick_play") {
    throw new Error("Tricks can only be recorded during trick play.");
  }
  if (!hasPlayer(game, winnerId)) throw new Error("Unknown player.");
  const trickNumber = Object.keys(round.tricks).length + 1;
  if (trickNumber > round.roundNumber) throw new Error("All tricks have already been recorded.");
  round.tricks[trickNumber] = winnerId;
  // Rule AdvanceToScored: all tricks recorded — score the round.
  if (trickNumber === round.roundNumber) {
    scoreRound(game, round);
  }
}

/**
 * Assign each player their drafted trick wins and score the round.
 * Trick numbers are assigned sequentially per player; only the totals
 * matter for scoring.
 * @param {Game} game
 * @param {Map<number, number>} drafts - playerId -> trick count
 */
export function commitTricks(game, drafts) {
  const round = currentRound(game);
  if (round === null || round.phase !== "trick_play") {
    throw new Error("Tricks can only be recorded during trick play.");
  }
  const total = game.players.reduce((sum, player) => sum + (drafts.get(player.id) ?? 0), 0);
  if (total !== round.roundNumber) {
    throw new Error(`Expected exactly ${round.roundNumber} tricks, got ${total}.`);
  }
  for (const player of game.players) {
    const count = drafts.get(player.id) ?? 0;
    for (let i = 0; i < count; i++) {
      recordTrick(game, player.id);
    }
  }
}

/**
 * @param {Round} round
 * @param {number} playerId
 * @returns {number}
 */
export function tricksTaken(round, playerId) {
  return Object.values(round.tricks).filter((id) => id === playerId).length;
}

// Classic Wizard scoring — the formula lives in scoring.js so it can be
// tested in isolation; this applies it and ends the game on the last round.
/**
 * @param {Game} game
 * @param {Round} round
 */
export function scoreRound(game, round) {
  if (round.phase !== "trick_play") {
    throw new Error("A round can only be scored after trick play.");
  }
  for (const player of game.players) {
    player.totalScore += roundScore(round.bids[player.id] ?? 0, tricksTaken(round, player.id));
  }
  round.phase = "scored";
  // Rule EndGame: the last round has been scored.
  if (round.roundNumber >= game.totalRounds) {
    game.state = "game_over";
  }
}

/**
 * @param {Game} game
 * @param {number} playerId
 * @returns {boolean}
 */
function hasPlayer(game, playerId) {
  return game.players.some((p) => p.id === playerId);
}
