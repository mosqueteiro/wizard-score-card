// Game persistence. Saves the whole game state (plus the player-id counter)
// as JSON so an in-progress scorecard survives refreshes and offline use.
// Storage is injected, keeping this module testable outside the browser.
import { MAX_PLAYERS } from "./game.js";

/** @typedef {import("./game.js").Game} Game */

const KEY = "wizard-scorecard-game-v1";

/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} StorageLike */

/**
 * @param {StorageLike} storage
 * @param {Game} game
 * @param {number} nextPlayerId
 */
export function saveGame(storage, game, nextPlayerId) {
  storage.setItem(KEY, JSON.stringify({ version: 1, nextPlayerId, game }));
}

/**
 * @param {StorageLike} storage
 * @returns {{ game: Game, nextPlayerId: number } | null} null when absent or invalid
 */
export function loadGame(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return null;
    const data = JSON.parse(raw);
    return isValidSave(data) ? { game: data.game, nextPlayerId: data.nextPlayerId } : null;
  } catch {
    return null;
  }
}

/** @param {StorageLike} storage */
export function clearSavedGame(storage) {
  storage.removeItem(KEY);
}

/**
 * Structural validation: rejects corrupted or tampered saves instead of
 * trusting whatever JSON is in storage.
 * @param {unknown} data
 * @returns {boolean}
 */
function isValidSave(data) {
  if (typeof data !== "object" || data === null) return false;
  const save = /** @type {{ version?: unknown, nextPlayerId?: unknown, game?: unknown }} */ (data);
  if (save.version !== 1) return false;
  if (typeof save.nextPlayerId !== "number" || !Number.isInteger(save.nextPlayerId)) return false;
  const game = save.game;
  if (typeof game !== "object" || game === null) return false;
  const g = /** @type {Record<string, unknown>} */ (game);
  if (!["lobby", "playing", "game_over"].includes(/** @type {string} */ (g.state))) return false;
  if (typeof g.totalRounds !== "number" || g.totalRounds < 0) return false;
  if (!isValidPlayers(g.players) || !Array.isArray(g.rounds)) return false;
  return true;
}

/**
 * @param {unknown} players
 * @returns {boolean}
 */
function isValidPlayers(players) {
  if (!Array.isArray(players) || players.length > MAX_PLAYERS) return false;
  return players.every((player) => {
    if (typeof player !== "object" || player === null) return false;
    const p = /** @type {Record<string, unknown>} */ (player);
    return (
      typeof p.id === "number" &&
      typeof p.name === "string" &&
      typeof p.totalScore === "number"
    );
  });
}
