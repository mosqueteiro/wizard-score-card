import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_THEME,
  THEMES,
  isValidThemeId,
  loadTheme,
  saveTheme,
} from "../src/theme.js";

const KEY = "wizard-scorecard-theme-v1";

/** @returns {import("../src/theme.js").StorageLike} */
function mockStorage() {
  const map = new Map();
  return {
    getItem: (/** @type {string} */ key) => (map.has(key) ? /** @type {string} */ (map.get(key)) : null),
    setItem: (/** @type {string} */ key, /** @type {string} */ value) => {
      map.set(key, String(value));
    },
    removeItem: (/** @type {string} */ key) => {
      map.delete(key);
    },
  };
}

test("loadTheme returns the default when nothing is stored", () => {
  assert.equal(loadTheme(mockStorage()), DEFAULT_THEME);
  assert.equal(DEFAULT_THEME, "card-table");
});

test("themes round-trip through storage", () => {
  for (const theme of THEMES) {
    const storage = mockStorage();
    saveTheme(storage, theme.id);
    assert.equal(loadTheme(storage), theme.id);
  }
});

test("isValidThemeId accepts every listed theme and rejects unknowns", () => {
  for (const theme of THEMES) {
    assert.ok(isValidThemeId(theme.id));
  }
  for (const bad of [undefined, null, "", "dark", "ARCANE", 42]) {
    assert.equal(isValidThemeId(bad), false);
  }
});

test("invalid stored values fall back to the default", () => {
  const storage = mockStorage();
  for (const bad of [
    "{not json",
    "42",
    '"ember"',
    "{}",
    { version: 1, id: "magma" },
    { version: 1, id: "neutral" }, // removed theme id must not resolve
    { version: 2, id: "ember" },
    { version: 1, id: 42 },
  ]) {
    storage.setItem(KEY, typeof bad === "string" ? bad : JSON.stringify(bad));
    assert.equal(loadTheme(storage), DEFAULT_THEME);
  }
});

test("saveTheme rejects invalid ids without touching storage", () => {
  const storage = mockStorage();
  saveTheme(storage, /** @type {any} */ ("magma"));
  assert.equal(storage.getItem(KEY), null);
});
