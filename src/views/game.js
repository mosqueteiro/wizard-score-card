// Views for the playing and game-over screens.
import { h } from "../dom.js";
import { SUITS, currentRound, dealerOf, tricksTaken, turnOrder } from "../game.js";
import { roundScore } from "../scoring.js";

/** @typedef {import("../game.js").Game} Game */
/** @typedef {import("../game.js").Round} Round */
/** @typedef {import("../game.js").Suit} Suit */
/** @typedef {import("../game.js").RoundPhase} RoundPhase */

/**
 * @typedef {Object} GameActions
 * @property {(trumpSuit: Suit | null) => void} startRound
 * @property {(playerId: number, value: number) => void} setBidDraft
 * @property {(playerId: number, amount: number) => void} placeBid
 * @property {(playerId: number, value: number) => void} setTrickDraft
 * @property {() => void} commitTricks
 * @property {() => void} abandonGame
 * @property {() => void} playAgain
 */

/** @type {Record<string, string>} */
const SUIT_SYMBOLS = { hearts: "♥", diamonds: "♦", clubs: "♣", spades: "♠" };
/** @type {Record<string, string>} */
const SUIT_CLASSES = { hearts: "red", diamonds: "red", clubs: "black", spades: "black" };
/** @type {Record<string, string>} */
const PHASE_LABELS = { bidding: "bidding", trick_play: "tricks", scored: "scored" };

// Draft values (pre-commit) so steppers survive re-renders.
/** @type {Map<number, number>} */
let bidDrafts = new Map();
/** @type {Map<number, number>} */
let trickDrafts = new Map();
// Two-step confirmation state for abandoning a game.
let abandonArmed = false;

export function resetBidDrafts() {
  bidDrafts = new Map();
}

export function resetTrickDrafts() {
  trickDrafts = new Map();
}

export function armAbandon() {
  abandonArmed = true;
}

export function resetAbandon() {
  abandonArmed = false;
}

export function isAbandonArmed() {
  return abandonArmed;
}

/**
 * @param {number} playerId
 * @param {number} value
 */
export function setBidDraft(playerId, value) {
  bidDrafts.set(playerId, value);
}

/**
 * @param {number} playerId
 * @param {number} value
 */
export function setTrickDraft(playerId, value) {
  trickDrafts.set(playerId, value);
}

/** @returns {Map<number, number>} */
export function getTrickDrafts() {
  return trickDrafts;
}

/**
 * @param {Game} game
 * @param {GameActions} actions
 * @returns {Array<HTMLElement>}
 */
export function renderPlaying(game, actions) {
  const round = currentRound(game);
  const roundNumber = round ? round.roundNumber : game.rounds.length + 1;

  const header = h("div", { class: "game-header" }, [
    h("h2", { text: `Round ${roundNumber} of ${game.totalRounds}` }),
    round ? h("span", { class: "badge", text: PHASE_LABELS[round.phase] }) : null,
    round
      ? h("span", {
          class: `suit ${round.trumpSuit ? SUIT_CLASSES[round.trumpSuit] : ""}`,
          text: `Trump: ${round.trumpSuit ? SUIT_SYMBOLS[round.trumpSuit] : "none"}`,
        })
      : null,
    h("span", { class: "hint", text: `Dealer: ${dealerOf(game, roundNumber)?.name ?? "—"}` }),
  ]);

  const body = !round || round.phase === "scored"
    ? trumpPicker(game, actions)
    : round.phase === "bidding"
      ? biddingPhase(game, round, actions)
      : trickPhase(game, round, actions);

  const result = [h("section", { class: "panel" }, [header, body])];
  if (round && round.phase === "scored") result.push(roundSummary(game, round));
  result.push(standings(game));
  result.push(abandonButton(actions));
  return result;
}

/** @param {GameActions} actions @returns {HTMLElement} */
function abandonButton(actions) {
  return h("button", {
    class: isAbandonArmed() ? "btn btn-danger btn-wide" : "btn btn-wide",
    type: "button",
    text: isAbandonArmed()
      ? "Confirm: discard this game and return to the lobby?"
      : "Abandon game",
    onclick: () => actions.abandonGame(),
  });
}

/**
 * @param {Game} game
 * @param {GameActions} actions
 * @returns {Array<HTMLElement>}
 */
export function renderGameOver(game, actions) {
  const ranked = [...game.players].sort((a, b) => b.totalScore - a.totalScore);
  const winner = ranked[0];
  const panel = h("section", { class: "panel" });
  if (winner) {
    panel.append(h("p", { class: "winner", text: `${winner.name} wins with ${winner.totalScore} points!` }));
  }
  panel.append(standings(game));
  panel.append(
    h("button", {
      class: "btn btn-primary btn-wide",
      type: "button",
      text: "Play again (same players)",
      onclick: () => actions.playAgain(),
    }),
  );
  return [h("h1", { text: "Game over" }), panel];
}

/** @param {RoundPhase} phase @returns {HTMLElement} */
function phaseBadge(phase) {
  return h("span", { class: "badge", text: PHASE_LABELS[phase] });
}

/** @param {Game} game @param {GameActions} actions @returns {HTMLElement} */
function trumpPicker(game, actions) {
  const nextRoundNumber = game.rounds.length + 1;
  return h("div", { class: "trump-picker" }, [
    h("p", { text: `Choose the trump for round ${nextRoundNumber}:` }),
    h("div", { class: "suit-row" }, [
      ...SUITS.map((suit) =>
        h("button", {
          class: `btn suit-btn ${SUIT_CLASSES[suit]}`,
          type: "button",
          text: `${SUIT_SYMBOLS[suit]} ${suit}`,
          onclick: () => actions.startRound(suit),
        })),
      h("button", { class: "btn suit-btn", type: "button", text: "No trump", onclick: () => actions.startRound(null) }),
    ]),
  ]);
}

/** @param {Game} game @param {Round} round @param {GameActions} actions @returns {HTMLElement} */
function biddingPhase(game, round, actions) {
  const order = turnOrder(game, round.roundNumber);
  const dealer = dealerOf(game, round.roundNumber);
  const clamp = (/** @type {number} */ value) => Math.max(0, Math.min(round.roundNumber, value));
  const committed = Object.keys(round.bids).length;
  const claimed = order.reduce((sum, player) => sum + (round.bids[player.id] ?? 0), 0);

  const rows = order.map((player) => {
    const bid = round.bids[player.id];
    const nameCell = h("span", { class: "name-cell" }, [
      h("span", { text: player.name }),
      player.id === dealer?.id ? h("span", { class: "badge", text: "dealer" }) : null,
    ]);
    if (bid !== undefined) {
      return h("li", { class: "action-row locked" }, [
        nameCell,
        h("span", { class: "bid-value", text: `bid ${bid}` }),
      ]);
    }
    const draft = bidDrafts.get(player.id) ?? 0;
    return h("li", { class: "action-row" }, [
      nameCell,
      h("span", { class: "stepper" }, [
        h("button", { class: "btn btn-small", type: "button", text: "−", disabled: draft === 0, onclick: () => actions.setBidDraft(player.id, clamp(draft - 1)) }),
        h("span", { class: "bid-value", text: String(draft) }),
        h("button", { class: "btn btn-small", type: "button", text: "+", disabled: draft === round.roundNumber, onclick: () => actions.setBidDraft(player.id, clamp(draft + 1)) }),
      ]),
      h("button", { class: "btn btn-commit", type: "button", text: "Bid", onclick: () => actions.placeBid(player.id, draft) }),
    ]);
  });

  const hints = [
    h("p", { class: "hint", text: `${committed} of ${game.players.length} bids placed (max bid this round: ${round.roundNumber}).` }),
  ];
  if (committed > 0) {
    hints.push(
      h("p", {
        class: claimed > round.roundNumber ? "hint bad" : "hint",
        text:
          claimed > round.roundNumber
            ? `Bids claim ${claimed} of ${round.roundNumber} tricks — someone must fail.`
            : `Bids claim ${claimed} of ${round.roundNumber} tricks.`,
      }),
    );
  }

  return h("div", {}, [...hints, h("ul", { class: "action-list" }, rows)]);
}

/** @param {Game} game @param {Round} round @param {GameActions} actions @returns {HTMLElement} */
function trickPhase(game, round, actions) {
  const order = turnOrder(game, round.roundNumber);
  const total = game.players.reduce((sum, player) => sum + (trickDrafts.get(player.id) ?? 0), 0);
  const remaining = round.roundNumber - total;

  const rows = order.map((player) => {
    const draft = Math.min(trickDrafts.get(player.id) ?? 0, round.roundNumber);
    return h("li", { class: "action-row" }, [
      h("span", { text: player.name }),
      h("span", { class: "stepper" }, [
        h("button", { class: "btn btn-small", type: "button", text: "−", disabled: draft === 0, onclick: () => actions.setTrickDraft(player.id, draft - 1) }),
        h("span", { class: "bid-value", text: String(draft) }),
        h("button", { class: "btn btn-small", type: "button", text: "+", disabled: remaining === 0, onclick: () => actions.setTrickDraft(player.id, draft + 1) }),
      ]),
    ]);
  });

  return h("div", {}, [
    h("p", { class: "hint", text: `${total} of ${round.roundNumber} tricks assigned — who won them?` }),
    h("ul", { class: "action-list" }, rows),
    h("button", {
      class: "btn btn-primary btn-wide",
      type: "button",
      text: "Score round",
      disabled: total !== round.roundNumber,
      onclick: () => actions.commitTricks(),
    }),
  ]);
}

/** @param {Game} game @param {Round} round @returns {HTMLElement} */
function roundSummary(game, round) {
  const rows = game.players.map((player) => {
    const bid = round.bids[player.id] ?? 0;
    const taken = tricksTaken(round, player.id);
    const delta = roundScore(bid, taken);
    return h("tr", {}, [
      h("td", { text: player.name }),
      h("td", { class: "num", text: String(bid) }),
      h("td", { class: "num", text: String(taken) }),
      h("td", { class: `num ${delta >= 0 ? "good" : "bad"}`, text: `${delta >= 0 ? "+" : ""}${delta}` }),
      h("td", { class: "num", text: String(player.totalScore) }),
    ]);
  });

  return h("section", { class: "panel" }, [
    h("h3", { text: `Round ${round.roundNumber} results` }),
    h("table", {}, [
      h("thead", {}, [
        h("tr", {}, [
          h("th", { text: "Player" }),
          h("th", { class: "num", text: "Bid" }),
          h("th", { class: "num", text: "Tricks" }),
          h("th", { class: "num", text: "Pts" }),
          h("th", { class: "num", text: "Total" }),
        ]),
      ]),
      h("tbody", {}, rows),
    ]),
  ]);
}

/** @param {Game} game @returns {HTMLElement} */
export function standings(game) {
  const ranked = [...game.players].sort((a, b) => b.totalScore - a.totalScore);
  return h("section", { class: "panel" }, [
    h("h3", { text: "Standings" }),
    h("table", {}, [
      h("tbody", {}, ranked.map((player) =>
        h("tr", {}, [
          h("td", { text: player.name }),
          h("td", { class: "num", text: String(player.totalScore) }),
        ]),
      )),
    ]),
  ]);
}
