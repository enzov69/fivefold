/**
 * App state and every action that changes it. Screens read `store.data` and call these
 * methods. Each change is applied to a copy, published to subscribers, and saved shortly
 * after (and at once when the app is hidden). Rules live in `domain/`; this file only
 * wires them to the data and to storage.
 */

import type { BackupInfo, Repository } from '../data/repository';
import { defaultData, newId } from '../domain/defaults';
import { LIMITS } from '../domain/limits';
import { loadingStep } from '../domain/plates';
import { afterBreak, breakDeloadPercent, nextReps } from '../domain/progression';
import { type LiftEntry, lastEntry, liftEntries, type Upcoming, upcomingWorkouts } from '../domain/schedule';
import {
  allSetsLogged,
  applySession,
  forgottenWorkout,
  newEntry,
  newSession,
  resizeSets,
  restAfterSet,
  setSetWeight,
  unloggedSets,
} from '../domain/session';
import { normalizeSetWeights } from '../domain/sets';
import { beginnerStart } from '../domain/setup';
import type {
  AppData,
  Lift,
  LiftOutcome,
  Outcome,
  Session,
  SessionLift,
  Settings,
  WeightUnit,
  WorkoutTemplate,
} from '../domain/types';
import { convert, UNITS } from '../domain/units';
import { validateData } from '../domain/validate';
import { DAY_MS, daysBetween, startOfDay } from '../lib/dates';
import { clamp, clampInt, roundNearest, tidy } from '../lib/numbers';
import { mergeNotice, NOTICES, type Notice, type NoticeLevel } from './notices';

export interface BreakInfo {
  daysOff: number;
  percent: number;
}

/** Whether a change made during a workout is for today only or also saved to the program. */
export type ChangeScope = 'today' | 'program';
/** One lift's weight before and after a change, for previews. */
export interface WeightChange {
  liftId: string;
  name: string;
  from: number;
  to: number;
}

/** What first-run setup chose. Anything left out keeps the default. */
export interface SetupChoices {
  unit?: WeightUnit;
  barWeight?: number;
  /** Starting weight per lift id. Without it, lifts start at the light defaults for the chosen bar. */
  weights?: Readonly<Record<string, number>>;
  trainingDays?: readonly number[];
}

/** How far ahead the next workout can be moved. */
export const MOVE_DAYS_AHEAD = 13;

export interface FinishPreview {
  outcome: LiftOutcome;
  unlogged: number;
}

/** Nudge to export once there's something worth keeping, and again every two weeks. */
const EXPORT_REMINDER = { minWorkouts: 3, everyDays: 14 } as const;
const WORKOUT_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Converted weights are kept at this precision so switching units back and forth doesn't drift. */
const precise = (v: number) => Math.round(v * 1e6) / 1e6;

type Listener = () => void;

/** The parts of a lift a unit switch rounds. */
type LiftLoad = Pick<Lift, 'weight' | 'barWeight' | 'increment'>;

/** What the last unit switch changed, so switching straight back can undo its rounding. */
interface UnitSwitch {
  to: WeightUnit;
  lifts: Map<string, { before: LiftLoad; after: LiftLoad }>;
  plates: { before: number[]; after: number[] };
}

export class Store {
  data: AppData;
  notice: Notice | null = null;
  /** The workout screen is showing (it can be minimised while the workout continues). */
  workoutOpen = false;
  /** The workout just finished, while its summary is showing. */
  summary: Session | null = null;

  private readonly listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> = Promise.resolve();
  /** Daily backups, written one after another and separately from saves. */
  private backingUp: Promise<void> = Promise.resolve();
  private dirty = false;
  /** Set when the saved data couldn't be read: saving now could overwrite it, so nothing is saved. */
  private readOnly: string | null = null;
  private lastUnitSwitch: UnitSwitch | null = null;
  /** The data as last written; the day's backup is a copy of this, taken before the day's first save. */
  private lastSaved: AppData | null;

  constructor(
    readonly repository: Repository,
    data: AppData,
    readonly now: () => number = Date.now,
    private readonly saveDelay = 200,
  ) {
    this.data = data;
    this.lastSaved = data;
  }

  static async open(repository: Repository, now: () => number = Date.now): Promise<Store> {
    const loaded = await repository.load();
    // A new install starts with first-run setup; data from before setup existed never does.
    const store = new Store(repository, loaded.data ?? { ...defaultData(), setupDone: false }, now);
    if (!(await repository.available())) store.showNotice('info', NOTICES.limitedStorage);
    if (loaded.problem) store.showNotice(loaded.readOnly ? 'error' : 'recovery', loaded.problem);
    if (loaded.readOnly) store.readOnly = loaded.problem ?? 'Your saved data could not be read.';
    // Write fresh data, or the recovered copy so the problem isn't met again next time.
    else if (!loaded.data || loaded.problem) {
      store.lastSaved = loaded.data;
      store.dirty = true;
      await store.flush();
    }
    store.endForgottenWorkout();
    // iOS can close the app between sets; reopen straight into the workout.
    store.workoutOpen = store.data.active !== null;
    return store;
  }

  // ---------------------------------------------------------------- plumbing

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  /** Applies a change to a copy of the data, publishes it and schedules a save. */
  private mutate(change: (d: AppData) => void): void {
    const next = structuredClone(this.data);
    change(next);
    this.data = next;
    this.dirty = true;
    this.emit();
    this.scheduleSave();
  }

  /** Like `mutate`, for changes to the workout in progress; does nothing without one. */
  private mutateActive(change: (session: Session, d: AppData) => void): void {
    if (!this.data.active) return;
    this.mutate((d) => {
      if (d.active) change(d.active, d);
    });
  }

  showNotice(level: NoticeLevel, text: string): void {
    this.notice = mergeNotice(this.notice, { level, text });
    this.emit();
  }

  dismissNotice(): void {
    this.notice = null;
    this.emit();
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), this.saveDelay);
  }

  /** Saves now if anything changed. Never rejects: a failure is shown as a notice and retried on the next save. */
  flush(): Promise<void> {
    return this.persist().catch((err: unknown) => {
      if (this.readOnly) return; // the notice from opening already says so
      this.showNotice('error', NOTICES.saveFailed(err instanceof Error ? err.message : 'unknown error'));
    });
  }

  /** Saves now if anything changed, and rejects if the save fails. */
  private persist(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.dirty) return this.saving;
    if (this.readOnly) return Promise.reject(new Error("your saved data couldn't be read, so it was left untouched"));
    this.dirty = false;
    const snapshot = this.data;
    const previous = this.lastSaved;
    // Save straight away: the second copy is written before this returns, so hiding the app
    // saves at once. The database keeps writes in the order they were started.
    const run = this.repository.save(snapshot).then(
      () => {
        this.lastSaved = snapshot;
      },
      (err: unknown) => {
        this.dirty = true;
        throw err;
      },
    );
    // The day's backup runs alongside; a slow or failed backup never holds up or fails a save.
    if (previous) {
      const now = this.now();
      this.backingUp = this.backingUp.then(() => this.repository.makeDailyBackup(previous, now)).catch(() => undefined);
    }
    this.saving = Promise.allSettled([this.saving, run]).then(() => undefined);
    return run;
  }

  // ---------------------------------------------------------------- lookups

  get unit(): WeightUnit {
    return this.data.settings.unit;
  }

  get settings(): Settings {
    return this.data.settings;
  }

  lift(id: string): Lift | undefined {
    return this.data.lifts.find((l) => l.id === id);
  }

  upcoming(count = 4): Upcoming[] {
    return upcomingWorkouts(this.data, this.now(), count);
  }

  /** The last logged entry for a lift. */
  lastEntry(liftId: string): SessionLift | undefined {
    return lastEntry(this.data, liftId);
  }

  /** Every logged entry for a lift, oldest first. */
  entries(liftId: string): LiftEntry[] {
    return liftEntries(this.data, liftId);
  }

  /** Smallest weight change the current plates allow. */
  get loadingStep(): number {
    return loadingStep(this.data.settings.plates);
  }

  get breakInfo(): BreakInfo | null {
    const last = this.data.history.at(-1);
    if (this.data.active || !last || this.data.breakPromptHandledFor === last.id) return null;
    const daysOff = daysBetween(new Date(last.finishedAt ?? last.startedAt), new Date(this.now()));
    const percent = breakDeloadPercent(daysOff);
    return percent > 0 ? { daysOff, percent } : null;
  }

  /** Distinct lifts in the program, in the order they first appear. */
  get programLifts(): Lift[] {
    const seen = new Set<string>();
    const out: Lift[] = [];
    for (const w of this.data.program.workouts) {
      for (const id of w.liftIds) {
        const lift = this.lift(id);
        if (lift && !seen.has(id)) {
          seen.add(id);
          out.push(lift);
        }
      }
    }
    return out;
  }

  /** What a break deload of `percent` would do to each lift in the program. */
  previewBreakDeload(percent: number): WeightChange[] {
    const plates = this.data.settings.plates;
    return this.programLifts.map((l) => ({
      liftId: l.id,
      name: l.name,
      from: l.weight,
      to: afterBreak(l, percent, plates).weight,
    }));
  }

  /** First-run setup shows on a new install until it's finished or skipped, and never once there's history. */
  get needsSetup(): boolean {
    return this.data.setupDone === false && this.data.history.length === 0 && this.data.active === null;
  }

  /** Keep the screen on while a workout is under way, even minimised, so the rest timer stays in view. */
  get keepScreenAwake(): boolean {
    return this.data.active !== null && this.data.settings.keepScreenOn;
  }

  get needsExportReminder(): boolean {
    const last = this.data.settings.lastExportAt;
    return (
      this.data.history.length >= EXPORT_REMINDER.minWorkouts &&
      (last === null || this.now() - last > EXPORT_REMINDER.everyDays * DAY_MS)
    );
  }

  // ---------------------------------------------------------------- lifts

  updateLift(updated: Lift): void {
    this.mutate((d) => {
      const i = d.lifts.findIndex((l) => l.id === updated.id);
      const old = d.lifts[i];
      if (!old) return;
      const lift: Lift = {
        ...updated,
        name: updated.name.trim().slice(0, LIMITS.nameLength) || old.name,
        sets: clampInt(updated.sets, LIMITS.sets.min, LIMITS.sets.max),
        reps: clampInt(updated.reps, LIMITS.reps.min, LIMITS.reps.max),
        weight: tidy(clamp(updated.weight, LIMITS.weight.min, LIMITS.weight.max)),
        barWeight: tidy(clamp(updated.barWeight, LIMITS.weight.min, LIMITS.weight.max)),
        increment: tidy(clamp(updated.increment, LIMITS.weight.min, LIMITS.weight.max)),
        incrementEvery: clampInt(updated.incrementEvery, LIMITS.incrementEvery.min, LIMITS.incrementEvery.max),
        deloadAfter: clampInt(updated.deloadAfter, LIMITS.deloadAfter.min, LIMITS.deloadAfter.max),
        deloadPercent: clamp(updated.deloadPercent, LIMITS.deloadPercent.min, LIMITS.deloadPercent.max),
        cues: updated.cues.slice(0, LIMITS.cues).map((c) => c.slice(0, LIMITS.cueLength)),
      };
      setRestOverrides(lift, updated);
      d.lifts[i] = lift;
      // Keep an open workout in step with edits to this exercise.
      for (const e of d.active?.lifts ?? []) {
        if (e.liftId !== lift.id) continue;
        if (lift.weight !== old.weight) {
          e.weight = lift.weight;
          e.warmupsDone = []; // the warmup sets are different at the new weight
        }
        if (lift.reps !== old.reps) e.targetReps = lift.reps;
        if (lift.name !== old.name) e.name = lift.name;
        if (lift.sets !== old.sets) e.sets = resizeSets(e.sets, lift.sets);
      }
    });
  }

  /** Sets several lifts' working weights at once (e.g. adjusting the next workout). */
  setLiftWeights(weights: Readonly<Record<string, number>>): void {
    this.mutate((d) => {
      for (const lift of d.lifts) {
        const w = weights[lift.id];
        if (w === undefined || !Number.isFinite(w)) continue;
        const weight = tidy(clamp(w, LIMITS.weight.min, LIMITS.weight.max));
        if (weight === lift.weight) continue;
        lift.weight = weight;
        for (const e of d.active?.lifts ?? []) {
          if (e.liftId !== lift.id) continue;
          e.weight = weight;
          e.warmupsDone = [];
        }
      }
    });
  }

  // ---------------------------------------------------------------- first-run setup

  /** Applies first-run setup and marks it done. Called with nothing, it just skips setup. */
  completeSetup(choices: SetupChoices = {}): void {
    if (choices.unit && choices.unit !== this.unit) this.changeUnit(choices.unit);
    const unit = this.unit;
    this.mutate((d) => {
      const bar = choices.barWeight;
      if (bar !== undefined && Number.isFinite(bar)) {
        const barWeight = tidy(clamp(bar, LIMITS.weight.min, LIMITS.weight.max));
        d.lifts = d.lifts.map((l) => ({ ...l, barWeight, weight: beginnerStart(l, unit, barWeight) }));
      }
      if (choices.weights) {
        d.lifts = d.lifts.map((l) => {
          const w = choices.weights?.[l.id];
          if (w === undefined || !Number.isFinite(w)) return l;
          return { ...l, weight: Math.max(l.barWeight, tidy(clamp(w, LIMITS.weight.min, LIMITS.weight.max))) };
        });
      }
      if (choices.trainingDays) {
        d.program.trainingDays = [...new Set(choices.trainingDays.filter((x) => isIndex(x, 7)))].sort((a, b) => a - b);
      }
      d.setupDone = true;
    });
  }

  /** Opens setup again, for someone who hasn't trained yet. */
  restartSetup(): void {
    if (this.data.history.length > 0 || this.data.active) return;
    this.mutate((d) => {
      d.setupDone = false;
    });
  }

  // ---------------------------------------------------------------- workout flow

  /** Moves the next workout to another day (today up to two weeks ahead); null goes back to the schedule. */
  moveNextWorkout(date: number | null): void {
    const today = startOfDay(new Date(this.now()));
    if (date === null) {
      this.mutate((d) => {
        delete d.program.nextDate;
      });
      return;
    }
    const day = startOfDay(new Date(date));
    const ahead = daysBetween(today, day);
    if (!Number.isFinite(day.getTime()) || ahead < 0 || ahead > MOVE_DAYS_AHEAD) return;
    this.mutate((d) => {
      d.program.nextDate = day.getTime();
    });
  }

  setNextWorkout(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.data.program.workouts.length) return;
    this.mutate((d) => {
      d.program.nextIndex = index;
    });
  }

  startWorkout(): void {
    if (!this.data.active) {
      const { workouts, nextIndex } = this.data.program;
      const workout = workouts[clampInt(nextIndex, 0, workouts.length - 1)];
      if (!workout) return;
      const session = newSession(workout, this.data.lifts, this.now(), newId);
      this.mutate((d) => {
        d.active = session;
      });
    }
    this.workoutOpen = true;
    this.summary = null;
    this.emit();
  }

  /** Hides the workout screen (the workout carries on) or dismisses the summary. */
  closeWorkout(): void {
    this.workoutOpen = false;
    this.summary = null;
    this.emit();
    void this.flush();
  }

  /** Tapping a set cycles its reps: all → one fewer … → 0 → not logged. */
  tapSet(entry: number, set: number): void {
    const current = this.data.active?.lifts[entry];
    if (!current || set < 0 || set >= current.sets.length) return;
    this.setReps(entry, set, nextReps(current.sets[set] ?? null, current.targetReps));
  }

  /** Logs `reps` for a set (null clears it), and starts or adjusts the rest timer. */
  setReps(entry: number, set: number, reps: number | null): void {
    this.mutateActive((session, d) => {
      const lift = session.lifts[entry];
      if (!lift || set < 0 || set >= lift.sets.length) return;
      const previous = lift.sets[set] ?? null;
      lift.sets[set] = reps === null ? null : clampInt(reps, LIMITS.loggedReps.min, LIMITS.loggedReps.max);
      if (reps !== null) session.lastSetAt = this.now();
      const overrides = d.lifts.find((l) => l.id === lift.liftId);
      session.rest = restAfterSet(session, lift, previous, lift.sets[set] ?? null, d.settings, this.now(), overrides);
    });
  }

  /** Gives one set its own weight (e.g. a lighter back-off set); null puts it back at the work weight. */
  setSetWeight(entry: number, set: number, weight: number | null): void {
    this.mutateActive((session) => {
      const lift = session.lifts[entry];
      if (!lift) return;
      setSetWeight(lift, set, weight === null ? null : tidy(clamp(weight, LIMITS.weight.min, LIMITS.weight.max)));
    });
  }

  /** Ticks a warmup set on or off; ticking the last one starts a short rest. */
  toggleWarmup(entry: number, index: number, total: number): void {
    this.mutateActive((session, d) => {
      const lift = session.lifts[entry];
      if (!lift || index < 0 || index >= total) return;
      const done = new Set(lift.warmupsDone);
      const ticking = !done.has(index);
      if (ticking) done.add(index);
      else done.delete(index);
      lift.warmupsDone = [...done].filter((i) => i < total).sort((a, b) => a - b);
      if (ticking && lift.warmupsDone.length === total) {
        session.rest = { kind: 'warmup', startedAt: this.now(), duration: d.settings.restWarmup };
      }
    });
  }

  stopRest(): void {
    this.mutateActive((session) => {
      session.rest = null;
    });
  }

  extendRest(seconds = 30): void {
    this.mutateActive((session) => {
      const rest = session.rest;
      if (!rest) return;
      // Once the rest is over, +30 s means 30 s from now, not from when it ended.
      const elapsed = Math.floor((this.now() - rest.startedAt) / 1000);
      rest.duration = Math.min(LIMITS.restSeconds.max, Math.max(rest.duration, elapsed) + seconds);
    });
  }

  setNote(note: string): void {
    this.mutateActive((session) => {
      session.note = note.slice(0, LIMITS.textLength);
    });
  }

  /** What finishing now would do to each lift, for the confirmation. */
  previewFinish(): FinishPreview[] {
    const session = this.data.active;
    if (!session) return [];
    const { outcomes } = applySession(this.data.lifts, session, this.data.settings.plates);
    return outcomes.map((outcome) => {
      const entries = session.lifts.filter((l) => l.liftId === outcome.liftId);
      return { outcome, unlogged: entries.reduce((n, e) => n + unloggedSets(e), 0) };
    });
  }

  get readyToFinish(): boolean {
    return this.data.active !== null && allSetsLogged(this.data.active);
  }

  /**
   * Ends the workout, applies progression, and shows the summary. `at` sets the finish time
   * (default now); `quiet` skips the summary (used when a forgotten workout is ended for you).
   */
  finishWorkout({ at, quiet = false }: { at?: number; quiet?: boolean } = {}): void {
    const active = this.data.active;
    if (!active) return;
    let finished: Session | null = null;
    this.mutate((d) => {
      const session = d.active;
      if (!session) return;
      const { lifts, outcomes } = applySession(d.lifts, session, d.settings.plates);
      d.lifts = lifts;
      session.finishedAt = at ?? this.now();
      session.rest = null;
      session.outcome = outcomes;
      d.history.push(session);
      const index = d.program.workouts.findIndex((w) => w.id === session.workoutId);
      if (index >= 0) d.program.nextIndex = (index + 1) % d.program.workouts.length;
      // A moved workout has now happened; the next one goes back to the training days.
      delete d.program.nextDate;
      d.active = null;
      finished = session;
    });
    this.summary = quiet ? null : finished;
    this.workoutOpen = !quiet;
    this.emit();
    void this.flush();
  }

  /**
   * A workout left open for hours (started 3+ hours ago, nothing logged for 3 hours) is
   * finished as of its last set, or discarded when nothing was logged, with a notice.
   */
  endForgottenWorkout(): void {
    const active = this.data.active;
    if (!active) return;
    const action = forgottenWorkout(active, this.now());
    if (!action) return;
    if (action.action === 'discard') {
      this.discardWorkout();
      this.showNotice('info', NOTICES.forgottenDiscarded(active.workoutName));
    } else {
      this.finishWorkout({ at: action.at, quiet: true });
      this.showNotice('info', NOTICES.forgottenFinished(active.workoutName, action.at));
    }
  }

  discardWorkout(): void {
    this.mutate((d) => {
      d.active = null;
    });
    this.closeWorkout();
  }

  // ---------------------------------------------------------------- changing today's exercises

  /** The program workout the open workout came from. */
  get activeTemplate(): WorkoutTemplate | undefined {
    const id = this.data.active?.workoutId;
    return id ? this.data.program.workouts.find((w) => w.id === id) : undefined;
  }

  /** Skips an exercise for today (no progression, its weight stays), or undoes that. Logged sets are kept. */
  skipLift(entry: number, skipped = true): void {
    this.mutateActive((session) => {
      const lift = session.lifts[entry];
      if (!lift) return;
      if (skipped) lift.skipped = true;
      else delete lift.skipped;
      if (allSetsLogged(session)) session.rest = null;
    });
  }

  /**
   * Swaps today's exercise at `entry` for `lift` (new, or one already saved). With scope
   * 'program', the program's workout swaps it too, so future workouts use it.
   */
  replaceLift(entry: number, lift: Lift, scope: ChangeScope = 'today'): void {
    const session = this.data.active;
    const old = session?.lifts[entry];
    if (!session || !old || old.liftId === lift.id) return;
    if (session.lifts.some((e, i) => i !== entry && e.liftId === lift.id)) return;
    if (!this.canSaveLift(lift)) return;
    this.mutateActive((s, d) => {
      const saved = saveLift(d, lift);
      s.lifts[entry] = newEntry(saved, newId());
      if (scope !== 'program') return;
      const template = d.program.workouts.find((w) => w.id === s.workoutId);
      if (!template) return;
      template.liftIds = template.liftIds.includes(saved.id)
        ? template.liftIds.filter((id) => id !== old.liftId)
        : template.liftIds.map((id) => (id === old.liftId ? saved.id : id));
    });
  }

  /** True when another exercise can be added to the open workout. */
  get canAddToWorkout(): boolean {
    return (this.data.active?.lifts.length ?? LIMITS.liftsPerWorkout) < LIMITS.liftsPerWorkout;
  }

  /** Adds an exercise to the end of today's workout, and with scope 'program' to the program's workout too. */
  addLiftToWorkout(lift: Lift, scope: ChangeScope = 'today'): void {
    const session = this.data.active;
    if (!session || !this.canAddToWorkout || session.lifts.some((e) => e.liftId === lift.id)) return;
    if (!this.canSaveLift(lift)) return;
    this.mutateActive((s, d) => {
      const saved = saveLift(d, lift);
      s.lifts.push(newEntry(saved, newId()));
      if (scope !== 'program') return;
      const template = d.program.workouts.find((w) => w.id === s.workoutId);
      if (template && !template.liftIds.includes(saved.id) && template.liftIds.length < LIMITS.liftsPerWorkout) {
        template.liftIds.push(saved.id);
      }
    });
  }

  /** Room for `lift`: it's already saved, or there's space for one more exercise. */
  private canSaveLift(lift: Lift): boolean {
    return this.data.lifts.some((l) => l.id === lift.id) || this.data.lifts.length < LIMITS.lifts;
  }

  /** Gives every exercise the same rest times as `liftId` (its own, or the defaults when it has none). */
  applyRestToAllLifts(liftId: string): void {
    const source = this.lift(liftId);
    if (!source) return;
    this.mutate((d) => {
      for (const l of d.lifts) setRestOverrides(l, source);
    });
  }

  // ---------------------------------------------------------------- history

  updateSession(updated: Session): void {
    this.mutate((d) => {
      const i = d.history.findIndex((s) => s.id === updated.id);
      if (i >= 0) d.history[i] = { ...updated, note: updated.note.slice(0, LIMITS.textLength) };
    });
  }

  deleteSession(id: string): void {
    this.mutate((d) => {
      d.history = d.history.filter((s) => s.id !== id);
    });
  }

  // ---------------------------------------------------------------- program

  canAddLift(workoutIndex: number): boolean {
    const w = this.data.program.workouts[workoutIndex];
    return w !== undefined && w.liftIds.length < LIMITS.liftsPerWorkout;
  }

  /** Adds an exercise to a workout; `lift` may be new or one already in the program. */
  addLift(lift: Lift, workoutIndex: number): void {
    if (!this.canAddLift(workoutIndex)) return;
    const isNew = !this.data.lifts.some((l) => l.id === lift.id);
    if (isNew && this.data.lifts.length >= LIMITS.lifts) return;
    this.mutate((d) => {
      if (isNew) d.lifts.push(lift);
      d.program.workouts[workoutIndex]?.liftIds.push(lift.id);
    });
  }

  removeLift(workoutIndex: number, position: number): void {
    const ids = this.data.program.workouts[workoutIndex]?.liftIds;
    if (!ids || !isIndex(position, ids.length)) return;
    this.mutate((d) => {
      d.program.workouts[workoutIndex]?.liftIds.splice(position, 1);
    });
  }

  moveLift(workoutIndex: number, position: number, delta: -1 | 1): void {
    const ids = this.data.program.workouts[workoutIndex]?.liftIds;
    if (!ids || !isIndex(position, ids.length) || !isIndex(position + delta, ids.length)) return;
    this.mutate((d) => {
      const list = d.program.workouts[workoutIndex]?.liftIds;
      const a = list?.[position];
      const b = list?.[position + delta];
      if (!list || a === undefined || b === undefined) return;
      list[position] = b;
      list[position + delta] = a;
    });
  }

  get canAddWorkout(): boolean {
    return this.data.program.workouts.length < LIMITS.workouts;
  }

  addWorkout(): void {
    if (!this.canAddWorkout) return;
    this.mutate((d) => {
      const used = new Set(d.program.workouts.map((w) => w.name));
      const name = [...WORKOUT_LETTERS].find((c) => !used.has(c)) ?? String(d.program.workouts.length + 1);
      d.program.workouts.push({ id: newId(), name, liftIds: [] });
    });
  }

  deleteWorkout(index: number): void {
    const count = this.data.program.workouts.length;
    if (count <= 1 || !isIndex(index, count)) return;
    this.mutate((d) => {
      d.program.workouts.splice(index, 1);
      if (index < d.program.nextIndex) d.program.nextIndex -= 1;
      if (d.program.nextIndex >= d.program.workouts.length) d.program.nextIndex = 0;
    });
  }

  setProgramName(name: string): void {
    this.mutate((d) => {
      d.program.name = name.slice(0, LIMITS.nameLength);
    });
  }

  toggleTrainingDay(day: number): void {
    if (!isIndex(day, 7)) return;
    this.mutate((d) => {
      const days = new Set(d.program.trainingDays);
      if (days.has(day)) days.delete(day);
      else days.add(day);
      d.program.trainingDays = [...days].sort((a, b) => a - b);
    });
  }

  /** Default program and starting weights again; history and body weight are kept. */
  resetProgram(): void {
    if (this.data.active) return;
    const fresh = defaultData(this.unit);
    this.mutate((d) => {
      // Reuse the ids of existing exercises with the same name so their history still lines up.
      const byName = new Map(d.lifts.map((l) => [l.name, l.id]));
      const idMap = new Map<string, string>();
      const resetLifts = fresh.lifts.map((l) => {
        const keep = byName.get(l.name);
        if (!keep) return l;
        idMap.set(l.id, keep);
        return { ...l, id: keep };
      });
      const resetIds = new Set(resetLifts.map((l) => l.id));
      // Exercises that aren't part of the default program stay available (with their history).
      d.lifts = [...resetLifts, ...d.lifts.filter((l) => !resetIds.has(l.id))];
      d.program = {
        ...fresh.program,
        workouts: fresh.program.workouts.map((w) => ({ ...w, liftIds: w.liftIds.map((id) => idMap.get(id) ?? id) })),
      };
    });
  }

  // ---------------------------------------------------------------- breaks

  applyBreakDeload(percent: number): void {
    this.mutate((d) => {
      d.lifts = d.lifts.map((l) => afterBreak(l, percent, d.settings.plates));
      d.breakPromptHandledFor = d.history.at(-1)?.id ?? null;
    });
  }

  dismissBreakPrompt(): void {
    this.mutate((d) => {
      d.breakPromptHandledFor = d.history.at(-1)?.id ?? null;
    });
  }

  // ---------------------------------------------------------------- body weight

  /** Logs a body weight; returns false (and changes nothing) when it's out of range. */
  logBodyWeight(weight: number): boolean {
    if (!(weight >= LIMITS.bodyWeight.min && weight <= LIMITS.bodyWeight.max)) return false;
    this.mutate((d) => {
      d.bodyWeights.push({ id: newId(), date: this.now(), weight: tidy(weight) });
      d.bodyWeights.sort((a, b) => a.date - b.date);
    });
    return true;
  }

  deleteBodyWeight(id: string): void {
    this.mutate((d) => {
      d.bodyWeights = d.bodyWeights.filter((b) => b.id !== id);
    });
  }

  // ---------------------------------------------------------------- settings

  updateSettings(change: Partial<Omit<Settings, 'unit'>>): void {
    this.mutate((d) => {
      const s = { ...d.settings, ...change };
      const rest = (v: number) => clampInt(v, LIMITS.restSeconds.min, LIMITS.restSeconds.max);
      s.restSuccess = rest(s.restSuccess);
      s.restFail = rest(s.restFail);
      s.restWarmup = rest(s.restWarmup);
      s.restReminder = clampInt(s.restReminder, LIMITS.restReminder.min, LIMITS.restReminder.max);
      s.plates = [...new Set(s.plates.map(tidy))]
        .filter((p) => p >= LIMITS.plate.min && p <= LIMITS.plate.max)
        .sort((a, b) => b - a)
        .slice(0, LIMITS.plateSizes);
      d.settings = s;
    });
  }

  /**
   * Switches kg ↔ lb. Program weights are rounded to what the new unit's standard plates can
   * load; history and body weight are converted exactly (and rounded only for display).
   */
  changeUnit(to: WeightUnit): void {
    const from = this.unit;
    if (from === to) return;
    const [a, b] = [UNITS[from], UNITS[to]];
    const step = loadingStep(b.defaultPlates);
    const conv = (w: number) => Math.min(LIMITS.weight.max, convert(w, from, to));
    const loadable = (w: number) => roundNearest(conv(w), step);
    const same = (x: number, y: number) => Math.abs(x - y) < 0.01;
    const oldWeights = new Map(this.data.lifts.map((l) => [l.id, l.weight]));
    // Switching straight back restores what was there (135 lb → 60 kg → 135 lb, not 130) for lifts not changed since.
    const undo = this.lastUnitSwitch?.to === from ? this.lastUnitSwitch : null;
    const sameLoad = (x: LiftLoad, y: LiftLoad) =>
      same(x.weight, y.weight) && same(x.barWeight, y.barWeight) && same(x.increment, y.increment);
    const before = this.data;
    this.mutate((d) => {
      d.lifts = d.lifts.map((l) => {
        const back = undo?.lifts.get(l.id);
        if (back && sameLoad(l, back.after)) return { ...l, ...back.before };
        const barWeight = same(l.barWeight, a.defaultBar) ? b.defaultBar : loadable(l.barWeight);
        const increment = same(l.increment, a.smallIncrement)
          ? b.smallIncrement
          : same(l.increment, a.largeIncrement)
            ? b.largeIncrement
            : l.increment > 0
              ? Math.max(step, loadable(l.increment))
              : 0;
        return { ...l, barWeight, increment, weight: l.weight > 0 ? Math.max(barWeight, loadable(l.weight)) : 0 };
      });
      for (const s of d.history) {
        for (const e of s.lifts) {
          e.weight = precise(conv(e.weight));
          if (e.setWeights) e.setWeights = e.setWeights.map((w) => (w === null ? null : precise(conv(w))));
        }
        s.outcome = s.outcome?.map((o) => ({ ...o, outcome: convertOutcome(o.outcome, conv, step) })) ?? null;
      }
      // Today's weights follow the program's, unless they were changed for this workout.
      for (const e of d.active?.lifts ?? []) {
        const lift = d.lifts.find((l) => l.id === e.liftId);
        e.weight = lift && same(e.weight, oldWeights.get(e.liftId) ?? Number.NaN) ? lift.weight : loadable(e.weight);
        if (e.setWeights) {
          const setWeights = normalizeSetWeights({
            ...e,
            setWeights: e.setWeights.map((w) => (w === null ? null : loadable(w))),
          });
          if (setWeights) e.setWeights = setWeights;
          else delete e.setWeights;
        }
      }
      for (const bw of d.bodyWeights) bw.weight = clamp(precise(conv(bw.weight)), LIMITS.bodyWeight.min, LIMITS.bodyWeight.max);
      const platesBack = undo && undo.plates.after.join() === d.settings.plates.join() ? undo.plates.before : null;
      d.settings.plates = [...(platesBack ?? b.defaultPlates)];
      d.settings.unit = to;
    });
    const load = ({ weight, barWeight, increment }: Lift): LiftLoad => ({ weight, barWeight, increment });
    this.lastUnitSwitch = {
      to,
      lifts: new Map(
        before.lifts.flatMap((l) => {
          const now = this.lift(l.id);
          return now ? [[l.id, { before: load(l), after: load(now) }] as const] : [];
        }),
      ),
      plates: { before: [...before.settings.plates], after: [...this.data.settings.plates] },
    };
  }

  markExported(): void {
    this.mutate((d) => {
      d.settings.lastExportAt = this.now();
    });
  }

  // ---------------------------------------------------------------- backups and restore

  async listBackups(): Promise<BackupInfo[]> {
    await this.backingUp;
    return this.repository.listBackups();
  }

  /** Replaces all data with `incoming`, keeping a copy of the current data first. Rejects if it can't be saved. */
  async restore(incoming: AppData): Promise<void> {
    await this.persist();
    await this.repository.saveRestorePoint(this.data, this.now());
    const previous = this.data;
    this.data = validateData({ ...incoming, active: null });
    this.workoutOpen = false;
    this.summary = null;
    this.dirty = true;
    this.emit();
    try {
      await this.persist();
    } catch (err) {
      // Save the previous data again, so a copy that did get the restored data isn't loaded next time.
      this.data = previous;
      this.dirty = true;
      this.emit();
      this.scheduleSave();
      throw err;
    }
  }

  async restoreBackup(key: string): Promise<boolean> {
    const data = await this.repository.readBackup(key);
    if (!data) return false;
    await this.restore(data);
    return true;
  }
}

/** Copies `from`'s rest overrides onto `to` (clamped), removing any that `from` doesn't have. */
function setRestOverrides(to: Lift, from: Pick<Lift, 'restSuccess' | 'restFail'>): void {
  for (const key of ['restSuccess', 'restFail'] as const) {
    const v = from[key];
    if (v === undefined || !Number.isFinite(v)) delete to[key];
    else to[key] = clampInt(v, LIMITS.restSeconds.min, LIMITS.restSeconds.max);
  }
}

/** The saved copy of `lift`, adding it to the exercise list when it's new. */
function saveLift(d: AppData, lift: Lift): Lift {
  const existing = d.lifts.find((l) => l.id === lift.id);
  if (existing) return existing;
  const copy = structuredClone(lift);
  d.lifts.push(copy);
  return copy;
}

function isIndex(i: number, length: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < length;
}

function convertOutcome(o: Outcome, conv: (w: number) => number, step: number): Outcome {
  switch (o.kind) {
    case 'increased':
      return { ...o, from: precise(conv(o.from)), to: precise(conv(o.to)) };
    case 'held':
    case 'missed':
      return { ...o, weight: precise(conv(o.weight)) };
    case 'deloaded':
      return { ...o, from: precise(conv(o.from)), to: precise(conv(o.to)), increment: precise(conv(o.increment)), step };
    case 'skipped':
    case 'note':
      return o;
  }
}
