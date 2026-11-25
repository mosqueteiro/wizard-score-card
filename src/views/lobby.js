// Views for the lobby screen.
import { h } from "../dom.js";
import { MIN_PLAYERS } from "../game.js";

/** @typedef {import("../game.js").Game} Game */

/**
 * @typedef {Object} LobbyActions
 * @property {(name: string) => void} addPlayer
 * @property {(playerId: number) => void} removePlayer
 * @property {() => void} startGame
 */

/**
 * @param {Game} game
 * @param {LobbyActions} actions
 * @returns {Array<HTMLElement>}
 */
export function renderLobby(game, actions) {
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

  return [
    h("h1", { text: "Wizard Scorecard" }),
    panel,
  ];
}
