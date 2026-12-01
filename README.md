# Fivefold

A private 5×5 barbell training log for iPhone, built as an installable web app. Two alternating workouts, tap-to-log
sets, automatic progression and deloads, a rest timer, warmup sets, plate math, progress charts, history, and backups.
Everything runs and stays on the phone.

**Install:** see [docs/INSTALL.md](docs/INSTALL.md). **Product spec:** [docs/SPEC.md](docs/SPEC.md).
**QA report:** [docs/QA.md](docs/QA.md).

## Develop

```sh
npm ci
npm run dev          # local dev server
npm run check        # type check, unit tests, build, browser tests
```

Browser tests use Playwright with an iPhone 13 profile.

## Layout

| Path | What |
| --- | --- |
| `src/model.ts` | Data types, defaults, strict validation of anything loaded or imported |
| `src/engine.ts` | Training rules: progression, deloads, warmups, plates, dates (pure functions) |
| `src/storage.ts` | IndexedDB plus a localStorage mirror, daily backups, recovery |
| `src/store.ts` | App state and every user action; batched saves |
| `src/backup.ts` | Export (JSON backup and CSV history) and import |
| `src/platform.ts` | Wake Lock, sounds, haptics, share sheet |
| `src/ui/` | Screens (Preact) |
| `src/sw-template.js` | Offline service worker (filled in at build time) |
| `tests/`, `e2e/` | Unit tests (Vitest) and browser tests (Playwright) |

## Hosting

`.github/workflows/deploy.yml` runs every check and publishes `dist/` to GitHub Pages on each push to `main`.
