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
      ? h("span", { class: `suit ${round.trumpSuit ? SUIT_CLASSES[round.trumpSuit] : ""}` }, [
          "Trump: ",
          suitLabel(round.trumpSuit),
        ])
      : null,
    h("span", { class: "hint", text: `Dealer: ${dealerOf(game, roundNumber)?.name ?? "—"}` }),
  ]);

  const body = !round || round.phase === "scored"
    ? trumpPicker(game, actions)
    : round.phase === "bidding"
      ? biddingPhase(game, round, actions)
      : trickPhase(game, round, actions);

  // Once a round is scored its results come before the next trump picker,
  // so reading order and Tab order both follow the flow: results, then
  // choose the next trump.
  const panel = h("section", { class: "panel" }, [header]);
  if (round && round.phase === "scored") panel.append(roundSummary(game, round));
  panel.append(body);

  const result = [
    // Each screen exposes its own h1 so the page outline is complete.
    h("h1", { class: "visually-hidden", text: "Wizard Scorecard" }),
    panel,
  ];
  result.push(standings(game));
  result.push(abandonButton(actions));
  return result;
}

/**
 * A suit's name with its symbol kept out of the accessible name, so screen
 * readers say "hearts" rather than the symbol's description.
 * @param {Suit | null} suit
 * @returns {HTMLElement}
 */
function suitLabel(suit) {
  if (suit === null) return h("span", { text: "none" });
  return h("span", {}, [
    h("span", { "aria-hidden": "true", text: SUIT_SYMBOLS[suit] }),
    ` ${suit}`,
  ]);
}

/** @param {GameActions} actions @returns {HTMLElement} */
function abandonButton(actions) {
  return h("button", {
    class: isAbandonArmed() ? "btn btn-danger btn-wide" : "btn btn-wide",
    type: "button",
    "data-focus-key": "abandon",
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
    panel.append(
      h("p", {
        class: "winner",
        tabindex: -1,
        "data-focus-key": "winner",
        text: `${winner.name} wins with ${winner.totalScore} points!`,
      }),
    );
  }
  panel.append(standings(game));
  panel.append(
    h("button", {
      class: "btn btn-primary btn-wide",
      type: "button",
      "data-focus-key": "play-again",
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
  const suitButtons = SUITS.map((suit) =>
    h("button", {
      class: `btn suit-btn ${SUIT_CLASSES[suit]}`,
      type: "button",
      "data-focus-key": `trump:${suit}`,
      "aria-label": suit,
      onclick: () => actions.startRound(suit),
    }, suitLabel(suit)),
  );
  return h("div", { class: "trump-picker" }, [
    h("p", { text: `Choose the trump for round ${nextRoundNumber}:` }),
    h("div", { class: "suit-row", role: "group", "aria-label": "Trump suit" }, [
      ...suitButtons,
      h("button", {
        class: "btn suit-btn",
        type: "button",
        "data-focus-key": "trump:none",
        text: "No trump",
        onclick: () => actions.startRound(null),
      }),
    ]),
  ]);
}

/**
 * A −/+ stepper around a draft value. Each button names the player, so a
 * screen reader hears whose value it changes wherever focus comes from.
 * @param {string} kind "bid" or "trick"; prefix for the focus keys
 * @param {number} playerId
 * @param {string} name player's name, for the labels
 * @param {number} value current draft
 * @param {boolean} canDecrease
 * @param {boolean} canIncrease
 * @param {(value: number) => void} onChange
 * @param {string} [describedBy] optional element id with extra row context (e.g. the player's bid)
 * @returns {HTMLElement}
 */
function stepper(kind, playerId, name, value, canDecrease, canIncrease, onChange, describedBy) {
  const what = kind === "bid" ? "bid" : "tricks";
  return h("span", { class: "stepper" }, [
    h("button", {
      class: "btn btn-small",
      type: "button",
      "data-focus-key": `${kind}-dec:${playerId}`,
      "aria-label": `Decrease ${name}'s ${what}`,
      "aria-describedby": describedBy,
      text: "−",
      disabled: !canDecrease,
      onclick: () => onChange(value - 1),
    }),
    // The live region announces each new value; the digits themselves would
    // only interrupt the button labels.
    h("span", { class: "bid-value", "aria-hidden": "true", text: String(value) }),
    h("button", {
      class: "btn btn-small",
      type: "button",
      "data-focus-key": `${kind}-inc:${playerId}`,
      "aria-label": `Increase ${name}'s ${what}`,
      "aria-describedby": describedBy,
      text: "+",
      disabled: !canIncrease,
      onclick: () => onChange(value + 1),
    }),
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
    return h("li", { class: "action-row has-commit", "data-focus-row": `bid:${player.id}` }, [
      nameCell,
      stepper("bid", player.id, player.name, draft, draft > 0, draft < round.roundNumber, (value) =>
        actions.setBidDraft(player.id, clamp(value)),
      ),
      h("button", {
        class: "btn btn-commit",
        type: "button",
        "data-focus-key": `bid-commit:${player.id}`,
        // Starts with the visible text so voice control users can say "Bid".
        "aria-label": `Bid for ${player.name}`,
        text: "Bid",
        onclick: () => actions.placeBid(player.id, draft),
      }),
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
    const bid = round.bids[player.id] ?? 0;
    const bidId = `trick-bid-${player.id}`;
    const draft = Math.min(trickDrafts.get(player.id) ?? 0, round.roundNumber);
    return h("li", { class: "action-row has-bid", "data-focus-row": `trick:${player.id}` }, [
      h("span", { text: player.name }),
      h("span", { class: "badge trick-bid", id: bidId, text: `bid ${bid}` }),
      stepper(
        "trick",
        player.id,
        player.name,
        draft,
        draft > 0,
        remaining > 0,
        (value) => actions.setTrickDraft(player.id, value),
        bidId,
      ),
    ]);
  });

  return h("div", {}, [
    h("p", { class: "hint", id: "tricks-hint", text: `${total} of ${round.roundNumber} tricks assigned — who won them?` }),
    h("ul", { class: "action-list", "aria-label": "Tricks won per player" }, rows),
    h("button", {
      class: "btn btn-primary btn-wide",
      type: "button",
      "data-focus-key": "trick-commit",
      "aria-describedby": "tricks-hint",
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

  return h("section", { class: "round-summary" }, [
    // Focus lands here when a round is scored so its results are read first.
    h("h3", { tabindex: -1, "data-focus-key": "round-results", text: `Round ${round.roundNumber} results` }),
    h("table", {}, [
      h("thead", {}, [
        h("tr", {}, [
          h("th", { scope: "col", text: "Player" }),
          h("th", { scope: "col", class: "num", text: "Bid" }),
          h("th", { scope: "col", class: "num", text: "Tricks" }),
          h("th", { scope: "col", class: "num", text: "Pts" }),
          h("th", { scope: "col", class: "num", text: "Total" }),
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
      h("caption", { class: "visually-hidden", text: "Total score per player, highest first" }),
      h("tbody", {}, ranked.map((player) =>
        h("tr", {}, [
          h("td", { text: player.name }),
          h("td", { class: "num", text: String(player.totalScore) }),
        ]),
      )),
    ]),
  ]);
}
