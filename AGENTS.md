# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project

A progressive web app (PWA) scorecard for the Wizard Card Game. Vanilla ES modules, no framework, **no build step** — the browser runs the source files directly. The behavioural specification lives in `specs/wizard-scorecard.allium`; the README's Roadmap tracks progress.

## Hard constraints

- **Minimal dependencies.** Dev dependencies are `typescript` + `@types/node` only. Do not add runtime dependencies, frameworks, bundlers, or test libraries without asking.
- **No build step.** Source files are shipped as-is. Keep everything browser-native ES modules with relative imports (`.js` extensions).
- **Relative paths only** (e.g. `css/style.css`, not `/css/style.css`). The app must keep working when hosted under a subpath (GitHub Pages project sites).
- **Plain `.js` with JSDoc types.** Type safety comes from `tsc --checkJs` (`npm run typecheck`), not `.ts` files. Every function gets a `@param`/`@returns` annotation; new modules need a `@typedef` import chain.
- **All game rules live in `src/game.js`.** Views are dumb renderers; `src/main.js` wires DOM events to validated actions. The scoring formula stays isolated in `src/scoring.js`.

## Commands

The project uses [devenv](https://devenv.sh) (Nix). Run project tools through devenv:

```sh
devenv shell -- npm install     # sync deps (also runs on shell entry)
devenv shell -- npm test        # node --test (test/*.test.js)
devenv shell -- npm run typecheck
devenv up                       # dev server on http://localhost:5173
devenv test                     # full CI: install + typecheck + tests
```

The dev server is `tools/serve.js` (zero-dependency, no-cache for development).

## Before committing

- `npm test` and `npm run typecheck` must both pass.
- **Never push without asking.** Commit locally freely, but always confirm with the user before `git push`.
- Add/adjust tests for any logic change (`src/game.js`, `src/storage.js`, `src/history.js`, `src/scoring.js` are all node-testable; DOM views are not).
- Update `sw.js` when adding a source file: add it to `PRECACHE` and bump `CACHE` version.
- Use conventional commits (`feat:`, `fix:`, `docs:`, `chore:`). Commit the README separately from code when the user asks for doc commits.

## Allium spec

`specs/wizard-scorecard.allium` is normative for game behaviour. After editing it, run `allium check specs/wizard-scorecard.allium` (and `allium analyse` for rule/surface changes) — it must report zero errors. Known valid quirks of the language: use `=` for equality (not `==`), `collection where field = value` for projections (not `.where()`), `let` only at rule/surface level (not inside `provides` bodies), and one statement per `ensures:` clause inside surfaces.

## Known gotchas

- `tsconfig.json` sets `noUncheckedIndexedAccess` — array indexing yields `T | undefined`; tests use an `nth(game, i)` helper with an assertion.
- `localStorage` is shared per-origin: a user's live game may be present in any browser session you touch. Treat in-progress games as user data — don't silently abandon them; verify read-only when possible.
- The service worker is network-first with cache fallback; after editing `sw.js` itself, a page needs one reload to pick up the new worker and a second to serve fresh files.
- A new round only renders its picker when `currentRound()` is null or `scored`; the playing view must handle the "no round yet" state (round 1) explicitly.
- Every re-render replaces `#app`, so keyboard focus must be carried across by `src/focus.js`: give any new focusable control a stable `data-focus-key` (`<role>:<id>`, e.g. `bid-inc:3`) and, inside lists, a `data-focus-row` on its row. A control with no key is skipped by Tab restoration. Screen changes set a focus target in `SCREEN_FOCUS` (`src/main.js`), and anything a screen-reader user should hear goes through `announce()`.
- Saved game state is versioned (`version: 1` in storage keys) and structurally validated on load; bump the version and keep validation strict when changing the schema.

## Verification with a real browser

When UI work lands, drive it through the browse tooling: navigate to `http://localhost:5173/`, snapshot for refs, click through the flow, and confirm state transitions. Refs go stale after every re-render (each action re-renders the whole app) — take a fresh snapshot before each click. Prefer stable CSS selectors for fixed positions (e.g. `li.action-row:nth-of-type(n) button.btn-commit`), but remember locked rows (already-bid players) drop their action buttons.

## Project layout

```
index.html            App shell
manifest.webmanifest  PWA manifest
sw.js                 Service worker (network-first, cache fallback)
css/style.css         All styles
src/main.js           Entry: state container, actions, render loop
src/game.js           Game state + validated mutations (node-testable)
src/scoring.js        Classic Wizard scoring formula
src/storage.js        Game persistence (localStorage, versioned + validated)
src/history.js        Completed-games history log (capped, validated)
src/dom.js            h() element builder
src/focus.js          Focus capture/restore across the full re-render
src/views/lobby.js    Lobby + past-games renderers
src/views/game.js     Playing / game-over renderers + draft state
test/                 node:test suites mirroring the modules above
tools/serve.js        Zero-dependency static dev server
specs/                Allium behavioural specification
```
