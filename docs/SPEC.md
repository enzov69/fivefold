# Fivefold web app: product spec

Owner: single user. Version 1.0. Date: 2026-11-27.

## Goal

A private 5x5 barbell tracker one person can use mid-workout on an iPhone (iOS 26) without Xcode or the App Store. It installs from Safari via **Add to Home Screen**, works fully offline, and never sends workout data anywhere.

## Why a web app

The native Swift version needs Xcode 26 to install on iOS 26, which needs macOS 26.6. The owner's Mac stays on an older macOS. A Home Screen web app runs full-screen with its own icon and storage, needs no Apple developer account, and never expires.

## Users and context

One lifter, phone in hand between heavy sets, sweaty fingers, often with music playing and a gym with weak signal. Every interaction mid-set must be one large tap; nothing should require typing during a workout.

## Requirements

### Must have (v1)

| # | Requirement | Acceptance criteria |
| --- | --- | --- |
| R1 | Default 5x5 program | First launch shows Workout A (Squat, Bench Press, Barbell Row 5x5) and B (Squat, Overhead Press 5x5, Deadlift 1x5) with starting weights 20/20/30/20/40 kg and a note explaining why they're light. |
| R2 | Today screen | Shows next workout with weights, up-arrows where weight rose since last time, estimated time and finish time, A/B switcher, Start button, 3 upcoming workouts with projected weights and dates from the chosen training days. |
| R3 | Set logging | One tap marks a set as all reps done; each further tap removes one rep down to 0, then clears. Buttons at least 48 px. Sets of each lift visible without scrolling on a 390 px wide screen. |
| R4 | Rest timer | Starts on every logged set: 3:00 after a full set, 5:00 after missed reps, 1:30 after the last warmup (all editable). Counts up; +30 s button; stop button. Short beep and screen flash one minute before the end of rests of 2 min or more, longer beep at the end, if the app is open. Survives closing and reopening the app (based on timestamps). |
| R5 | Warmups | Warmup tab lists sets per lift: empty bar 2x5, then 3+ ramp sets (jumps at most ~20 kg / 45 lb, reps 5/3/2), with plates per side. Tick-off checkboxes. Nothing shown when the work weight is within 5 kg of the starting weight. |
| R6 | Progression | Finishing applies per lift: all sets at target reps → add increment (2.5 kg; deadlift 5 kg) after N good workouts (default 1). Otherwise same weight; after 3 misses in a row drop 10%, rounded down to loadable weight, never below the bar. Untouched lifts are skipped. A summary lists each result in plain words, with a tip after deloads. |
| R7 | Lift detail | Weight (± buttons and typing), plate picture, sets, reps, increment, every-N, deload-after, deload %, bar weight, warmup style; technique cues (editable) and safety notes; progress chart (3M/6M/1Y/All); history table with estimated 1RM. Changing weight mid-workout updates the open workout. |
| R8 | Program editing | Rename program, choose training days, add/remove/reorder lifts in each workout, add new exercises (with a catalog of names), add/delete workouts, reset to default (history kept). |
| R9 | History | All finished workouts newest first by month; tap to view and edit sets, weight and note; delete with confirmation. |
| R10 | Progress | Big-three total, a chart per lift, body weight log with chart and list. |
| R11 | Settings | kg/lb with full conversion, rest times, warmups on/off, keep screen on, plates owned, export, restore, automatic backups. |
| R12 | Welcome back | After 14+ days without training, offer an adjustable deload (10% at 2–4 weeks, 20% at 4–8, 30% beyond). Dismissible. |
| R13 | Data safety | Data saved within 0.5 s of every change and immediately when the app is hidden. Stored in IndexedDB with a second copy in localStorage. Corrupt or missing primary copy falls back to the second copy, then to the newest daily backup, and tells the user. 14 daily backups kept on the device. |
| R14 | Export and restore | Export makes a JSON backup and a CSV history and opens the iPhone share sheet (Save to Files). Restore validates the file strictly, shows what it contains, saves a copy of current data first, then replaces it. Reminder on Today if no export in 14 days and 3+ workouts logged. |
| R15 | Install and offline | Installable to Home Screen with icon and name. Works with no network after the first load. Shows a one-time install guide when opened in a Safari tab, warning that Safari-tab data and Home Screen data are separate. |
| R16 | Privacy and security | No analytics, ads, accounts, external fonts, CDNs or network requests beyond loading the app's own files. Strict Content Security Policy. No runtime dependency besides Preact. Imported files treated as untrusted. |

### Out of scope (v1)

Lock-screen rest alerts (iOS web apps can't schedule local notifications without a push server, which would break the no-server rule), Apple Health, Apple Watch, cloud sync, accounts, multiple programs.

## Known platform limits (told to the user)

- **Rest alert with the screen locked.** Not possible without a server. Mitigation: the screen stays on during workouts (Wake Lock), and the timer catches up instantly when the app reopens.
- **Silent mode** can mute beeps; the screen also flashes.
- **Deleting the Home Screen icon deletes its data.** Export regularly; the app reminds you.

## Quality bar

- Unit tests for every rule in the engine, storage recovery, validation and the store's workout flow.
- End-to-end browser tests at iPhone size for first launch, a full workout, progression, export/import, unit switch, offline reload, and persistence across reloads.
- Type-check clean with strict TypeScript.
- Independent QA review and product acceptance review before release; findings fixed or logged in docs/QA.md.
