// App entry point. Renders the screen matching the game state and wires
// DOM events to validated game actions.

import { h } from "./dom.js";
import {
  addPlayer,
  commitTricks,
  createGame,
  getNextPlayerId,
  movePlayerTo,
  placeBid,
  removePlayer,
  setNextPlayerId,
  startGame,
  startRound,
} from "./game.js";
import { renderLobby } from "./views/lobby.js";
import {
  armAbandon,
  getTrickDrafts,
  isAbandonArmed,
  renderGameOver,
  renderPlaying,
  resetAbandon,
  resetBidDrafts,
  resetTrickDrafts,
  setBidDraft,
  setTrickDraft,
} from "./views/game.js";
import { armClearHistory, isClearHistoryArmed, resetClearHistory, toggleMenuOpen } from "./views/lobby.js";
import { abandonGame } from "./game.js";
import { clearSavedGame, loadGame, saveGame } from "./storage.js";
import { addGameToHistory, clearHistory, loadHistory } from "./history.js";
import { applyTheme, DEFAULT_THEME, isValidThemeId, loadTheme, saveTheme } from "./theme.js";

let game = createGame();
/** @type {string | null} */
let error = null;
/** @type {import("./theme.js").ThemeId} */
let theme = DEFAULT_THEME;
const app = /** @type {HTMLElement} */ (document.getElementById("app"));

// Restore a saved scorecard on startup. Drafts (uncommitted bids/tricks)
// are intentionally not persisted; committed state is.
const storage = globalThis.localStorage ?? null;
if (storage) {
  const saved = loadGame(storage);
  if (saved) {
    game = saved.game;
    setNextPlayerId(saved.nextPlayerId);
  }
  theme = loadTheme(storage);
}
applyTheme(theme);
// Games that reached game_over were recorded when they ended.
let history = storage ? loadHistory(storage) : [];
let historyRecorded = game.state === "game_over";

/** Save after every successful mutation. */
function persist() {
  if (storage) saveGame(storage, game, getNextPlayerId());
}

const actions = {
  addPlayer: (/** @type {string} */ name) => run(() => addPlayer(game, name)),
  removePlayer: (/** @type {number} */ id) => run(() => removePlayer(game, id)),
  movePlayerTo: (/** @type {number} */ id, /** @type {number} */ index) => run(() => movePlayerTo(game, id, index)),
  startGame: () => run(() => startGame(game)),
  startRound: (/** @type {import("./game.js").Suit | null} */ suit) =>
    run(() => {
      startRound(game, suit);
      resetBidDrafts();
      resetTrickDrafts();
    }),
  setBidDraft: (/** @type {number} */ id, /** @type {number} */ value) => {
    setBidDraft(id, value);
    render();
  },
  placeBid: (/** @type {number} */ id, /** @type {number} */ amount) => run(() => placeBid(game, id, amount)),
  setTrickDraft: (/** @type {number} */ id, /** @type {number} */ value) => {
    setTrickDraft(id, value);
    render();
  },
  commitTricks: () =>
    run(() => {
      commitTricks(game, getTrickDrafts());
      resetTrickDrafts();
    }),
  abandonGame: () => {
    if (!isAbandonArmed()) {
      armAbandon();
      render();
      // Revert to the safe label if the confirm never comes.
      setTimeout(() => {
        if (isAbandonArmed()) {
          resetAbandon();
          render();
        }
      }, 6000);
      return;
    }
    run(() => discardGame());
  },
  playAgain: () => run(() => discardGame()),
  toggleMenu: () => {
    toggleMenuOpen();
    render();
  },
  setTheme: (/** @type {string} */ themeId) => {
    if (!isValidThemeId(themeId)) return;
    theme = /** @type {import("./theme.js").ThemeId} */ (themeId);
    if (storage) saveTheme(storage, theme);
    applyTheme(theme);
    render();
  },
  clearHistory: () => {
    if (!isClearHistoryArmed()) {
      armClearHistory();
      render();
      setTimeout(() => {
        if (isClearHistoryArmed()) {
          resetClearHistory();
          render();
        }
      }, 6000);
      return;
    }
    run(() => {
      if (storage) clearHistory(storage);
      history = [];
    });
  },
};

// Abandon the current game, keeping its players for the next one.
function discardGame() {
  abandonGame(game);
  resetBidDrafts();
  resetTrickDrafts();
  historyRecorded = false;
}

// Record a completed game's standings in the history log.
/** @returns {import("./history.js").HistoryEntry} */
function snapshotForHistory() {
  return {
    finishedAt: new Date().toISOString(),
    players: game.players.map((player) => ({ name: player.name, totalScore: player.totalScore })),
  };
}

// Run a state-changing action; validation errors surface as a message.
/** @param {() => void} fn */
function run(fn) {
  try {
    fn();
    error = null;
    persist();
    if (game.state === "game_over" && !historyRecorded && storage) {
      addGameToHistory(storage, snapshotForHistory());
      historyRecorded = true;
      history = loadHistory(storage);
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  resetAbandon();
  resetClearHistory();
  render();
}

function render() {
  app.replaceChildren();
  try {
    if (error) app.append(h("p", { class: "error", role: "alert", text: error }));
    if (game.state === "lobby") app.append(...renderLobby(game, history, actions, theme));
    else if (game.state === "playing") app.append(...renderPlaying(game, actions));
    else app.append(...renderGameOver(game, actions));
  } catch (e) {
    // A view bug must never blank the whole page.
    app.replaceChildren();
    app.append(
      h("p", {
        class: "error",
        role: "alert",
        text: e instanceof Error ? e.message : String(e),
      }),
    );
  }
}

// Register the service worker for offline support. Relative path keeps the
// app working when hosted under a subpath (e.g. GitHub Pages project sites).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}

render();
