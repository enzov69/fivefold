/** Wording for the finished-workout summary and the text it shares. */

import type { LiftChange, LiftRecord, WorkoutSummary } from '../domain/stats';
import type { Session, WeightUnit } from '../domain/types';
import { displayNumber, formatDuration, formatWeight, shortDay } from '../lib/format';

export const CHANGE_LABEL: Record<LiftChange['direction'], string> = { up: 'Up', same: 'Same', down: 'Down' };

/** "12,350 kg" */
export const formatVolume = (volume: number, unit: WeightUnit): string => `${Math.round(volume).toLocaleString()} ${unit}`;

/** "60 → 62.5 kg", "60 kg", or "Not done · 60 kg". */
export function describeChange(c: LiftChange, unit: WeightUnit): string {
  if (c.skipped) return `Not done · ${formatWeight(c.from, unit)}`;
  if (c.direction === 'same') return formatWeight(c.to, unit);
  return `${displayNumber(c.from)} → ${formatWeight(c.to, unit)}`;
}

/** "Heaviest full set: 62.5 kg" and/or "Best est. 1RM: 79 kg". */
export function describeRecord(r: LiftRecord, unit: WeightUnit): string {
  const parts: string[] = [];
  if (r.weight !== null) parts.push(`heaviest full set ${formatWeight(r.weight, unit)}`);
  if (r.oneRepMax !== null) parts.push(`best est. 1RM ${formatWeight(Math.round(r.oneRepMax), unit)}`);
  return `${r.name}: ${parts.join(', ')}`;
}

/** Plain text for sharing. No personal data beyond what's on the screen. */
export function summaryText(session: Session, s: WorkoutSummary, unit: WeightUnit): string {
  const lines = [
    `Fivefold · Workout #${s.number} (${session.workoutName}) · ${shortDay(session.startedAt)}`,
    `${formatDuration(s.durationMs)} · ${s.setsDone} sets · ${formatVolume(s.volume, unit)} lifted`,
    '',
  ];
  const recordIds = new Set(s.records.map((r) => r.liftId));
  for (const c of s.changes) {
    const next = c.skipped
      ? 'not done'
      : c.direction === 'same'
        ? `stays at ${formatWeight(c.to, unit)}`
        : `${describeChange(c, unit)} next time`;
    lines.push(`${c.name}: ${next}${recordIds.has(c.liftId) ? ' ★' : ''}`);
  }
  if (s.records.length > 0) {
    lines.push('', '★ New personal records');
    for (const r of s.records) lines.push(`  ${describeRecord(r, unit)}`);
  }
  return lines.join('\n');
}
