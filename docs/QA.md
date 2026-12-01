# QA and acceptance report

Date: 1 Dec 2026 (round 2). First round: 27 Nov 2026.

## Automated checks (all passing)

Run them all with `npm run check`; CI runs the same steps on every pull request.

- Type check (strict TypeScript, four projects: app, service worker, build config, tests): clean.
- Lint and format (Biome): clean.
- Unit tests: 131, laid out like `src/`. Training rules (progression, deload and break boundaries, loadable warmups,
  exact plate math, schedule, workout sessions and rest rules), validation (hostile and malformed files, clamping,
  duplicate ids), storage failure modes (no IndexedDB, full storage, damaged copies, far-future stamps), export and
  import files, every store action, and an invariant that anything the store saves passes validation.
- Browser tests: 23, at iPhone 13 size, one file per journey with seeded data and no fixed waits. Any console error
  fails a test. Covers first launch and the install guide, the welcome-back prompt after a break, full and missed
  workouts, press-and-hold reps, the rest timer (+30 s, stop, rest pill on other screens), a workout surviving the app
  closing, the finish preview, the inert screen behind a workout, loadable warmups, a mid-workout weight change,
  adding/reordering/removing exercises and workouts, custom plates, editing and deleting past workouts, body weight with
  an inline error, charts, pounds, export then restore, refusing a bad file, offline use, and no requests to other
  sites.

## Review round 2 (Dec 2026)

Three independent reviews (architecture and code quality, usability at three phone sizes with three months of seeded
history, and test strategy) produced the backlog in [REVIEW-2026-12.md](REVIEW-2026-12.md). Every item there is done.
Highlights: rest alerts work from any screen, a mis-tap no longer restarts the rest clock, plates per side are shown
for every exercise and warmup, the finish dialog previews each lift's result, unit switches no longer drift history,
plate math finds exact loads, and the code is split into layers with one job each.

## Independent reviews

A QA engineer reviewed the code and a product manager walked through the app as a lifter at the gym, each without
seeing the other's work. Everything below was fixed and is covered by a test where testable.

| Found                                                                                               | Fix                                                                                                                         |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| If iOS closed the app between writing the two data copies, the older copy could win on reopen       | Every save is stamped; the newest valid copy loads                                                                          |
| Some edits (27+ workouts, very long rests) produced data the loader rejected, triggering a rollback | Limits enforced where data is changed; loader tolerant of out-of-range values                                               |
| Reset program wiped a workout in progress and cut history off from its exercises                    | Reset is blocked mid-workout and keeps exercise identity                                                                    |
| Switching units could turn a custom increment into 0                                                | Increments never round below one plate step                                                                                 |
| An update could cache a stale page and fail to load                                                 | Service worker always fetches fresh files when caching an update; cache ignores `Vary` headers (found when testing offline) |
| Rest beeps might not be unlocked on iPhone                                                          | Sound is unlocked on tap end/click and resumed after interruptions                                                          |
| Deleting a workout could change which workout is next                                               | Next workout is preserved                                                                                                   |
| Typed weights below the bar stayed on screen though not saved                                       | Field always shows the saved value                                                                                          |
| A failed daily backup was reported as a failed save; restore copies grew without limit              | Backups isolated; 5 restore copies kept                                                                                     |
| Buttons under 44 pt                                                                                 | All tap targets 44 pt or larger; Finish is a full-width button                                                              |
| +30 s after rest ended never beeped again; no flash at the one-minute warning                       | Timer re-arms; flash at both alerts                                                                                         |
| Reopening mid-workout landed on Today                                                               | Reopens straight into the workout                                                                                           |
| "Finish" warning didn't say which lifts would count as missed                                       | Names each lift and what happens to its weight                                                                              |
| Form cues not editable; no estimated 1RM in lift history; deload tip missing on first deload        | All added (spec R6, R7)                                                                                                     |
| Warmup weights needed odd plates (52.5 kg)                                                          | Warmups round to 5 kg / 10 lb                                                                                               |
| Pounds history showed 225.97 lb                                                                     | History keeps full precision and rounds only for display (round 2: switching back and forth no longer drifts)               |
| Finish-time estimate shown for future days                                                          | Only shown for today                                                                                                        |
| Target weight small mid-set                                                                         | Weight shown large and bold                                                                                                 |
| Chin-ups etc. got a 20 kg bar                                                                       | Bodyweight moves start at 0                                                                                                 |
| Correcting a rep restarted the rest clock                                                           | Clock keeps running; target extends                                                                                         |
| Restoring your own export brought back the backup reminder                                          | Export time travels inside the file                                                                                         |

## Known platform limits (by design, documented in Settings and INSTALL.md)

- iPhone web apps can't alert while the screen is locked or the app is in the background. Keep-screen-on is the default.
- Silent mode can mute the beeps.
- Safari-tab storage and Home Screen app storage are separate; deleting the icon deletes its data.

## Not done (nice-to-have)

Previewing new weights in the "welcome back" card; a notice when the second data copy is used because the main one is
missing (as opposed to damaged).
