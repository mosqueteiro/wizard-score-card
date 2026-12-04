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
 * @property {(playerId: number, index: number) => void} movePlayerTo
 * @property {() => void} startGame
 * @property {() => void} clearHistory
 * @property {(themeId: string) => void} setTheme
 * @property {() => void} toggleMenu
 */

// --- Pointer-based drag reordering -----------------------------------------
// Rows drag with a mouse after a small movement, and on touch screens after
// a long press (so normal scrolling still works). While dragging, the row is
// moved live in the DOM; the final DOM position is committed as the new
// seating order on release. Views are dumb: the game mutation is validated
// in game.js and a full re-render happens after the drop.

/** Long-press duration before a touch drag starts. */
const DRAG_LONG_PRESS_MS = 250;
/** Pointer travel (px) that starts a mouse drag, or cancels a long-press. */
const DRAG_THRESHOLD_PX = 8;

/**
 * Drag state while the pointer is down on a row; null between interactions.
 * @typedef {{
 *   li: HTMLElement,
 *   playerId: number,
 *   actions: LobbyActions,
 *   startX: number,
 *   startY: number,
 *   timer: ReturnType<typeof setTimeout> | undefined,
 *   started: boolean,
 *   anchorNext: ChildNode | null,
 * }} DragContext
 */

/** @type {DragContext | null} */
let dragContext = null;

/** Document-level listeners and scroll blocking are installed once. */
let dragListenersInstalled = false;

function installDragListeners() {
  if (dragListenersInstalled) return;
  dragListenersInstalled = true;
  document.addEventListener("pointermove", (/** @type {PointerEvent} */ event) => {
    handleDragMove(event);
  });
  document.addEventListener("pointerup", (/** @type {PointerEvent} */ event) => {
    handleDragEnd(event);
  });
  document.addEventListener("pointercancel", (/** @type {PointerEvent} */ event) => {
    handleDragEnd(event);
  });
  // Keep the page from scrolling while a touch drag is in progress.
  document.addEventListener(
    "touchmove",
    (/** @type {TouchEvent} */ event) => {
      if (dragContext?.started) event.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener("contextmenu", (/** @type {Event} */ event) => {
    // The long-press context menu would interrupt a touch drag; regular
    // right-clicks never reach here (only primary-button presses create
    // a drag context).
    if (dragContext) event.preventDefault();
  });
}

/**
 * Insert the dragged row so that exactly `count` other rows sit above it.
 * @param {HTMLElement} li
 * @param {number} count
 */
function placeRow(li, count) {
  const list = /** @type {HTMLElement} */ (li.parentElement);
  const others = Array.from(list.children).filter((row) => row !== li);
  list.insertBefore(li, others[count] ?? null);
}

/** @param {HTMLElement} li */
function rowIndexOf(li) {
  const list = /** @type {HTMLElement} */ (li.parentElement);
  return Array.from(list.children).indexOf(li);
}

/**
 * Begin an actual drag: lift the row visually and take over the pointer.
 * @param {DragContext} context
 * @param {PointerEvent} event
 */
function startDrag(context, event) {
  const li = context.li;
  context.started = true;
  context.anchorNext = li.nextElementSibling;
  li.classList.add("dragging");
  li.parentElement?.classList.add("dragging-active");
  try {
    li.setPointerCapture(event.pointerId);
  } catch {
    // Capture is an enhancement; document-level listeners keep the drag
    // working without it.
  }
}

/**
 * Move the dragged row to follow the pointer.
 * @param {PointerEvent} event
 * @param {HTMLElement} li
 */
function dragFollow(event, li) {
  const list = /** @type {HTMLElement} */ (li.parentElement);
  const others = /** @type {HTMLElement[]} */ (
    Array.from(list.children).filter((row) => row !== li)
  );
  let above = 0;
  for (const row of others) {
    const rect = row.getBoundingClientRect();
    if (event.clientY >= rect.top + rect.height / 2) above += 1;
  }
  if (rowIndexOf(li) !== above) placeRow(li, above);
}

/**
 * End the drag: commit the final position, or restore the DOM on cancel.
 * @param {DragContext} context
 * @param {PointerEvent} event
 */
function endDrag(context, event) {
  const li = context.li;
  dragContext = null;
  li.classList.remove("dragging");
  li.parentElement?.classList.remove("dragging-active");
  if (!context.started) return;
  if (event.type === "pointerup") {
    const index = rowIndexOf(li);
    if (index !== -1) context.actions.movePlayerTo(context.playerId, index);
  } else {
    // Cancelled (e.g. the browser took over the gesture): restore the DOM
    // to the pre-drag order without touching game state.
    const list = li.parentElement;
    li.remove();
    list?.insertBefore(li, context.anchorNext);
  }
}

/**
 * Pointerdown handler for a player row: arm a drag that starts on mouse
 * movement or a touch long-press.
 * @param {PointerEvent} event
 * @param {HTMLElement} li
 * @param {number} playerId
 * @param {LobbyActions} actions
 */
function armDrag(event, li, playerId, actions) {
  if (!event.isPrimary || event.button !== 0) return;
  // Only the grip handle starts a drag; the rest of the row keeps its
  // normal behaviour.
  if (!(event.target instanceof Element) || !event.target.closest(".drag-handle")) return;
  installDragListeners();
  dragContext = {
    li,
    playerId,
    actions,
    startX: event.clientX,
    startY: event.clientY,
    timer: undefined,
    started: false,
    anchorNext: null,
  };
  if (event.pointerType !== "mouse") {
    dragContext.timer = setTimeout(() => {
      if (dragContext && !dragContext.started) startDrag(dragContext, event);
    }, DRAG_LONG_PRESS_MS);
  }
}

/** @param {PointerEvent} event */
function handleDragMove(event) {
  const context = dragContext;
  if (!context) return;
  const dx = event.clientX - context.startX;
  const dy = event.clientY - context.startY;
  if (!context.started) {
    if (dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) return;
    clearTimeout(context.timer);
    if (event.pointerType !== "mouse") {
      // Moved too soon: let the browser handle the scroll.
      dragContext = null;
      return;
    }
    startDrag(context, event);
  }
  dragFollow(event, context.li);
}

/** @param {PointerEvent} event */
function handleDragEnd(event) {
  const context = dragContext;
  if (!context) return;
  clearTimeout(context.timer);
  if (!context.started) {
    dragContext = null;
    return;
  }
  endDrag(context, event);
}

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
    ? game.players.map((player, index) => {
        const row = h("li", { class: "player-row" }, [
          h("span", { class: "drag-handle", "aria-hidden": "true", text: "☰" }),
          h("span", { class: "player-name", text: player.name }),
          index === 0
            ? h("span", {
                class: "badge badge-dealer",
                title: "Deals the first round — the dealer then rotates each round.",
                text: "Dealer",
              })
            : null,
          h("span", { class: "player-actions" }, [
            h("button", {
              class: "btn btn-small btn-remove",
              type: "button",
              "aria-label": `Remove ${player.name}`,
              text: "✕",
              onclick: () => actions.removePlayer(player.id),
            }),
          ]),
        ]);
        row.addEventListener("pointerdown", (/** @type {PointerEvent} */ event) => {
          armDrag(event, row, player.id, actions);
        });
        return row;
      })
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
