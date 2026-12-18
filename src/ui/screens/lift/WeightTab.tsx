import { useStore } from '../../../app/context';
import { WARMUP_LABELS } from '../../../content/coaching';
import { LIMITS } from '../../../domain/limits';
import type { Lift, WarmupStyle } from '../../../domain/types';
import { formatWeight, mmss, plural } from '../../../lib/format';
import { clean, tidy } from '../../../lib/numbers';
import { NumberField, NumberRow, Stepper, StepperRow } from '../../components/controls';
import { useDialog } from '../../components/Dialog';
import { ActionRow, Card, Footnote, SectionTitle } from '../../components/layout';
import { PlateBar } from '../../components/PlateBar';
import { REST_RANGES, REST_STEP } from '../settings/SettingsScreen';

const WARMUP_STYLES = Object.keys(WARMUP_LABELS) as WarmupStyle[];

export function WeightTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const { unit, plates } = store.settings;
  const step = lift.increment > 0 ? lift.increment : store.loadingStep;
  const set = (change: Partial<Lift>) => store.updateLift({ ...lift, ...change });
  const setWeight = (w: number) => set({ weight: Math.max(lift.barWeight, tidy(w)) });
  const today = store.data.active?.lifts.find((e) => e.liftId === lift.id);
  const loggedToday = today ? today.sets.filter((r) => r !== null).length : 0;

  return (
    <>
      <Card>
        <div class="center muted small">{today ? "Today's weight" : 'Next workout'}</div>
        <div class="big-weight">
          <button
            type="button"
            class="round-btn"
            aria-label={`Lower weight by ${formatWeight(step, unit)}`}
            onClick={() => setWeight(lift.weight - step)}
            disabled={lift.weight - step < lift.barWeight}
          >
            −
          </button>
          <NumberField
            value={lift.weight}
            label={`${lift.name} weight`}
            class="field big"
            min={LIMITS.weight.min}
            max={LIMITS.weight.max}
            onCommit={setWeight}
          />
          <button
            type="button"
            class="round-btn"
            aria-label={`Raise weight by ${formatWeight(step, unit)}`}
            onClick={() => setWeight(lift.weight + step)}
          >
            +
          </button>
        </div>
        <div class="center muted small spaced">
          {lift.sets} × {lift.reps} · {unit}
        </div>
        <PlateBar total={lift.weight} bar={lift.barWeight} plates={plates} unit={unit} />
        {today && (
          <p class="tiny muted center note">
            Changes here apply to today's workout too.
            {loggedToday > 0 && ` The ${plural(loggedToday, 'set')} you've logged will be saved at the new weight.`}
          </p>
        )}
        <StreakNote lift={lift} />
      </Card>

      <SectionTitle>Sets and reps</SectionTitle>
      <div class="list">
        <StepperRow
          label="Sets"
          value={lift.sets}
          min={LIMITS.sets.min}
          max={LIMITS.sets.max}
          onChange={(v) => set({ sets: v })}
        />
        <StepperRow
          label="Reps"
          value={lift.reps}
          min={LIMITS.reps.min}
          max={LIMITS.reps.max}
          onChange={(v) => set({ reps: v })}
        />
      </div>

      <SectionTitle>Progression</SectionTitle>
      <div class="list">
        <NumberRow
          label="Increment"
          value={lift.increment}
          unit={unit}
          max={LIMITS.weight.max}
          onCommit={(v) => set({ increment: v })}
        />
        <StepperRow
          label="Good workouts needed"
          value={lift.incrementEvery}
          min={LIMITS.incrementEvery.min}
          max={LIMITS.incrementEvery.max}
          onChange={(v) => set({ incrementEvery: v })}
        />
        <StepperRow
          label="Deload after"
          value={lift.deloadAfter}
          min={LIMITS.deloadAfter.min}
          max={LIMITS.deloadAfter.max}
          display={lift.deloadAfter === 0 ? 'Never' : `${lift.deloadAfter} misses`}
          onChange={(v) => set({ deloadAfter: v })}
        />
        <StepperRow
          label="Deload by"
          value={lift.deloadPercent}
          min={LIMITS.deloadPercent.min}
          max={LIMITS.deloadPercent.max}
          step={5}
          display={`${clean(lift.deloadPercent)}%`}
          onChange={(v) => set({ deloadPercent: v })}
        />
      </div>
      <Footnote>
        Finish every rep and the weight goes up next time. Miss reps and you repeat the weight. Miss
        {lift.deloadAfter > 0 ? ` ${lift.deloadAfter} times in a row` : ' repeatedly'} and the weight drops so you can build back
        up with good form.
      </Footnote>

      <SectionTitle>Equipment</SectionTitle>
      <div class="list">
        <NumberRow
          label="Bar weight"
          value={lift.barWeight}
          unit={unit}
          max={LIMITS.weight.max}
          onCommit={(v) => set({ barWeight: v })}
        />
        <label class="row">
          <span class="grow">Warmup</span>
          <select
            class="field wide"
            value={lift.warmupStyle}
            onChange={(e) => set({ warmupStyle: e.currentTarget.value as WarmupStyle })}
          >
            {WARMUP_STYLES.map((k) => (
              <option key={k} value={k}>
                {WARMUP_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Footnote>"{WARMUP_LABELS.fromFloor}" suits deadlifts and rows, where an empty bar sits too low.</Footnote>

      <RestSection lift={lift} />
    </>
  );
}

/** This exercise's own rest times, or the Settings defaults. */
function RestSection({ lift }: { lift: Lift }) {
  const store = useStore();
  const dialog = useDialog();
  const { settings } = store;
  const set = (change: Partial<Lift>) => store.updateLift({ ...lift, ...change });
  const custom = lift.restSuccess !== undefined || lift.restFail !== undefined;
  const others = store.data.lifts.length - 1;

  const applyToAll = async () => {
    const ok = await dialog.confirm({
      title: 'Use these rest times for every exercise?',
      message: custom
        ? `All ${plural(others + 1, 'exercise')} will rest ${mmss(lift.restSuccess ?? settings.restSuccess)} after a good set and ${mmss(lift.restFail ?? settings.restFail)} after a missed set.`
        : 'Every exercise will go back to the default rest times from Settings.',
      confirm: 'Apply to all',
    });
    if (ok) store.applyRestToAllLifts(lift.id);
  };

  return (
    <>
      <SectionTitle>Rest</SectionTitle>
      <div class="list">
        <RestRow
          label="After a good set"
          spoken="Rest after a good set"
          value={lift.restSuccess}
          fallback={settings.restSuccess}
          range={REST_RANGES.restSuccess}
          onChange={(v) => set({ restSuccess: v })}
        />
        <RestRow
          label="After a missed set"
          spoken="Rest after a missed set"
          value={lift.restFail}
          fallback={settings.restFail}
          range={REST_RANGES.restFail}
          onChange={(v) => set({ restFail: v })}
        />
        {others > 0 && <ActionRow label="Apply to all exercises" onClick={applyToAll} />}
      </div>
      <Footnote>Heavier lifts often need longer. Without a time of its own, an exercise uses the defaults in Settings.</Footnote>
    </>
  );
}

function RestRow({
  label,
  spoken,
  value,
  fallback,
  range,
  onChange,
}: {
  label: string;
  /** The full name for screen readers ("Rest after a good set"). */
  spoken: string;
  /** This exercise's own time, if it has one. */
  value: number | undefined;
  /** The Settings default. */
  fallback: number;
  range: { min: number; max: number };
  onChange: (v: number | undefined) => void;
}) {
  const shown = value ?? fallback;
  return (
    <div class="row rest-row">
      <span class="grow">
        {label}
        {value === undefined ? (
          <span class="row-sub">Default from Settings</span>
        ) : (
          <button type="button" class="row-sub link-sub" onClick={() => onChange(undefined)}>
            Use default ({mmss(fallback)})
          </button>
        )}
      </span>
      <span class={value === undefined ? 'value' : 'value custom'} aria-live="polite">
        {mmss(shown)}
      </span>
      <Stepper label={spoken} value={shown} min={range.min} max={range.max} step={REST_STEP} onChange={(v) => onChange(v)} />
    </div>
  );
}

function StreakNote({ lift }: { lift: Lift }) {
  if (lift.failStreak > 0) {
    return (
      <p class="tiny muted center note">
        Missed {plural(lift.failStreak, 'time')} in a row at this weight.
        {lift.deloadAfter > 0 && ` After ${lift.deloadAfter}, it drops ${clean(lift.deloadPercent)}%.`}
      </p>
    );
  }
  if (lift.successStreak > 0) {
    return (
      <p class="tiny muted center note">
        {lift.successStreak} of {lift.incrementEvery} good workouts toward the next increase.
      </p>
    );
  }
  return null;
}
