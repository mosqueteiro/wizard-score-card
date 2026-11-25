// Game history: completed games' final standings, kept locally and capped
// to recent entries. Storage is injected, keeping this module testable
// outside the browser (mirrors src/storage.js).
const KEY = "wizard-scorecard-history-v1";
export const MAX_HISTORY = 20;

/**
 * @typedef {Object} HistoryEntry
 * @property {string} finishedAt - ISO timestamp of when the game ended
 * @property {Array<{ name: string, totalScore: number }>} players
 */

/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} StorageLike */

/**
 * @param {StorageLike} storage
 * @param {HistoryEntry} entry
 */
export function addGameToHistory(storage, entry) {
  const entries = loadHistory(storage);
  entries.unshift(entry);
  if (entries.length > MAX_HISTORY) entries.length = MAX_HISTORY;
  storage.setItem(KEY, JSON.stringify(entries));
}

/**
 * @param {StorageLike} storage
 * @returns {HistoryEntry[]} empty when absent or invalid
 */
export function loadHistory(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return [];
    const data = JSON.parse(raw);
    return isValidHistory(data) ? /** @type {HistoryEntry[]} */ (data) : [];
  } catch {
    return [];
  }
}

/** @param {StorageLike} storage */
export function clearHistory(storage) {
  storage.removeItem(KEY);
}

/**
 * Structural validation of the stored history array.
 * @param {unknown} data
 * @returns {boolean}
 */
function isValidHistory(data) {
  if (!Array.isArray(data)) return false;
  return data.every((entry) => {
    if (typeof entry !== "object" || entry === null) return false;
    const e = /** @type {Record<string, unknown>} */ (entry);
    if (typeof e.finishedAt !== "string") return false;
    if (!Array.isArray(e.players)) return false;
    return e.players.every((player) => {
      if (typeof player !== "object" || player === null) return false;
      const p = /** @type {Record<string, unknown>} */ (player);
      return typeof p.name === "string" && typeof p.totalScore === "number";
    });
  });
}
