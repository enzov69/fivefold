import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { describeOutcome } from '../../../content/outcomes';
import { LIMITS } from '../../../domain/limits';
import { nextReps } from '../../../domain/progression';
import { atWorkWeight, hasSetWeights, setWeightOf } from '../../../domain/sets';
import type { Session } from '../../../domain/types';
import { displayNumber, formatDuration, formatWeight, mediumDateTime, shortDay } from '../../../lib/format';
import { NumberField } from '../../components/controls';
import { useDialog } from '../../components/Dialog';
import { ActionRow, Empty, Footnote, SectionTitle, SubScreen } from '../../components/layout';
import { SetButton } from '../../components/SetButton';

/** A finished workout, editable to fix mistakes in the log. */
export function SessionScreen({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const session = store.data.history.find((s) => s.id === id);
  const [note, setNote] = useState(session?.note ?? '');

  if (!session) {
    return (
      <SubScreen title="Workout">
        <Empty>This workout was deleted.</Empty>
      </SubScreen>
    );
  }

  const edit = (change: (copy: Session) => void) => {
    const copy = structuredClone(session);
    change(copy);
    store.updateSession(copy);
  };

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Delete this workout?',
      message: "It's removed from your history and charts. Current weights don't change.",
      confirm: 'Delete workout',
      destructive: true,
    });
    if (ok) {
      store.deleteSession(session.id);
      nav.pop();
    }
  };

  return (
    <SubScreen title={`${session.workoutName} · ${shortDay(session.startedAt)}`}>
      <p class="muted small">
        {mediumDateTime(session.startedAt)}
        {session.finishedAt ? ` · ${formatDuration(session.finishedAt - session.startedAt)}` : ''}
      </p>
      {session.lifts.map((l, e) => (
        <section class="exercise" key={l.id} aria-label={l.name}>
          <div class="exercise-head static">
            <span class="name">{l.name}</span>
            <NumberField
              class="field editable"
              value={l.weight}
              label={`${l.name} weight`}
              unit={store.unit}
              max={LIMITS.weight.max}
              onCommit={(w) =>
                edit((c) => {
                  const entry = c.lifts[e];
                  if (entry) entry.weight = w;
                })
              }
            />
          </div>
          <div class={hasSetWeights(l) ? 'set-row with-set-weights' : 'set-row'}>
            {l.sets.map((r, i) => {
              const own = !atWorkWeight(l, i);
              const button = (
                <SetButton
                  key={i}
                  small
                  emptyText="dash"
                  reps={r}
                  target={l.targetReps}
                  label={`${l.name} set ${i + 1} of ${l.sets.length}${own ? ` at ${formatWeight(setWeightOf(l, i), store.unit)}` : ''}`}
                  onTap={() =>
                    edit((c) => {
                      const entry = c.lifts[e];
                      if (entry) entry.sets[i] = nextReps(r, l.targetReps);
                    })
                  }
                />
              );
              if (!hasSetWeights(l)) return button;
              return (
                <span class="set-cell" key={i}>
                  {button}
                  <span class="set-weight-label num" aria-hidden="true">
                    {own ? displayNumber(setWeightOf(l, i)) : ''}
                  </span>
                </span>
              );
            })}
          </div>
        </section>
      ))}
      <Footnote>
        Tap a set to correct it. Corrections fix your log and charts; they don't change the weights for your next workout (adjust
        those on the exercise).
      </Footnote>

      <SectionTitle>Note</SectionTitle>
      <div class="list padded">
        <textarea
          class="field"
          value={note}
          maxLength={LIMITS.textLength}
          placeholder="No note"
          aria-label="Note"
          onInput={(ev) => setNote(ev.currentTarget.value)}
          onBlur={() => {
            if (note === session.note) return;
            edit((c) => {
              c.note = note;
            });
          }}
        />
      </div>

      {session.outcome && session.outcome.length > 0 && (
        <>
          <SectionTitle>Result</SectionTitle>
          <ul class="summary small">
            {session.outcome.map((o, i) => (
              <li key={i}>{describeOutcome(o, store.unit)}</li>
            ))}
          </ul>
        </>
      )}

      <div class="list spaced-top">
        <ActionRow danger label="Delete workout" onClick={remove} />
      </div>
    </SubScreen>
  );
}
