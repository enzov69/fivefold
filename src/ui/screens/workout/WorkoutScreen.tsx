import { useEffect, useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { previewOutcome } from '../../../content/outcomes';
import type { Session } from '../../../domain/types';
import { formatDuration } from '../../../lib/format';
import { unlockAudio } from '../../../platform/sound';
import { keepScreenOn } from '../../../platform/wakeLock';
import { Segmented, type SegmentOption } from '../../components/controls';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { ActionRow, TopBar } from '../../components/layout';
import { useEscape } from '../../hooks/useEscape';
import { useTicker } from '../../hooks/useTicker';
import { LiftDetailScreen } from '../lift/LiftDetailScreen';
import { NoteSheet } from './NoteSheet';
import { RepsSheet } from './RepsSheet';
import { RestBar, RestPill } from './RestBar';
import { Summary } from './Summary';
import { Warmups } from './Warmups';
import { type SetRef, WorkSets } from './WorkSets';

type Mode = 'work' | 'warmup';
const MODES: readonly SegmentOption<Mode>[] = [
  { value: 'work', label: 'Work sets' },
  { value: 'warmup', label: 'Warmup' },
];
const ELAPSED_TICK_MS = 15_000;

/** The workout in progress, or its summary once finished. */
export function WorkoutScreen() {
  const store = useStore();
  const nav = useNav();
  const session = store.data.active;
  if (store.summary) {
    const done = () => {
      store.closeWorkout();
      nav.goTo('today');
    };
    return <Summary session={store.summary} unit={store.unit} onDone={done} />;
  }
  if (!session) return null;
  return <ActiveWorkout session={session} />;
}

function ActiveWorkout({ session }: { session: Session }) {
  const store = useStore();
  const dialog = useDialog();
  const { settings } = store;
  const [mode, setMode] = useState<Mode>('work');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [picking, setPicking] = useState<SetRef | null>(null);

  useEffect(() => (settings.keepScreenOn ? keepScreenOn() : undefined), [settings.keepScreenOn]);

  const finish = async () => {
    if (!store.readyToFinish) {
      const lines = store
        .previewFinish()
        .map((p) => previewOutcome(p.outcome, p.unlogged, store.unit))
        .join('\n');
      const ok = await dialog.confirm({
        title: 'Finish workout?',
        message: `Not every set is logged.\n${lines}`,
        confirm: 'Finish anyway',
        cancel: 'Go back',
      });
      if (!ok) return;
    }
    store.finishWorkout();
  };

  const discard = async () => {
    const ok = await dialog.confirm({
      title: 'Discard this workout?',
      message: "Logged sets and notes from this workout will be erased. Your weights won't change.",
      confirm: 'Discard workout',
      destructive: true,
    });
    if (ok) store.discardWorkout();
  };

  const pickedEntry = picking ? session.lifts[picking.entry] : undefined;
  const covered = detailId !== null || noteOpen || picking !== null;
  // The reps sheet and the exercise screen close with Escape too (the note sheet handles its own).
  useEscape(picking ? () => setPicking(null) : detailId ? () => setDetailId(null) : null);

  return (
    <>
      {/* iOS only lets sound start from a completed tap (click), not a touch starting (pointerdown). */}
      <div class="screen modal layer-workout" inert={covered} onPointerDown={unlockAudio} onClick={unlockAudio}>
        <TopBar
          title={session.workoutName}
          subtitle={<Elapsed since={session.startedAt} />}
          left={
            <button type="button" class="icon-btn" aria-label="Minimise workout" onClick={() => store.closeWorkout()}>
              <Icon name="down" />
            </button>
          }
        />
        <div class="screen-body">
          {settings.warmupsEnabled && <Segmented label="Show" options={MODES} value={mode} onChange={setMode} />}
          {mode === 'warmup' && settings.warmupsEnabled ? (
            <Warmups session={session} />
          ) : (
            <WorkSets session={session} onOpenLift={setDetailId} onPickReps={setPicking} />
          )}
          <div class="list spaced-top">
            <ActionRow danger label="Discard workout" onClick={discard} />
          </div>
        </div>
        <div class="workout-footer">
          {session.rest && <RestBar rest={session.rest} />}
          <div class="workout-actions">
            <button type="button" class="btn pill" onClick={() => setNoteOpen(true)}>
              {session.note ? 'Note ✓' : 'Note'}
            </button>
            <button type="button" class={store.readyToFinish ? 'btn primary block' : 'btn block'} onClick={finish}>
              Finish workout
            </button>
          </div>
        </div>
      </div>

      {detailId && (
        <div class="screen modal layer-workout-detail">
          <LiftDetailScreen
            liftId={detailId}
            left={
              <button type="button" class="btn text" onClick={() => setDetailId(null)}>
                Done
              </button>
            }
          />
          {session.rest && <RestPill rest={session.rest} onOpen={() => setDetailId(null)} />}
        </div>
      )}
      {noteOpen && (
        <NoteSheet initial={session.note} onChange={(text) => store.setNote(text)} onClose={() => setNoteOpen(false)} />
      )}
      {picking && pickedEntry && (
        <RepsSheet
          title={`${pickedEntry.name}, set ${picking.set + 1}`}
          target={pickedEntry.targetReps}
          current={pickedEntry.sets[picking.set] ?? null}
          onPick={(reps) => {
            store.setReps(picking.entry, picking.set, reps);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

/** "Started just now", then "12m elapsed", under the workout title. */
function Elapsed({ since }: { since: number }) {
  const store = useStore();
  useTicker(ELAPSED_TICK_MS);
  const ms = store.now() - since;
  return <span>{ms < 60_000 ? 'Started just now' : `${formatDuration(ms)} elapsed`}</span>;
}
