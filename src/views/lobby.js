// Views for the lobby screen.
import { h } from "../dom.js";
import { MIN_PLAYERS } from "../game.js";
import { THEMES } from "../theme.js";

/** @typedef {import("../game.js").Game} Game */
/** @typedef {import("../history.js").HistoryEntry} HistoryEntry */

/**
 * @typedef {Object} LobbyActions
 * @property {(name: string) => void} addPlayer
 * @property {(playerId: number) => void} removePlayer
 * @property {(playerId: number, offset: -1 | 1) => void} movePlayer
 * @property {() => void} startGame
 * @property {() => void} clearHistory
 * @property {(themeId: string) => void} setTheme
 * @property {() => void} toggleMenu
 */

// Menu visibility: the Appearance and Past games panels live behind the
// hamburger button to keep the lobby focused on player setup.
let menuOpen = false;

export function toggleMenuOpen() {
  menuOpen = !menuOpen;
}

// Two-step confirmation state for clearing the history.
let clearHistoryArmed = false;

export function armClearHistory() {
  clearHistoryArmed = true;
}

export function resetClearHistory() {
  clearHistoryArmed = false;
}

export function isClearHistoryArmed() {
  return clearHistoryArmed;
}

/**
 * @param {Game} game
 * @param {HistoryEntry[]} history
 * @param {LobbyActions} actions
 * @param {string} themeId current theme, used to preselect the picker
 * @returns {Array<HTMLElement>}
 */
export function renderLobby(game, history, actions, themeId) {
  const playerList = game.players.length
    ? game.players.map((player, index) =>
        h("li", { class: "player-row" }, [
          h("span", { text: player.name }),
          h("span", { class: "player-actions" }, [
            h("button", {
              class: "btn btn-small",
              type: "button",
              "aria-label": `Move ${player.name} up`,
              text: "↑",
              disabled: index === 0,
              onclick: () => actions.movePlayer(player.id, -1),
            }),
            h("button", {
              class: "btn btn-small",
              type: "button",
              "aria-label": `Move ${player.name} down`,
              text: "↓",
              disabled: index === game.players.length - 1,
              onclick: () => actions.movePlayer(player.id, 1),
            }),
            h("button", {
              class: "btn btn-small btn-remove",
              type: "button",
              "aria-label": `Remove ${player.name}`,
              text: "✕",
              onclick: () => actions.removePlayer(player.id),
            }),
          ]),
        ]),
      )
    : [h("p", { class: "placeholder", text: "Add 3–6 players to get started." })];

  const input = /** @type {HTMLInputElement} */ (
    h("input", {
      class: "text-input",
      type: "text",
      name: "player-name",
      placeholder: "Player name",
      maxlength: "20",
      required: true,
    })
  );

  const roundsHint =
    game.players.length >= MIN_PLAYERS
      ? h("p", { class: "hint", text: `This game will have ${60 / game.players.length} rounds.` })
      : null;

  const panel = h("section", { class: "panel" }, [
    h("h2", { text: "Players" }),
    h("ul", { class: "player-list" }, playerList),
    h(
      "form",
      {
        class: "add-player",
        onsubmit: (/** @type {Event} */ event) => {
          event.preventDefault();
          actions.addPlayer(input.value);
        },
      },
      [input, h("button", { class: "btn", type: "submit", text: "Add" })],
    ),
    h("button", {
      class: "btn btn-primary btn-wide",
      type: "button",
      text: "Start game",
      disabled: game.players.length < MIN_PLAYERS,
      onclick: () => actions.startGame(),
    }),
  ]);
  if (roundsHint) panel.append(roundsHint);

  const menuButton = h("button", {
    class: "btn btn-small",
    type: "button",
    "aria-expanded": menuOpen ? "true" : "false",
    "aria-controls": "lobby-menu",
    text: menuOpen ? "✕ Close" : "☰ Menu",
    onclick: () => actions.toggleMenu(),
  });

  const result = [
    h("div", { class: "lobby-header" }, [h("h1", { text: "Wizard Scorecard" }), menuButton]),
    panel,
  ];
  if (menuOpen) {
    const drawer = h("aside", { class: "menu-drawer", id: "lobby-menu", "aria-label": "Lobby menu" }, [
      h("div", { class: "menu-drawer-header" }, [
        h("h2", { text: "Menu" }),
        h("button", {
          class: "btn btn-small",
          type: "button",
          "aria-label": "Close menu",
          text: "✕",
          onclick: () => actions.toggleMenu(),
        }),
      ]),
      appearancePanel(themeId, actions),
      historyPanel(history, actions),
    ]);
    const backdrop = h("button", {
      class: "menu-backdrop",
      type: "button",
      "aria-label": "Close menu",
      onclick: () => actions.toggleMenu(),
    });
    result.push(backdrop, drawer);
  }
  return result;
}

/** @param {string} themeId @param {LobbyActions} actions @returns {HTMLElement | null} */
function appearancePanel(themeId, actions) {
  const select = h(
    "select",
    {
      class: "text-input",
      id: "theme-select",
      "aria-label": "Color theme",
      onchange: (/** @type {Event} */ event) => {
        actions.setTheme(
          /** @type {HTMLSelectElement} */ (event.target).value,
        );
      },
    },
    THEMES.map((theme) =>
      h("option", {
        value: theme.id,
        text: theme.label,
        selected: theme.id === themeId,
      }),
    ),
  );
  return h("section", { class: "panel" }, [
    h("h2", { text: "Appearance" }),
    h("div", { class: "theme-row" }, [
      h("label", { class: "hint", for: "theme-select", text: "Theme" }),
      select,
    ]),
  ]);
}

/** @param {HistoryEntry[]} history @param {LobbyActions} actions @returns {HTMLElement | null} */
function historyPanel(history, actions) {
  if (history.length === 0) return null;

  const rows = history.map((entry) => {
    const ranked = [...entry.players].sort((a, b) => b.totalScore - a.totalScore);
    const winner = ranked[0];
    const date = new Date(entry.finishedAt);
    const dateLabel = isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const standings = ranked
      .map((player) =>
        player === winner
          ? h("span", { class: "winner", text: `${player.name} ${player.totalScore}` })
          : h("span", { text: `${player.name} ${player.totalScore}` }),
      );
    return h("li", { class: "history-entry" }, [
      h("span", { class: "hint", text: dateLabel }),
      h("span", { class: "history-standings" }, standings),
    ]);
  });

  const panel = h("section", { class: "panel" }, [
    h("h2", { text: "Past games" }),
    h("ul", { class: "history-list" }, rows),
    h("button", {
      class: clearHistoryArmed ? "btn btn-danger btn-small" : "btn btn-small",
      type: "button",
      text: clearHistoryArmed ? "Confirm: erase all past games?" : "Clear history",
      onclick: () => actions.clearHistory(),
    }),
  ]);
  return panel;
}
