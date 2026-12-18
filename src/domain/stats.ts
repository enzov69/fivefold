import { EPSILON, tidy } from '../lib/numbers';
import { isSuccess, loggedSets, totalReps, wasAttempted } from './progression';
import { entryVolume, setWeightOf } from './sets';
import type { LiftOutcome, Session, SessionLift } from './types';

/** Estimated one-rep max (Epley formula). A guide for charts, not a target. */
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weight;
  return tidy(weight * (1 + reps / 30));
}

const SECONDS_PER_SET = 45;
const WARMUP_SECONDS = 300;

/** Rough workout length in minutes, rounded up to 5. */
export function estimatedMinutes(totalSets: number, restSeconds: number, warmups: boolean): number {
  if (totalSets <= 0) return 0;
  const seconds = totalSets * SECONDS_PER_SET + (totalSets - 1) * restSeconds + (warmups ? WARMUP_SECONDS : 0);
  return Math.ceil(seconds / 60 / 5) * 5;
}

// ---------------------------------------------------------------- per-workout stats and records

/** Best 1-rep-max estimate over an entry's sets, each at its own weight. */
export function bestOneRepMax(entry: SessionLift): number {
  let best = 0;
  entry.sets.forEach((reps, i) => {
    if (reps !== null) best = Math.max(best, estimatedOneRepMax(setWeightOf(entry, i), reps));
  });
  return best;
}

/** Heaviest weight lifted for at least the target reps; 0 when no set made it. */
export function heaviestFullSet(entry: SessionLift): number {
  let best = 0;
  entry.sets.forEach((reps, i) => {
    if (reps !== null && reps >= entry.targetReps) best = Math.max(best, setWeightOf(entry, i));
  });
  return best;
}

/** What a lift set a record for in one workout. */
export interface LiftRecord {
  liftId: string;
  name: string;
  /** New best 1-rep-max estimate, when it beat every earlier workout. */
  oneRepMax: number | null;
  /** New heaviest weight for the target reps, when it beat every earlier workout. */
  weight: number | null;
}

/**
 * Personal records per workout, keyed by session id. A record needs an earlier workout with
 * the same lift to beat, so the first time you do a lift doesn't count. `history` must be
 * oldest first (as stored).
 */
export function personalRecords(history: readonly Session[]): Map<string, LiftRecord[]> {
  const best = new Map<string, { oneRepMax: number; weight: number }>();
  const out = new Map<string, LiftRecord[]>();
  for (const session of history) {
    const records: LiftRecord[] = [];
    const seen = new Set<string>();
    for (const entry of session.lifts) {
      if (seen.has(entry.liftId) || !wasAttempted(entry)) continue;
      seen.add(entry.liftId);
      // Several entries of one lift in a workout count together.
      const same = session.lifts.filter((l) => l.liftId === entry.liftId);
      const oneRepMax = Math.max(...same.map(bestOneRepMax));
      const weight = Math.max(...same.map(heaviestFullSet));
      const prior = best.get(entry.liftId);
      if (prior) {
        const newMax = oneRepMax > prior.oneRepMax + EPSILON ? oneRepMax : null;
        const newWeight = weight > prior.weight + EPSILON ? weight : null;
        if (newMax !== null || newWeight !== null) {
          records.push({ liftId: entry.liftId, name: entry.name, oneRepMax: newMax, weight: newWeight });
        }
      }
      best.set(entry.liftId, {
        oneRepMax: Math.max(oneRepMax, prior?.oneRepMax ?? 0),
        weight: Math.max(weight, prior?.weight ?? 0),
      });
    }
    if (records.length > 0) out.set(session.id, records);
  }
  return out;
}

/** The weight change a workout made to one lift, for the summary. */
export interface LiftChange {
  liftId: string;
  name: string;
  from: number;
  to: number;
  direction: 'up' | 'same' | 'down';
  skipped: boolean;
}

export function liftChange({ liftId, name, outcome: o }: LiftOutcome, entry: SessionLift | undefined): LiftChange | null {
  const base = entry?.weight ?? 0;
  switch (o.kind) {
    case 'increased':
    case 'deloaded':
      return {
        liftId,
        name,
        from: o.from,
        to: o.to,
        direction: o.to > o.from ? 'up' : o.to < o.from ? 'down' : 'same',
        skipped: false,
      };
    case 'held':
    case 'missed':
      return { liftId, name, from: o.weight, to: o.weight, direction: 'same', skipped: false };
    case 'skipped':
      return { liftId, name, from: base, to: base, direction: 'same', skipped: true };
    case 'note':
      return null;
  }
}

export interface WorkoutSummary {
  /** 1 for the first workout ever logged. */
  number: number;
  durationMs: number;
  setsDone: number;
  /** Reps × weight over every logged set, in the data's unit. */
  volume: number;
  changes: LiftChange[];
  records: LiftRecord[];
}

/** Numbers for a finished workout's summary. `history` must include `session`. */
export function summarizeWorkout(session: Session, history: readonly Session[]): WorkoutSummary {
  const index = history.findIndex((s) => s.id === session.id);
  const changes = (session.outcome ?? [])
    .map((o) =>
      liftChange(
        o,
        session.lifts.find((l) => l.liftId === o.liftId),
      ),
    )
    .filter((c): c is LiftChange => c !== null);
  return {
    number: index >= 0 ? index + 1 : history.length + 1,
    durationMs: Math.max(0, (session.finishedAt ?? session.startedAt) - session.startedAt),
    setsDone: session.lifts.reduce((n, l) => n + loggedSets(l), 0),
    volume: tidy(session.lifts.reduce((v, l) => v + entryVolume(l), 0)),
    changes,
    records: personalRecords(index >= 0 ? history.slice(0, index + 1) : [...history, session]).get(session.id) ?? [],
  };
}

// ---------------------------------------------------------------- progress metrics

/** What a lift's progress chart shows. */
export type Metric = 'weight' | 'oneRepMax' | 'volume' | 'reps';
export const METRICS: readonly Metric[] = ['weight', 'oneRepMax', 'volume', 'reps'];

/** A value at a moment, for charts. */
export interface TimePoint {
  t: number;
  v: number;
}

/** One logged entry of a lift, as `liftEntries` returns them. */
interface DatedEntry {
  date: number;
  sessionId: string;
  entry: SessionLift;
}

/**
 * A lift's metric per workout, oldest first. Several entries of one lift in a workout count
 * together: the heaviest work weight and best 1RM estimate, the summed volume and reps.
 * Volume and the 1RM estimate use each set's own weight.
 */
export function metricSeries(entries: readonly DatedEntry[], metric: Metric): TimePoint[] {
  const out: TimePoint[] = [];
  let lastSession: string | null = null;
  for (const { date, sessionId, entry } of entries) {
    const v = metricValue(entry, metric);
    const prev = out.at(-1);
    if (prev && lastSession === sessionId) {
      prev.v = metric === 'volume' || metric === 'reps' ? tidy(prev.v + v) : Math.max(prev.v, v);
    } else {
      out.push({ t: date, v });
    }
    lastSession = sessionId;
  }
  return out;
}

export function metricValue(entry: SessionLift, metric: Metric): number {
  switch (metric) {
    case 'weight':
      return entry.weight;
    case 'oneRepMax':
      return bestOneRepMax(entry);
    case 'volume':
      return entryVolume(entry);
    case 'reps':
      return totalReps(entry);
  }
}

/**
 * Trailing moving average over `days` days: each point becomes the mean of every point in
 * the window that ends at it (so the first point is itself).
 */
export function movingAverage(points: readonly TimePoint[], days = 7): TimePoint[] {
  const span = days * 86_400_000;
  let start = 0;
  let sum = 0;
  return points.map((p, i) => {
    sum += p.v;
    while (start < i && (points[start]?.t ?? 0) <= p.t - span) {
      sum -= points[start]?.v ?? 0;
      start++;
    }
    return { t: p.t, v: tidy(sum / (i - start + 1)) };
  });
}

/** How a workout went, for calendar marks: every attempted lift succeeded, or something was missed. */
export function workoutResult(session: Session): 'success' | 'missed' | 'empty' {
  const attempted = session.lifts.filter(wasAttempted);
  if (attempted.length === 0) return 'empty';
  return attempted.every(isSuccess) ? 'success' : 'missed';
}
