import { useEffect, useRef, useState } from 'preact/hooks';
import type { RestState, Session } from '../model';
import { clean, loadLabel, warmupSets } from '../engine';
import { beep, haptic, setKeepScreenOn, unlockAudio } from '../platform';
import { Icon, SetButton, TopBar, formatDuration, mmss, useDialog, useStore } from './components';
import { LiftDetailScreen } from './liftDetail';

export function WorkoutScreen() {
  const store = useStore();
  const dialog = useDialog();
  const [mode, setMode] = useState<'work' | 'warmup'>('work');
  const [summary, setSummary] = useState<string[] | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const session = store.data.active;
  const { settings } = store.data;

  useEffect(() => {
    setKeepScreenOn(settings.keepScreenOn);
    return () => setKeepScreenOn(false);
  }, [settings.keepScreenOn]);

  if (summary) return <Summary lines={summary} onDone={() => store.closeWorkout()} />;
  if (!session) {
    queueMicrotask(() => store.closeWorkout());
    return null;
  }

  if (detailId) {
    return (
      <div class="screen modal" style={{ zIndex: 30 }}>
        <LiftDetailScreen liftId={detailId} left={<button class="btn text" onClick={() => setDetailId(null)}>Done</button>} />
      </div>
    );
  }

  const finish = async () => {
    const incomplete = session.lifts.filter((l) => l.sets.some((r) => r === null));
    if (incomplete.length) {
      const lines = incomplete.map((l) => {
        const missing = l.sets.filter((r) => r === null).length;
        return l.sets.every((r) => r === null)
          ? `${l.name}: nothing logged, so it's skipped and stays at ${clean(l.weight)} ${store.unit}.`
          : `${l.name}: ${missing} set${missing === 1 ? '' : 's'} not logged. It counts as a miss and stays at ${clean(l.weight)} ${store.unit}.`;
      });
      const ok = await dialog.confirm({
        title: 'Finish workout?',
        message: lines.join(' '),
        confirm: 'Finish anyway',
        cancel: 'Go back',
      });
      if (!ok) return;
    }
    setSummary(store.finishWorkout());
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

  return (
    <div class="screen modal" style={{ zIndex: 20 }} onClick={unlockAudio} onTouchEnd={unlockAudio}>
      <TopBar
        title={session.workoutName}
        left={<button class="icon-btn" aria-label="Minimise workout" onClick={() => store.closeWorkout()}><Icon name="down" /></button>}
        right={<button class="btn text danger" style={{ color: 'var(--danger)' }} onClick={discard}>Discard</button>}
      />
      <div class="screen-body">
        {settings.warmupsEnabled && (
          <div class="segmented" role="group" aria-label="Show">
            <button aria-pressed={mode === 'work'} onClick={() => setMode('work')}>Workout</button>
            <button aria-pressed={mode === 'warmup'} onClick={() => setMode('warmup')}>Warmup</button>
          </div>
        )}
        {mode === 'work' || !settings.warmupsEnabled
          ? <WorkSets session={session} onOpen={setDetailId} />
          : <Warmups session={session} />}
        <p class="footnote center">Started <Elapsed since={session.startedAt} /> ago</p>
      </div>
      <div class="workout-footer">
        {session.rest && <RestBar rest={session.rest} sounds={settings.sounds} />}
        <div class="hstack" style={{ gap: '10px' }}>
          <button class="btn pill" onClick={() => setNoteOpen(true)}>{session.note ? 'Note ✓' : 'Note'}</button>
          <button class="btn primary block" style={{ flex: 1 }} onClick={finish}>Finish workout</button>
        </div>
      </div>
      {noteOpen && <NoteSheet initial={session.note} onChange={(text) => store.setNote(text)} onClose={() => setNoteOpen(false)} />}
    </div>
  );
}

function WorkSets({ session, onOpen }: { session: Session; onOpen: (id: string) => void }) {
  const store = useStore();
  return (
    <>
      {session.lifts.map((entry, e) => {
        const last = store.lastEntry(entry.liftId);
        return (
          <section class="exercise" key={entry.id} aria-label={entry.name}>
            <button class="exercise-head" onClick={() => onOpen(entry.liftId)}>
              <span class="name">{entry.name}</span>
              <span class="target"><span class="muted">{entry.sets.length}×{entry.targetReps}</span> <strong>{clean(entry.weight)}</strong> {store.unit}</span>
              <span class="chev" aria-hidden="true">›</span>
            </button>
            {last && (
              <div class="tiny muted" style={{ marginBottom: '6px' }}>
                Last time: {clean(last.weight)} {store.unit} · {last.sets.map((r) => (r === null ? '–' : r)).join(' ')}
              </div>
            )}
            <div class="set-row">
              {entry.sets.map((reps, s) => (
                <SetButton key={s} reps={reps} target={entry.targetReps} onTap={() => { haptic(); store.tapSet(e, s); }} />
              ))}
            </div>
          </section>
        );
      })}
      <p class="footnote">Tap a set when you finish it. Tap again to take off a rep.</p>
    </>
  );
}

function Warmups({ session }: { session: Session }) {
  const store = useStore();
  return (
    <>
      {session.lifts.map((entry, e) => {
        const lift = store.lift(entry.liftId);
        const sets = lift ? warmupSets(lift, entry.weight, store.unit, store.data.settings.plates) : [];
        const bar = lift?.barWeight ?? 0;
        return (
          <section class="exercise" key={entry.id} aria-label={`${entry.name} warmup`}>
            <div class="exercise-head"><span class="name">{entry.name}</span></div>
            {sets.length === 0 ? (
              <p class="muted small" style={{ margin: 0 }}>
                No warmup needed at {clean(entry.weight)} {store.unit}. If you like, do a light set or two first.
              </p>
            ) : (
              <div class="list">
                {sets.map((w, i) => {
                  const done = entry.warmupsDone.includes(i);
                  return (
                    <button key={i} class="row" aria-pressed={done}
                      onClick={() => { haptic(); store.toggleWarmup(e, i, sets.length); }}>
                      <span style={{ color: done ? 'var(--accent)' : 'var(--muted)' }}>
                        <Icon name={done ? 'check' : 'plus'} />
                      </span>
                      <span class="grow num">{w.reps} × {clean(w.weight)} {store.unit}</span>
                      <span class="value small">{loadLabel(w.weight, bar, store.unit)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      <p class="footnote">No rest between warmup sets. A short rest starts when you tick the last one.</p>
    </>
  );
}

function useTicker(ms: number) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

function Elapsed({ since }: { since: number }) {
  const store = useStore();
  useTicker(15000);
  return <span class="num">{formatDuration(store.now() - since)}</span>;
}

function RestBar({ rest, sounds }: { rest: RestState; sounds: boolean }) {
  const store = useStore();
  useTicker(250);
  const key = `${rest.startedAt}-${rest.duration}`;
  const fired = useRef<{ key: string; ready: boolean; done: boolean } | null>(null);
  const [flash, setFlash] = useState(0);
  const elapsed = (store.now() - rest.startedAt) / 1000;
  const over = elapsed >= rest.duration;

  if (!fired.current || fired.current.key !== key) {
    // Don't replay alerts that were already due before this timer appeared (e.g. reopening the app).
    fired.current = { key, ready: elapsed >= rest.duration - 60, done: over };
  }
  const f = fired.current;
  if (!f.ready && rest.duration >= 120 && elapsed >= rest.duration - 60) {
    f.ready = true;
    if (sounds) beep('ready');
    queueMicrotask(() => setFlash((n) => n + 1));
  }
  if (!f.done && over) {
    f.done = true;
    if (sounds) beep('done');
    queueMicrotask(() => setFlash((n) => n + 1));
  }

  return (
    <div class={`rest ${over ? 'over' : ''} ${flash ? 'flash' : ''}`} key={`${rest.startedAt}-${flash}`} role="timer" aria-live="off">
      <div class="hstack">
        <span class="clock">{mmss(elapsed)}</span>
        <span class="muted small grow" style={{ flex: 1 }}>
          {over ? 'Rest done. Next set!' : `${rest.label}, ${mmss(rest.duration)}`}
        </span>
        <button class="btn pill" onClick={() => store.extendRest(30)} aria-label="Add 30 seconds of rest">+30s</button>
        <button class="icon-btn" style={{ color: 'var(--muted)' }} onClick={() => store.stopRest()} aria-label="Stop rest timer">
          <Icon name="close" size={18} />
        </button>
      </div>
      <div class="bar"><div style={{ width: `${Math.min(100, (elapsed / Math.max(1, rest.duration)) * 100)}%` }} /></div>
    </div>
  );
}

function NoteSheet({ initial, onChange, onClose }: { initial: string; onChange: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(initial);
  return (
    <div class="backdrop">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Workout note">
        <h2>Note</h2>
        <div class="list" style={{ padding: '10px 14px', marginBottom: '12px' }}>
          <textarea class="field" autoFocus value={text} maxLength={2000} placeholder="How did it feel?"
            onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; setText(v); onChange(v); }} aria-label="Note" />
        </div>
        <button class="btn primary block" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function Summary({ lines, onDone }: { lines: string[]; onDone: () => void }) {
  return (
    <div class="screen modal" style={{ zIndex: 20 }}>
      <div class="screen-body" style={{ paddingTop: 'calc(var(--safe-top) + 40px)' }}>
        <div style={{ color: 'var(--accent)' }}><Icon name="check" size={56} /></div>
        <h1 class="large-title">Workout saved</h1>
        <ul class="summary" style={{ paddingLeft: '20px' }}>
          {lines.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
        <button class="btn primary block" style={{ marginTop: '24px' }} onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
