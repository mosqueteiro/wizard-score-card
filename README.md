# Wizard Scorecard

A progressive web app scorecard for the [Wizard Card Game](https://en.wikipedia.org/wiki/Wizard_(card_game)).

**Play it here:** https://mosqueteiro.github.io/wizard-score-card/

## Status

**Playable end to end.** The full game lifecycle works: lobby → rounds (bidding → tricks → scoring) → game over, matching `specs/wizard-scorecard.allium`. In-progress games survive a refresh via `localStorage`, can be abandoned (keeping players), and completed games are recorded in a local history log. 32 tests pass; `tsc` typecheck is clean.

## Stack

Deliberately minimal — the browser runs the source files directly; there is no build step.

- **Vanilla ES modules** — no framework
- **TypeScript checking via JSDoc** — plain `.js` files annotated with JSDoc types, checked with `tsc --noEmit` (`typescript` is the only dev dependency)
- **`node:test`** — built-in test runner
- **PWA** — hand-written `manifest.webmanifest` and service worker

## Project layout

```
index.html            App shell
manifest.webmanifest  PWA manifest
sw.js                 Service worker (offline support)
.nojekyll             Bypass Jekyll on GitHub Pages
css/                  Styles
src/                  App source (ES modules)
src/views/            Screen renderers
test/                 Tests (node:test)
tools/serve.js        Zero-dependency static dev server
specs/                Allium behavioural specification
```

## Development

The project uses [devenv](https://devenv.sh) (Nix) for a reproducible environment. From an activated shell:

```sh
devenv up      # static server on http://localhost:5173
npm test       # run tests
npm run typecheck
```

Without devenv, any Node 20+ works:

```sh
npm install
npm run dev
```

Install the app from your browser's "Add to home screen" / install prompt.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: tests and typecheck
must pass, then the repo root (minus dev files) is published to GitHub Pages
via the official Pages actions — no build step.

Live site: https://mosqueteiro.github.io/wizard-score-card/

## Roadmap

Behaviour is specified in `specs/wizard-scorecard.allium`; the app implements it surface by surface.

| #  | Feature                                                              | Status     |
|----|----------------------------------------------------------------------|------------|
| 1  | Project scaffolding: devenv, zero-dep dev server, typecheck, tests   | ✅ done    |
| 2  | PWA shell: manifest, service worker, icons, offline support          | ✅ done    |
| 3  | GitHub Pages compatibility: relative paths, subpath-safe install     | ✅ done    |
| 4  | Lobby: add/remove 3–6 players, rounds preview, start game            | ✅ done    |
| 5  | Round lifecycle: trump picker → bidding, clamped to the round number | ✅ done    |
| 6  | Trick recording: per-player counters, capped at the round's tricks   | ✅ done    |
| 7  | Classic Wizard scoring, round results, standings, game over          | ✅ done    |
| 8  | Persistence: save game state to `localStorage` (refresh-safe)        | ✅ done    |
| 9  | Turn/dealer order tracking and bidding hints                         | ✅ done    |
| 10 | New-game flow: abandon in-progress game (two-step confirm), replay  | ✅ done    |
| 11 | Accessibility pass (keyboard support, focus management, labels)      | ✅ done    |
| 12 | Deploy pipeline to GitHub Pages                                      | ✅ done    |
| 13 | Game history: completed games recorded with final standings          | ✅ done    |
| 14 | Reorder players in the lobby (pointer drag, touch long-press)        | ✅ done    |
| 15 | Export/import game history (share or back up standings)              | ⬜ planned |
| 16 | Theming and color updates                                            | ✅ done    |

Out of scope (per the spec): individual card tracking, dealing mechanics, AI players, tournament management, undo/history.
