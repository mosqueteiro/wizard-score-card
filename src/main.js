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
import {
  armClearHistory,
  closeMenuOpen,
  isClearHistoryArmed,
  isMenuOpen,
  resetClearHistory,
  resetPlayerNameDraft,
  toggleMenuOpen,
} from "./views/lobby.js";
import { abandonGame, currentRound, dealerOf } from "./game.js";
import { clearSavedGame, loadGame, saveGame } from "./storage.js";
import { addGameToHistory, clearHistory, loadHistory } from "./history.js";
import { applyTheme, DEFAULT_THEME, isValidThemeId, loadTheme, saveTheme } from "./theme.js";
import { captureFocus, focusByKey, restoreFocus } from "./focus.js";

let game = createGame();
/** @type {string | null} */
let error = null;
/** @type {import("./theme.js").ThemeId} */
let theme = DEFAULT_THEME;
const app = /** @type {HTMLElement} */ (document.getElementById("app"));
// Announcements go to a live region that lives outside #app, so it survives
// the full re-render that follows every action.
const liveRegion = /** @type {HTMLElement} */ (document.getElementById("live-status"));
/** Focus target for the next render: a `data-focus-key` prefix. */
/** @type {string | null} */
let focusRequest = null;
/** Message for the live region after the next render. */
let announcement = "";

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

// Queue a message for the live region; render() delivers it.
/** @param {string} text */
function announce(text) {
  announcement = text;
}

/** @param {number} id @returns {string} */
function playerName(id) {
  return game.players.find((player) => player.id === id)?.name ?? "Player";
}

/**
 * Which screen is showing; a change means focus must move to a target that
 * exists on the new screen (the old one is gone).
 * @returns {string}
 */
function screenKey() {
  if (game.state !== "playing") return game.state;
  const round = currentRound(game);
  return `playing:${round ? round.phase : "picker"}`;
}

/** Where focus goes when a screen appears. @type {Record<string, string>} */
const SCREEN_FOCUS = {
  lobby: "start-game",
  game_over: "winner",
  "playing:picker": "trump:",
  "playing:bidding": "bid-",
  "playing:trick_play": "trick-",
  "playing:scored": "round-results",
};

/**
 * One-line orientation for a screen change, read by the live region.
 * @param {string} key
 * @returns {string}
 */
function screenAnnouncement(key) {
  const round = currentRound(game);
  const number = round ? round.roundNumber : game.rounds.length + 1;
  switch (key) {
    case "lobby":
      return "Back in the lobby.";
    case "playing:picker":
      return `Round ${number}. Dealer: ${dealerOf(game, number)?.name ?? "—"}. Choose the trump.`;
    case "playing:bidding":
      return `Round ${number}, bidding. Trump: ${round?.trumpSuit ?? "none"}. Bids range from 0 to ${number}.`;
    case "playing:trick_play":
      return `Round ${number}, tricks. Record who won each trick.`;
    case "playing:scored":
      return `Round ${number} scored.`;
    default:
      // Game over: focus lands on the winner line, which says it all.
      return "";
  }
}

const actions = {
  addPlayer: (/** @type {string} */ name) =>
    run(() => {
      addPlayer(game, name);
      resetPlayerNameDraft();
      announce(`Added ${name.trim()}. ${game.players.length} ${game.players.length === 1 ? "player" : "players"}.`);
    }),
  removePlayer: (/** @type {number} */ id) =>
    run(() => {
      const name = playerName(id);
      removePlayer(game, id);
      announce(`Removed ${name}.`);
    }),
  movePlayerTo: (/** @type {number} */ id, /** @type {number} */ index) =>
    run(() => {
      movePlayerTo(game, id, index);
      announce(`${playerName(id)} is now player ${index + 1} of ${game.players.length}.`);
    }),
  startGame: () => run(() => startGame(game)),
  startRound: (/** @type {import("./game.js").Suit | null} */ suit) =>
    run(() => {
      startRound(game, suit);
      resetBidDrafts();
      resetTrickDrafts();
    }),
  setBidDraft: (/** @type {number} */ id, /** @type {number} */ value) => {
    setBidDraft(id, value);
    // Drafts are validated client-side, so any earlier error is stale.
    error = null;
    announce(`${playerName(id)}'s bid: ${value}.`);
    render();
  },
  placeBid: (/** @type {number} */ id, /** @type {number} */ amount) =>
    run(() => {
      const name = playerName(id);
      placeBid(game, id, amount);
      announce(`${name} bid ${amount}.`);
    }),
  setTrickDraft: (/** @type {number} */ id, /** @type {number} */ value) => {
    setTrickDraft(id, value);
    error = null;
    announce(`${playerName(id)}'s tricks: ${value}.`);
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
  backToLobby: () => run(() => discardGame()),
  toggleMenu: () => {
    toggleMenuOpen();
    // The dialog takes focus on open and hands it back to the toggle on close.
    focusRequest = isMenuOpen() ? "menu-close" : "menu-toggle";
    render();
  },
  closeMenu: () => {
    if (!isMenuOpen()) return;
    closeMenuOpen();
    focusRequest = "menu-toggle";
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
      announce("Past games erased.");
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
  const before = screenKey();
  let succeeded = false;
  try {
    fn();
    error = null;
    succeeded = true;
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
  // A new screen invalidates the old focus target: move focus to its first
  // control and tell screen readers where they are.
  const after = screenKey();
  if (succeeded && before !== after) {
    focusRequest = SCREEN_FOCUS[after] ?? null;
    const message = screenAnnouncement(after);
    if (message) announce(message);
  }
  render();
}

function render() {
  const focus = focusRequest ? null : captureFocus(app);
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
    return;
  }
  // Re-rendering rebuilt every control, so put keyboard focus back.
  if (focusRequest) {
    if (!focusByKey(app, focusRequest)) restoreFocus(app, focus);
    focusRequest = null;
  } else {
    restoreFocus(app, focus);
  }
  if (announcement) {
    const message = announcement;
    announcement = "";
    // Clearing first makes repeated messages announce again.
    liveRegion.textContent = "";
    setTimeout(() => {
      liveRegion.textContent = message;
    }, 50);
  }
}

// Register the service worker for offline support. Relative path keeps the
// app working when hosted under a subpath (e.g. GitHub Pages project sites).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}

render();
