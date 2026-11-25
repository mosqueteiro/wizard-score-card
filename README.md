# Wizard Scorecard

A progressive web app scorecard for the [Wizard Card Game](https://en.wikipedia.org/wiki/Wizard_(card_game)).

## Stack

Deliberately minimal — the browser runs the source files directly; there is no build step.

- **Vanilla ES modules** — no framework
- **TypeScript checking via JSDoc** — plain `.js` files annotated with JSDoc types, checked with `tsc --noEmit` (`typescript` is the only dev dependency)
- **`node:test`** — built-in test runner
- **PWA** — hand-written `manifest.webmanifest` and service worker

## Project layout

```
index.html          App shell
manifest.webmanifest PWA manifest
sw.js               Service worker (offline app-shell cache)
css/                Styles
src/                App source (ES modules)
test/               Tests (node:test)
tools/serve.js      Zero-dependency static dev server
specs/              Allium behavioural specification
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
