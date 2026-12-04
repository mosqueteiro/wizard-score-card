// Focus management for the app's full re-render loop.
//
// Every render replaces the whole #app subtree, which would drop keyboard
// focus to <body> after each key press. Views tag focusable controls with a
// stable `data-focus-key` ("<role>:<playerId>", e.g. "bid-inc:3") and their
// rows with `data-focus-row` ("bid:3"). A caller captures where focus was
// before re-rendering and restores it afterwards: the same control when it
// still exists, otherwise the nearest sensible one.

/**
 * Where focus was before a re-render.
 * @typedef {Object} FocusSnapshot
 * @property {string} key `data-focus-key` of the focused element ("" if none)
 * @property {string | null} row key of the focused element's row, if any
 * @property {number} index position of the focused element among the tab stops
 * @property {string[]} prevKeys keys of the tab stops before it, nearest first
 */

const FOCUSABLE = "button, input, select, textarea, a[href], [tabindex]";

/**
 * Elements a keyboard user can reach with Tab, in DOM order.
 * @param {Element} root
 * @returns {HTMLElement[]}
 */
function tabbables(root) {
  return /** @type {HTMLElement[]} */ (Array.from(root.querySelectorAll(FOCUSABLE))).filter(
    (el) =>
      !/** @type {HTMLButtonElement} */ (el).disabled &&
      el.tabIndex >= 0 &&
      el.closest("[inert]") === null,
  );
}

/**
 * @param {HTMLElement} el
 * @param {boolean} [preventScroll] keep the viewport still for in-place restores
 */
function focusElement(el, preventScroll = false) {
  el.focus({ preventScroll });
}

/**
 * Record the focused control inside `root`, if any. Focus outside `root`
 * (e.g. on <body>) yields null so a background re-render never steals it.
 * @param {Element} root
 * @returns {FocusSnapshot | null}
 */
export function captureFocus(root) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !root.contains(active)) return null;
  const key = active.dataset.focusKey ?? "";
  const rowEl = active.closest("[data-focus-row]");
  const list = tabbables(root);
  const index = list.indexOf(active);
  return {
    key,
    row: rowEl instanceof HTMLElement ? (rowEl.dataset.focusRow ?? null) : null,
    index,
    prevKeys:
      index === -1
        ? []
        : list
            .slice(0, index)
            .map((el) => el.dataset.focusKey ?? "")
            .filter((prevKey) => prevKey !== "")
            .reverse(),
  };
}

/**
 * Put focus back after a re-render: the same control when it survives,
 * otherwise the nearest replacement — same row, then the next control with
 * the same role, then the same group, then the same position in the tab order.
 * @param {Element} root
 * @param {FocusSnapshot | null} snapshot
 */
export function restoreFocus(root, snapshot) {
  if (!snapshot) return;
  const list = tabbables(root);
  if (list.length === 0) return;
  const keyOf = (/** @type {HTMLElement} */ el) => el.dataset.focusKey ?? "";
  const exact = snapshot.key ? list.find((el) => keyOf(el) === snapshot.key) : undefined;
  if (exact) {
    focusElement(exact, true);
    return;
  }
  if (snapshot.key !== "") {
    // "bid-inc:3" -> role "bid-inc" (same control on another player's row),
    // group "bid" (any control of the same kind).
    const cut = snapshot.key.lastIndexOf(":");
    const role = cut === -1 ? "" : snapshot.key.slice(0, cut);
    const group = role.split("-")[0] ?? "";
    // The nearest earlier control that survived marks where the old one was.
    const anchorKey = snapshot.prevKeys.find((prevKey) => list.some((el) => keyOf(el) === prevKey));
    const anchorIndex = anchorKey === undefined ? -1 : list.findIndex((el) => keyOf(el) === anchorKey);
    if (snapshot.row) {
      const row = root.querySelector(`[data-focus-row="${snapshot.row}"]`);
      const inRow = row ? list.filter((el) => row.contains(el)) : [];
      if (inRow[0]) {
        focusElement(inRow[0]);
        return;
      }
    }
    for (const prefix of [role, group]) {
      if (prefix === "") continue;
      const matches = list.filter((el) => keyOf(el).startsWith(prefix));
      const target = matches.find((el) => list.indexOf(el) > anchorIndex) ?? matches[0];
      if (target) {
        focusElement(target);
        return;
      }
    }
  }
  const last = list[Math.min(snapshot.index, list.length - 1)];
  if (last) focusElement(last);
}

/**
 * Move focus to the first control whose key starts with `prefix`; used when
 * a screen change makes the previous focus target meaningless.
 * @param {Element} root
 * @param {string} prefix
 * @returns {boolean} whether a target was found
 */
export function focusByKey(root, prefix) {
  const candidates = /** @type {HTMLElement[]} */ (
    Array.from(root.querySelectorAll("[data-focus-key]"))
  ).filter(
    (el) =>
      el instanceof HTMLElement &&
      (el.dataset.focusKey ?? "").startsWith(prefix) &&
      !/** @type {HTMLButtonElement} */ (el).disabled &&
      el.closest("[inert]") === null,
  );
  const target = candidates.find((el) => el.tabIndex >= 0) ?? candidates[0];
  if (!target) return false;
  focusElement(target);
  return true;
}
