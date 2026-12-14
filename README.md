# Fivefold

A private 5×5 barbell training log for iPhone, built as an installable web app. Two alternating workouts, tap-to-log
sets, automatic progression and deloads, a rest timer, warmup sets, plate math, progress charts, history, and backups.
Everything runs and stays on the phone.

**Install:** see [docs/INSTALL.md](docs/INSTALL.md). **Product spec:** [docs/SPEC.md](docs/SPEC.md).
**QA report:** [docs/QA.md](docs/QA.md).

## Develop

Needs Node 22 (see `.nvmrc`).

```sh
npm ci
npm run dev          # local dev server
npm run check        # everything CI runs: types, lint, unit tests, build, browser tests
```

| Script              | What it does                                                |
| ------------------- | ----------------------------------------------------------- |
| `npm run typecheck` | Type checks app, service worker, build config and tests     |
| `npm run lint`      | Biome lint and format check (`npm run format` fixes format) |
| `npm test`          | Unit tests (Vitest); `npm run test:watch` while working     |
| `npm run build`     | Production build into `dist/`                               |
| `npm run test:e2e`  | Browser tests (Playwright, iPhone 13 profile) on the build  |

## Layout

Code is layered: each layer only imports from the layers above it in this table.

| Path            | What                                                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/lib/`      | Small generic helpers: numbers, dates, formatting, chart ticks                                                       |
| `src/domain/`   | Training rules as pure functions: types, limits, validation, progression, plates, warmups, schedule, workout session |
| `src/content/`  | Words shown to the person: coaching cues, exercise catalog, workout outcomes                                         |
| `src/data/`     | Storage (IndexedDB plus a localStorage mirror, backups, recovery) and export/import files                            |
| `src/state/`    | The store: app state, every user action, batched saves, notices                                                      |
| `src/platform/` | Phone features: wake lock, sounds, haptics, share sheet, install detection                                           |
| `src/app/`      | App shell: navigation, context, service worker updates                                                               |
| `src/ui/`       | Preact components, hooks and one folder per screen                                                                   |
| `src/styles/`   | CSS split into tokens, base, layout, components and screens                                                          |
| `src/sw/`       | Offline service worker (asset list filled in at build time by `build/`)                                              |
| `tests/`        | Unit tests mirroring `src/`, with shared builders in `tests/helpers/`                                                |
| `e2e/`          | Browser tests by user journey, with an `app` fixture and seeded data                                                 |

## Hosting

`.github/workflows/deploy.yml` runs every check on each pull request. Pushes to `main` that pass are copied to the
`gh-pages` branch, which GitHub Pages serves at https://enzov69.github.io/fivefold/.
