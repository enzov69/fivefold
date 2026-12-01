# QA and acceptance report

Date: 27 Nov 2026. Build checked: the current `main` source.

## Automated checks (all passing)

- Type check (strict TypeScript): clean.
- Unit tests: 62. Training rules (progression, deloads, warmups, plates, breaks, unit conversion), storage (two copies,
  recovery from damage, daily backups, restore copies), import validation (hostile and malformed files, CSV formula
  injection), and every store action.
- Browser tests: 12, at iPhone 13 size. First launch with no console errors and no sideways scrolling; a full workout
  raising weights; missed reps; a workout surviving the app being closed; the finish warning; warmups; switching to
  pounds; export then restore; refusing a bad file; working offline; no requests to any other site.

## Independent reviews

A QA engineer reviewed the code and a product manager walked through the app as a lifter at the gym, each without
seeing the other's work. Everything below was fixed and is covered by a test where testable.

| Found | Fix |
| --- | --- |
| If iOS closed the app between writing the two data copies, the older copy could win on reopen | Every save is stamped; the newest valid copy loads |
| Some edits (27+ workouts, very long rests) produced data the loader rejected, triggering a rollback | Limits enforced where data is changed; loader tolerant of out-of-range values |
| Reset program wiped a workout in progress and cut history off from its exercises | Reset is blocked mid-workout and keeps exercise identity |
| Switching units could turn a custom increment into 0 | Increments never round below one plate step |
| An update could cache a stale page and fail to load | Service worker always fetches fresh files when caching an update; cache ignores `Vary` headers (found when testing offline) |
| Rest beeps might not be unlocked on iPhone | Sound is unlocked on tap end/click and resumed after interruptions |
| Deleting a workout could change which workout is next | Next workout is preserved |
| Typed weights below the bar stayed on screen though not saved | Field always shows the saved value |
| A failed daily backup was reported as a failed save; restore copies grew without limit | Backups isolated; 5 restore copies kept |
| Buttons under 44 pt | All tap targets 44 pt or larger; Finish is a full-width button |
| +30 s after rest ended never beeped again; no flash at the one-minute warning | Timer re-arms; flash at both alerts |
| Reopening mid-workout landed on Today | Reopens straight into the workout |
| "Finish" warning didn't say which lifts would count as missed | Names each lift and what happens to its weight |
| Form cues not editable; no estimated 1RM in lift history; deload tip missing on first deload | All added (spec R6, R7) |
| Warmup weights needed odd plates (52.5 kg) | Warmups round to 5 kg / 10 lb |
| Pounds history showed 225.97 lb | Converted history rounds to 0.5 lb / 0.25 kg |
| Finish-time estimate shown for future days | Only shown for today |
| Target weight small mid-set | Weight shown large and bold |
| Chin-ups etc. got a 20 kg bar | Bodyweight moves start at 0 |
| Correcting a rep restarted the rest clock | Clock keeps running; target extends |
| Restoring your own export brought back the backup reminder | Export time travels inside the file |

## Known platform limits (by design, documented in Settings and INSTALL.md)

- iPhone web apps can't alert while the screen is locked or the app is in the background. Keep-screen-on is the default.
- Silent mode can mute the beeps.
- Safari-tab storage and Home Screen app storage are separate; deleting the icon deletes its data.

## Not done (nice-to-have)

Previewing new weights in the "welcome back" card; rounder chart axis labels; a notice when the second data copy is
used because the main one is missing (as opposed to damaged).
