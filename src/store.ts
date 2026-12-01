// App state and every action that changes it. Screens read `store.data` and call
// these methods; each change is saved shortly after, and at once when the app is hidden.

import type { AppData, Lift, Session, SessionLift, WeightUnit } from './model';
import { UNITS, defaultData, newId, workoutTitle } from './model';
import * as E from './engine';
import { Storage } from './storage';

export interface BreakInfo {
  daysOff: number;
  percent: number;
}

type Listener = () => void;

export class Store {
  data: AppData;
  notice: string | null;
  workoutOpen = false;

  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private dirty = false;

  constructor(readonly storage: Storage, data: AppData, notice: string | null = null,
              readonly now: () => number = Date.now, private readonly saveDelay = 200) {
    this.data = data;
    this.notice = notice;
  }

  static async open(storage: Storage, now: () => number = Date.now): Promise<Store> {
    const loaded = await storage.load();
    const store = new Store(storage, loaded.data ?? defaultData(), loaded.problem, now);
    if (!loaded.data) {
      store.dirty = true;
      await store.flush();
    }
    if (!(await storage.available())) {
      store.notice = 'This browser is limiting storage (private browsing?). Fivefold will keep a single copy of your data; export a backup regularly.';
    }
    return store;
  }

  // ---------------------------------------------------------------- plumbing

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  /** Applies a change to a copy of the data, publishes it and schedules a save. */
  mutate(change: (d: AppData) => void): void {
    const next = structuredClone(this.data);
    change(next);
    this.data = next;
    this.dirty = true;
    this.emit();
    this.scheduleSave();
  }

  setNotice(notice: string | null) {
    this.notice = notice;
    this.emit();
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), this.saveDelay);
  }

  /** Saves now if anything changed. Safe to call often. */
  flush(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.dirty) return this.saving;
    this.dirty = false;
    const snapshot = this.data;
    this.saving = this.saving
      .then(async () => {
        await this.storage.save(snapshot);
        // A failed daily backup must not be reported as a failed save.
        await this.storage.makeDailyBackupIfNeeded(snapshot, this.now()).catch(() => undefined);
      })
      .catch((err: unknown) => {
        this.dirty = true;
        this.setNotice(`Fivefold couldn't save your latest change (${err instanceof Error ? err.message : 'unknown error'}). Free up space on your iPhone, then reopen the app.`);
      });
    return this.saving;
  }

  // ---------------------------------------------------------------- lookups

  get unit(): WeightUnit {
    return this.data.settings.unit;
  }

  lift(id: string): Lift | undefined {
    return this.data.lifts.find((l) => l.id === id);
  }

  upcoming(count = 4): E.Upcoming[] {
    const list = E.project(this.data.lifts, this.data.program, count);
    const today = new Date(this.now());
    const trainedToday = this.data.history.some((s) => E.daysBetween(new Date(s.startedAt), today) === 0);
    const dates = E.trainingDates(today, this.data.program.trainingDays, list.length, !trainedToday);
    return list.map((u, i) => ({ ...u, date: dates[i] ?? null }));
  }

  /** The last logged entry for a lift. */
  lastEntry(liftId: string): SessionLift | undefined {
    for (let i = this.data.history.length - 1; i >= 0; i--) {
      const e = this.data.history[i]!.lifts.find((l) => l.liftId === liftId && E.wasAttempted(l));
      if (e) return e;
    }
    return undefined;
  }

  /** Every logged entry for a lift, oldest first. */
  entries(liftId: string): { date: number; entry: SessionLift }[] {
    const out: { date: number; entry: SessionLift }[] = [];
    for (const s of this.data.history) {
      for (const l of s.lifts) if (l.liftId === liftId && E.wasAttempted(l)) out.push({ date: s.startedAt, entry: l });
    }
    return out;
  }

  get breakInfo(): BreakInfo | null {
    const last = this.data.history[this.data.history.length - 1];
    if (this.data.active || !last || this.data.breakPromptHandledFor === last.id) return null;
    const daysOff = E.daysBetween(new Date(last.finishedAt ?? last.startedAt), new Date(this.now()));
    const percent = E.breakDeloadPercent(daysOff);
    return percent > 0 ? { daysOff, percent } : null;
  }

  get needsExportReminder(): boolean {
    const last = this.data.settings.lastExportAt;
    return this.data.history.length >= 3 && (last === null || this.now() - last > 14 * 86_400_000);
  }

  // ---------------------------------------------------------------- lifts

  updateLift(updated: Lift): void {
    this.mutate((d) => {
      const i = d.lifts.findIndex((l) => l.id === updated.id);
      if (i < 0) return;
      const old = d.lifts[i]!;
      const lift: Lift = {
        ...updated,
        name: updated.name.trim().slice(0, 80) || old.name,
        sets: clampInt(updated.sets, 1, 20),
        reps: clampInt(updated.reps, 1, 50),
        weight: Math.max(0, E.tidy(updated.weight)),
        barWeight: Math.max(0, E.tidy(updated.barWeight)),
        increment: Math.max(0, E.tidy(updated.increment)),
        incrementEvery: clampInt(updated.incrementEvery, 1, 10),
        deloadAfter: clampInt(updated.deloadAfter, 0, 10),
        deloadPercent: Math.min(90, Math.max(0, updated.deloadPercent)),
      };
      d.lifts[i] = lift;
      // Keep an open workout in step with edits to this exercise.
      for (const e of d.active?.lifts ?? []) {
        if (e.liftId !== lift.id) continue;
        if (lift.weight !== old.weight) e.weight = lift.weight;
        if (lift.reps !== old.reps) e.targetReps = lift.reps;
        if (lift.name !== old.name) e.name = lift.name;
        if (lift.sets !== old.sets) {
          e.sets = lift.sets > e.sets.length
            ? [...e.sets, ...Array<number | null>(lift.sets - e.sets.length).fill(null)]
            : e.sets.slice(0, lift.sets);
        }
      }
    });
  }

  // ---------------------------------------------------------------- workout flow

  setNextWorkout(index: number) {
    if (index < 0 || index >= this.data.program.workouts.length) return;
    this.mutate((d) => { d.program.nextIndex = index; });
  }

  startWorkout(): void {
    if (!this.data.active) {
      const { workouts, nextIndex } = this.data.program;
      const workout = workouts[Math.min(Math.max(0, nextIndex), workouts.length - 1)];
      if (!workout) return;
      const lifts: SessionLift[] = workout.liftIds
        .map((id) => this.lift(id))
        .filter((l): l is Lift => !!l)
        .map((l) => ({
          id: newId(), liftId: l.id, name: l.name, weight: l.weight, targetReps: l.reps,
          sets: Array<number | null>(l.sets).fill(null), warmupsDone: [],
        }));
      const session: Session = {
        id: newId(), workoutId: workout.id, workoutName: workoutTitle(workout), startedAt: this.now(),
        finishedAt: null, lifts, note: '', rest: null, outcome: null,
      };
      this.mutate((d) => { d.active = session; });
    }
    this.workoutOpen = true;
    this.emit();
  }

  closeWorkout() {
    this.workoutOpen = false;
    this.emit();
    void this.flush();
  }

  tapSet(entry: number, set: number): void {
    const s = this.data.active;
    const e = s?.lifts[entry];
    if (!s || !e || set < 0 || set >= e.sets.length) return;
    this.mutate((d) => {
      const session = d.active!;
      const lift = session.lifts[entry]!;
      const previous = lift.sets[set] ?? null;
      const reps = E.nextReps(previous, lift.targetReps);
      lift.sets[set] = reps;
      if (reps === null) {
        session.rest = null;
        return;
      }
      const allLogged = session.lifts.every((l) => l.sets.every((r) => r !== null));
      if (allLogged) {
        session.rest = null;
      } else {
        const full = reps >= lift.targetReps;
        // Taking a rep off a set just logged corrects it: keep the clock running, just lengthen the rest.
        const correcting = previous !== null && session.rest !== null;
        session.rest = {
          startedAt: correcting ? session.rest!.startedAt : this.now(),
          duration: full ? d.settings.restSuccess : d.settings.restFail,
          label: full ? 'Rest' : 'Longer rest',
        };
      }
    });
  }

  toggleWarmup(entry: number, index: number, total: number): void {
    if (!this.data.active?.lifts[entry]) return;
    this.mutate((d) => {
      const session = d.active!;
      const lift = session.lifts[entry]!;
      const doneSet = new Set(lift.warmupsDone);
      if (doneSet.has(index)) doneSet.delete(index);
      else doneSet.add(index);
      lift.warmupsDone = [...doneSet].sort((a, b) => a - b);
      const finished = total > 0 && Array.from({ length: total }, (_, i) => i).every((i) => doneSet.has(i));
      if (finished && doneSet.has(index)) {
        session.rest = { startedAt: this.now(), duration: d.settings.restWarmup, label: 'Warmup rest' };
      }
    });
  }

  stopRest() {
    if (!this.data.active?.rest) return;
    this.mutate((d) => { d.active!.rest = null; });
  }

  extendRest(seconds = 30) {
    if (!this.data.active?.rest) return;
    this.mutate((d) => { d.active!.rest!.duration = Math.min(3600, d.active!.rest!.duration + seconds); });
  }

  setNote(note: string) {
    if (!this.data.active) return;
    this.mutate((d) => { d.active!.note = note.slice(0, 2000); });
  }

  /** Ends the workout, applies progression and returns plain-language results. */
  finishWorkout(): string[] {
    const active = this.data.active;
    if (!active) return [];
    const unit = this.unit;
    const lines: string[] = [];
    this.mutate((d) => {
      const session = d.active!;
      session.finishedAt = this.now();
      session.rest = null;
      const step = E.loadingStep(d.settings.plates);
      const handled = new Set<string>();
      for (const entry of session.lifts) {
        if (handled.has(entry.liftId)) continue;
        handled.add(entry.liftId);
        const i = d.lifts.findIndex((l) => l.id === entry.liftId);
        if (i < 0) continue;
        const { lift, outcome } = E.applyResult(entry, d.lifts[i]!, d.settings.plates);
        d.lifts[i] = lift;
        lines.push(describeOutcome(entry.name, outcome, lift, unit, step));
      }
      session.outcome = lines;
      d.history.push(session);
      const index = d.program.workouts.findIndex((w) => w.id === session.workoutId);
      if (index >= 0) d.program.nextIndex = (index + 1) % d.program.workouts.length;
      d.active = null;
    });
    void this.flush();
    return lines;
  }

  discardWorkout() {
    this.mutate((d) => { d.active = null; });
    this.workoutOpen = false;
    this.emit();
    void this.flush();
  }

  // ---------------------------------------------------------------- history

  updateSession(updated: Session) {
    this.mutate((d) => {
      const i = d.history.findIndex((s) => s.id === updated.id);
      if (i >= 0) d.history[i] = updated;
    });
  }

  deleteSession(id: string) {
    this.mutate((d) => { d.history = d.history.filter((s) => s.id !== id); });
  }

  // ---------------------------------------------------------------- program

  addLift(lift: Lift, workoutIndex: number) {
    this.mutate((d) => {
      const w = d.program.workouts[workoutIndex];
      if (!w) return;
      if (!d.lifts.some((l) => l.id === lift.id)) d.lifts.push(lift);
      w.liftIds.push(lift.id);
    });
  }

  removeLift(workoutIndex: number, position: number) {
    this.mutate((d) => { d.program.workouts[workoutIndex]?.liftIds.splice(position, 1); });
  }

  moveLift(workoutIndex: number, position: number, delta: -1 | 1) {
    this.mutate((d) => {
      const ids = d.program.workouts[workoutIndex]?.liftIds;
      const target = position + delta;
      if (!ids || target < 0 || target >= ids.length) return;
      [ids[position], ids[target]] = [ids[target]!, ids[position]!];
    });
  }

  addWorkout() {
    if (this.data.program.workouts.length >= MAX_WORKOUTS) return;
    this.mutate((d) => {
      const used = new Set(d.program.workouts.map((w) => w.name));
      const name = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((c) => !used.has(c)) ?? String(d.program.workouts.length + 1);
      d.program.workouts.push({ id: newId(), name, liftIds: [] });
    });
  }

  deleteWorkout(index: number) {
    if (this.data.program.workouts.length <= 1) return;
    this.mutate((d) => {
      d.program.workouts.splice(index, 1);
      if (index < d.program.nextIndex) d.program.nextIndex -= 1;
      if (d.program.nextIndex >= d.program.workouts.length) d.program.nextIndex = 0;
    });
  }

  setProgramName(name: string) {
    this.mutate((d) => { d.program.name = name.slice(0, 80); });
  }

  toggleTrainingDay(day: number) {
    this.mutate((d) => {
      const days = new Set(d.program.trainingDays);
      if (days.has(day)) days.delete(day);
      else days.add(day);
      d.program.trainingDays = [...days].sort((a, b) => a - b);
    });
  }

  /** Default program and starting weights again; history and body weight are kept. */
  resetProgram() {
    if (this.data.active) return;
    const fresh = defaultData(this.unit);
    this.mutate((d) => {
      // Reuse the ids of existing exercises with the same name so their history still lines up.
      const byName = new Map(d.lifts.map((l) => [l.name, l.id]));
      const idMap = new Map<string, string>();
      const resetLifts = fresh.lifts.map((l) => {
        const keep = byName.get(l.name);
        if (keep) idMap.set(l.id, keep);
        return keep ? { ...l, id: keep } : l;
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

  applyBreakDeload(percent: number) {
    this.mutate((d) => {
      d.lifts = d.lifts.map((l) => E.reduced(l, percent, d.settings.plates));
      d.breakPromptHandledFor = d.history[d.history.length - 1]?.id ?? null;
    });
  }

  dismissBreakPrompt() {
    this.mutate((d) => { d.breakPromptHandledFor = d.history[d.history.length - 1]?.id ?? null; });
  }

  // ---------------------------------------------------------------- body weight

  logBodyWeight(weight: number) {
    if (!(weight > 0 && weight < 2000)) return;
    this.mutate((d) => {
      d.bodyWeights.push({ id: newId(), date: this.now(), weight: E.tidy(weight) });
      d.bodyWeights.sort((a, b) => a.date - b.date);
    });
  }

  deleteBodyWeight(id: string) {
    this.mutate((d) => { d.bodyWeights = d.bodyWeights.filter((b) => b.id !== id); });
  }

  // ---------------------------------------------------------------- settings

  updateSettings(change: Partial<AppData['settings']>) {
    this.mutate((d) => { Object.assign(d.settings, change); });
  }

  changeUnit(to: WeightUnit) {
    const from = this.unit;
    if (from === to) return;
    const step = E.loadingStep(UNITS[to].defaultPlates);
    const conv = (w: number) => E.convert(w, from, to);
    const same = (a: number, b: number) => Math.abs(a - b) < 0.01;
    this.mutate((d) => {
      d.lifts = d.lifts.map((l) => {
        const barWeight = same(l.barWeight, UNITS[from].defaultBar) ? UNITS[to].defaultBar : E.roundNearest(conv(l.barWeight), step);
        const increment = same(l.increment, UNITS[from].smallIncrement) ? UNITS[to].smallIncrement
          : same(l.increment, UNITS[from].largeIncrement) ? UNITS[to].largeIncrement
          : l.increment > 0 ? Math.max(step, E.roundNearest(conv(l.increment), step)) : 0;
        return { ...l, barWeight, increment, weight: Math.max(barWeight, E.roundNearest(conv(l.weight), step)) };
      });
      const fine = to === 'lb' ? 0.5 : 0.25;
      for (const s of d.history) for (const e of s.lifts) e.weight = E.roundNearest(conv(e.weight), fine);
      for (const e of d.active?.lifts ?? []) e.weight = E.roundNearest(conv(e.weight), step);
      for (const b of d.bodyWeights) b.weight = E.roundNearest(conv(b.weight), 0.1);
      d.settings.plates = [...UNITS[to].defaultPlates];
      d.settings.unit = to;
    });
  }

  markExported() {
    this.updateSettings({ lastExportAt: this.now() });
  }

  // ---------------------------------------------------------------- restore

  async restore(data: AppData): Promise<void> {
    await this.flush();
    await this.storage.savePreRestoreCopy(this.data, this.now());
    this.data = data;
    this.workoutOpen = false;
    this.dirty = true;
    this.emit();
    await this.flush();
  }
}

export const MAX_WORKOUTS = 26;

function clampInt(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));
}

export function describeOutcome(name: string, outcome: E.Outcome, lift: Lift, unit: WeightUnit, step: number): string {
  switch (outcome.kind) {
    case 'increased':
      return `${name}: ${E.clean(outcome.from)} → ${E.clean(outcome.to)} ${unit} next time.`;
    case 'held': {
      const left = Math.max(1, lift.incrementEvery - lift.successStreak);
      return `${name}: done at ${E.clean(outcome.weight)} ${unit}. ${left} more good workout${left === 1 ? '' : 's'} before it goes up.`;
    }
    case 'missed':
      return outcome.limit > 0
        ? `${name}: ${E.clean(outcome.weight)} ${unit} again next time (miss ${outcome.streak} of ${outcome.limit} before a deload).`
        : `${name}: ${E.clean(outcome.weight)} ${unit} again next time.`;
    case 'deloaded': {
      let line = `${name}: missed ${lift.deloadAfter} times in a row, so it drops ${E.clean(outcome.from)} → ${E.clean(outcome.to)} ${unit} to build back up.`;
      if (lift.deloads >= 2) line += ' This lift has stalled more than once: try smaller increments, or 3 sets of 5 instead of 5.';
      else if (lift.increment > step + E.EPSILON) line += ` Tip: adding ${E.clean(step)} ${unit} at a time instead of ${E.clean(lift.increment)} can keep you progressing longer.`;
      else line += ' Tip: rest the full 5 minutes before hard sets, sleep and eat enough, and check your form on the Form tab.';
      return line;
    }
    case 'skipped':
      return `${name}: skipped, no change.`;
  }
}
