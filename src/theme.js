// Theme selection persistence. Stores the user's chosen theme id (versioned,
// structurally validated) so it survives refreshes and offline use. Storage is
// injected, keeping this module testable outside the browser.

const KEY = "wizard-scorecard-theme-v1";

/** @typedef {"card-table" | "wizard" | "arcane" | "ember"} ThemeId */

/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} StorageLike */

/** Themes the CSS knows about, in picker order. */
export const THEMES = [
  { id: /** @type {ThemeId} */ ("card-table"), label: "Card table (felt & parchment)" },
  { id: /** @type {ThemeId} */ ("wizard"), label: "Wizard (navy, red & gold)" },
  { id: /** @type {ThemeId} */ ("arcane"), label: "Arcane (purple & gold)" },
  { id: /** @type {ThemeId} */ ("ember"), label: "Ember (dark & warm)" },
];

export const DEFAULT_THEME = /** @type {ThemeId} */ ("card-table");

/**
 * @param {unknown} id
 * @returns {boolean}
 */
export function isValidThemeId(id) {
  return THEMES.some((theme) => theme.id === id);
}

/**
 * @param {StorageLike} storage
 * @param {ThemeId} id
 */
export function saveTheme(storage, id) {
  if (!isValidThemeId(id)) return;
  storage.setItem(KEY, JSON.stringify({ version: 1, id }));
}

/**
 * @param {StorageLike} storage
 * @returns {ThemeId} the stored theme, or the default when absent or invalid
 */
export function loadTheme(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return DEFAULT_THEME;
    const data = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return DEFAULT_THEME;
    const saved = /** @type {{ version?: unknown, id?: unknown }} */ (data);
    if (saved.version !== 1) return DEFAULT_THEME;
    return isValidThemeId(saved.id) ? /** @type {ThemeId} */ (saved.id) : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

// Browser chrome (meta theme-color) values per theme; kept in sync with the
// palettes in css/style.css.
const CHROME_COLORS = {
  "card-table": "#ece1c8",
  wizard: "#f6f7f8",
  arcane: "#1b1238",
  ember: "#171310",
};

/**
 * Apply a theme to the document root and keep the browser UI color in sync.
 * @param {ThemeId} id
 */
export function applyTheme(id) {
  const themeId = isValidThemeId(id) ? id : DEFAULT_THEME;
  document.documentElement.dataset.theme = themeId;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", CHROME_COLORS[themeId]);
}
