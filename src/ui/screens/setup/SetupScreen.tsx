import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { loadLabel } from '../../../domain/plates';
import { barChoices, beginnerStart, SETUP_REPS, START_PERCENT, startFromSet, startFromWeight } from '../../../domain/setup';
import type { Lift, WeightUnit } from '../../../domain/types';
import { UNITS } from '../../../domain/units';
import { clean, parseNumber } from '../../../lib/numbers';
import type { SetupChoices } from '../../../state/store';
import { Segmented } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { Footnote, SectionTitle } from '../../components/layout';

type Step = 'units' | 'experience' | 'lifts' | 'confirm' | 'days';
type Experience = 'new' | 'experienced';
type Entry = 'set' | 'weight';

/** What's typed for one lift. The recent set and the typed start are kept apart so switching modes loses nothing. */
interface LiftInput {
  weight: string;
  reps: string;
  start: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const UNIT_OPTIONS = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
] as const;
const ENTRY_OPTIONS = [
  { value: 'set', label: 'From a recent set' },
  { value: 'weight', label: 'Type weights' },
] as const;

function barName(bar: number, unit: WeightUnit): string {
  const standard = UNITS[unit].defaultBar;
  if (bar === standard) return 'Standard barbell';
  return bar < standard / 1.5 ? 'Technique bar' : 'Lighter barbell';
}

/**
 * First-run setup: units and bar, experience, starting weights and training days. Every step
 * can be skipped; skipping keeps what was chosen so far and the defaults for the rest.
 */
export function SetupScreen() {
  const store = useStore();
  const lifts = store.programLifts;
  const [unit, setUnit] = useState<WeightUnit>(store.unit);
  const [bar, setBar] = useState<number>(UNITS[store.unit].defaultBar);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [entry, setEntry] = useState<Entry>('set');
  const [inputs, setInputs] = useState<Record<string, LiftInput>>({});
  const [days, setDays] = useState<number[]>(store.data.program.trainingDays);
  const [step, setStep] = useState<Step>('units');

  const steps: Step[] = ['units', 'experience', ...(experience === 'experienced' ? (['lifts'] as const) : []), 'confirm', 'days'];
  const index = steps.indexOf(step);
  const plates = unit === store.unit ? store.settings.plates : UNITS[unit].defaultPlates;

  const pickUnit = (u: WeightUnit) => {
    setUnit(u);
    setBar(UNITS[u].defaultBar);
    setInputs({}); // typed weights were in the other unit
  };

  /** The starting weight for a lift from what's been entered; `typed` says whether it came from the lifter. */
  const start = (lift: Lift): { weight: number; typed: boolean } => {
    const fallback = { weight: beginnerStart(lift, unit, bar), typed: false };
    if (experience !== 'experienced') return fallback;
    const input = inputs[lift.id];
    const w = parseNumber((entry === 'set' ? input?.weight : input?.start) ?? '');
    if (w === null) return fallback;
    const result =
      entry === 'set'
        ? startFromSet(w, Math.round(parseNumber(input?.reps ?? '') ?? 5), bar, plates)
        : startFromWeight(w, bar, plates);
    return result === null ? fallback : { weight: result, typed: true };
  };

  /** What's been chosen in the steps before `upTo`. */
  const choices = (upTo: number): SetupChoices => {
    const done = new Set(steps.slice(0, upTo));
    const out: SetupChoices = {};
    if (done.has('units')) Object.assign(out, { unit, barWeight: bar });
    // The weights count once they've been shown, so skipping from that screen keeps them.
    if (done.has('confirm') || steps[upTo] === 'confirm')
      out.weights = Object.fromEntries(lifts.map((l) => [l.id, start(l).weight]));
    if (done.has('days')) out.trainingDays = days;
    return out;
  };

  const next = () => {
    const following = steps[index + 1];
    if (following) setStep(following);
    else store.completeSetup(choices(steps.length));
  };
  const back = () => {
    const previous = steps[index - 1];
    if (previous) setStep(previous);
  };
  const skip = () => store.completeSetup(choices(index));

  const setInput = (id: string, field: keyof LiftInput, value: string) =>
    setInputs((all) => ({ ...all, [id]: { weight: '', reps: '5', start: '', ...all[id], [field]: value } }));

  return (
    <div class="screen modal layer-install setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <header class="setup-bar">
        <div class="setup-side">
          {index > 0 && (
            <button type="button" class="btn text back" onClick={back}>
              <Icon name="back" /> Back
            </button>
          )}
        </div>
        <div class="setup-dots" role="img" aria-label={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s} class={i === index ? 'dot on' : i < index ? 'dot done' : 'dot'} />
          ))}
        </div>
        <div class="setup-side end">
          <button type="button" class="btn text muted" onClick={skip}>
            Skip
          </button>
        </div>
      </header>

      <div class="screen-body setup-body" key={step}>
        {step === 'units' && (
          <>
            <h1 class="large-title" id="setup-title">
              Welcome to Fivefold
            </h1>
            <p class="setup-lead">
              A few quick questions so your first workout starts at the right weight. You can change any of this later.
            </p>
            <SectionTitle>Units</SectionTitle>
            <Segmented label="Units" options={UNIT_OPTIONS} value={unit} onChange={pickUnit} />
            <SectionTitle>Your barbell</SectionTitle>
            <div class="list" role="radiogroup" aria-label="Bar weight">
              {[...barChoices(unit)].reverse().map((b) => (
                <button type="button" key={b} class="row choice" role="radio" aria-checked={b === bar} onClick={() => setBar(b)}>
                  <span class="grow">
                    {clean(b)} {unit}
                    <span class="row-sub">{barName(b, unit)}</span>
                  </span>
                  {b === bar && <Icon name="check" size={20} />}
                </button>
              ))}
            </div>
            <Footnote>
              Most gym barbells weigh {clean(UNITS[unit].defaultBar)} {unit}. You can set a different bar for each exercise later.
            </Footnote>
          </>
        )}

        {step === 'experience' && (
          <>
            <h1 class="large-title" id="setup-title">
              Your experience
            </h1>
            <p class="setup-lead">This decides where your weights start. Either way they go up a little every workout.</p>
            <div class="setup-options">
              <button
                type="button"
                class="setup-option"
                aria-pressed={experience === 'new'}
                onClick={() => {
                  setExperience('new');
                  setStep('confirm');
                }}
              >
                <strong>New to barbell training</strong>
                <span>Start light, mostly with the empty bar, and learn the form while the weight climbs each session.</span>
              </button>
              <button
                type="button"
                class="setup-option"
                aria-pressed={experience === 'experienced'}
                onClick={() => {
                  setExperience('experienced');
                  setStep('lifts');
                }}
              >
                <strong>I've lifted before</strong>
                <span>Enter a recent set for each lift and Fivefold picks starting weights you can build from.</span>
              </button>
            </div>
          </>
        )}

        {step === 'lifts' && (
          <>
            <h1 class="large-title" id="setup-title">
              Your lifts
            </h1>
            <p class="setup-lead">
              {entry === 'set'
                ? `Enter a set you did recently with good form. You'll start at about ${START_PERCENT}% of your estimated one-rep max, leaving room to progress.`
                : 'Type the weight you want to start each lift at. It is rounded down to what your plates can load.'}
            </p>
            <Segmented label="How to enter weights" options={ENTRY_OPTIONS} value={entry} onChange={setEntry} />
            <div class="setup-columns" aria-hidden="true">
              <span class="grow" />
              <span class="setup-col">{entry === 'set' ? 'Weight' : 'Start at'}</span>
              {entry === 'set' && <span class="setup-col reps">Reps</span>}
            </div>
            <div class="list">
              {lifts.map((l) => {
                const input = inputs[l.id];
                const result = start(l);
                return (
                  <div key={l.id} class="row setup-lift">
                    <span class="grow setup-lift-name">
                      {l.name}
                      <span class={result.typed ? 'row-sub setup-start typed' : 'row-sub setup-start'}>
                        Start {clean(result.weight)} {unit}
                      </span>
                    </span>
                    <input
                      class="field editable setup-input"
                      inputMode="decimal"
                      enterKeyHint="next"
                      placeholder={unit}
                      value={(entry === 'set' ? input?.weight : input?.start) ?? ''}
                      aria-label={`${l.name} ${entry === 'set' ? 'weight lifted' : 'starting weight'} (${unit})`}
                      onFocus={(e) => e.currentTarget.select()}
                      onInput={(e) => setInput(l.id, entry === 'set' ? 'weight' : 'start', e.currentTarget.value)}
                    />
                    {entry === 'set' && (
                      <>
                        <span class="muted" aria-hidden="true">
                          ×
                        </span>
                        <input
                          class="field editable setup-input reps"
                          inputMode="numeric"
                          enterKeyHint="next"
                          value={input?.reps ?? '5'}
                          aria-label={`${l.name} reps (${SETUP_REPS.min} to ${SETUP_REPS.max})`}
                          onFocus={(e) => e.currentTarget.select()}
                          onInput={(e) => setInput(l.id, 'reps', e.currentTarget.value)}
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <Footnote>
              Leave a lift empty to start it light. {entry === 'set' ? `Reps from ${SETUP_REPS.min} to ${SETUP_REPS.max}.` : ''}
            </Footnote>
          </>
        )}

        {step === 'confirm' && (
          <>
            <h1 class="large-title" id="setup-title">
              Starting weights
            </h1>
            <p class="setup-lead">
              {experience === 'experienced'
                ? 'Lighter than you can lift, on purpose: the first weeks go by quickly and build momentum.'
                : 'Light on purpose, so you can practise form. The bar gets a little heavier every workout you complete.'}
            </p>
            <div class="list">
              {lifts.map((l) => {
                const w = start(l).weight;
                return (
                  <div key={l.id} class="row">
                    <span class="grow">
                      {l.name}
                      <span class="row-sub">{loadLabel(w, bar, unit, plates)}</span>
                    </span>
                    <span class="setup-weight">
                      {clean(w)} <small>{unit}</small>
                    </span>
                  </div>
                );
              })}
            </div>
            <Footnote>
              Each lift goes up {clean(UNITS[unit].smallIncrement)} {unit} (deadlift {clean(UNITS[unit].largeIncrement)} {unit})
              after every workout where you get all your reps. Fine-tune any lift later in the Program tab.
            </Footnote>
          </>
        )}

        {step === 'days' && (
          <>
            <h1 class="large-title" id="setup-title">
              Training days
            </h1>
            <p class="setup-lead">Pick the days you plan to train. Three a week with a rest day between suits most people.</p>
            <div class="day-chips setup-days" role="group" aria-label="Training days">
              {WEEKDAYS.map((d, i) => (
                <button
                  type="button"
                  key={d}
                  class="chip day"
                  aria-label={d}
                  aria-pressed={days.includes(i)}
                  onClick={() =>
                    setDays((all) => (all.includes(i) ? all.filter((x) => x !== i) : [...all, i].sort((a, b) => a - b)))
                  }
                >
                  {d[0]}
                </button>
              ))}
            </div>
            <Footnote>
              Days only set the dates on Today. Workouts simply alternate A, B, A… so a missed day never breaks anything.
            </Footnote>
          </>
        )}
      </div>

      {step !== 'experience' && (
        <div class="install-footer">
          <button type="button" class="btn primary block" onClick={next}>
            {step === 'days' ? 'Start training' : 'Continue'}
          </button>
        </div>
      )}
    </div>
  );
}
