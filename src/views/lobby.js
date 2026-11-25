// Views for the lobby screen.
import { h } from "../dom.js";
import { MIN_PLAYERS } from "../game.js";

/** @typedef {import("../game.js").Game} Game */
/** @typedef {import("../history.js").HistoryEntry} HistoryEntry */

/**
 * @typedef {Object} LobbyActions
 * @property {(name: string) => void} addPlayer
 * @property {(playerId: number) => void} removePlayer
 * @property {() => void} startGame
 * @property {() => void} clearHistory
 */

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
 * @returns {Array<HTMLElement>}
 */
export function renderLobby(game, history, actions) {
  const playerList = game.players.length
    ? game.players.map((player) =>
        h("li", { class: "player-row" }, [
          h("span", { text: player.name }),
          h("button", {
            class: "btn btn-small btn-remove",
            type: "button",
            "aria-label": `Remove ${player.name}`,
            text: "✕",
            onclick: () => actions.removePlayer(player.id),
          }),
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

  const result = [h("h1", { text: "Wizard Scorecard" }), panel];
  const historySection = historyPanel(history, actions);
  if (historySection) result.push(historySection);
  return result;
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
