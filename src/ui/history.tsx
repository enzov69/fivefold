import { useState } from 'preact/hooks';
import type { Session } from '../model';
import { clean, isSuccess, nextReps, wasAttempted } from '../engine';
import { BackButton, Icon, NumberField, SetButton, TopBar, formatDuration, useDialog, useNav, useStore } from './components';

const monthFmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const dayFmt = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function HistoryScreen() {
  const store = useStore();
  const nav = useNav();
  const sessions = store.data.history.slice().reverse();

  if (sessions.length === 0) {
    return (
      <>
        <h1 class="large-title">History</h1>
        <div class="empty"><Icon name="calendar" size={44} /><p>Finished workouts show up here.</p></div>
      </>
    );
  }

  const groups: { month: string; items: Session[] }[] = [];
  for (const s of sessions) {
    const m = monthFmt(s.startedAt);
    const g = groups[groups.length - 1];
    if (g && g.month === m) g.items.push(s);
    else groups.push({ month: m, items: [s] });
  }

  return (
    <>
      <h1 class="large-title">History</h1>
      <p class="muted small" style={{ marginTop: '-6px' }}>{sessions.length} workout{sessions.length === 1 ? '' : 's'} logged</p>
      {groups.map((g) => (
        <div key={g.month}>
          <div class="section-title">{g.month} · {g.items.length}</div>
          <div class="list">
            {g.items.map((s) => (
              <button class="row link" key={s.id} onClick={() => nav.push({ kind: 'session', id: s.id })}
                style={{ alignItems: 'flex-start' }}>
                <span class="grow" style={{ flex: 1 }}>
                  <span class="hstack"><strong>{s.workoutName}</strong><span class="muted small">{dayFmt(s.startedAt)}</span></span>
                  {s.lifts.filter(wasAttempted).map((l) => (
                    <div key={l.id} class="small" style={{ marginTop: '3px' }}>
                      <span class={isSuccess(l) ? 'ok' : 'bad'} aria-hidden="true">● </span>
                      {l.name} <span class="muted num">{clean(l.weight)} {store.unit} · {l.sets.map((r) => (r === null ? 'x' : r)).join(' ')}</span>
                    </div>
                  ))}
                  {s.note && <div class="tiny muted" style={{ marginTop: '4px' }}>“{s.note.length > 80 ? `${s.note.slice(0, 80)}…` : s.note}”</div>}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function SessionScreen({ id }: { id: string }) {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const original = store.data.history.find((s) => s.id === id);
  const [note, setNote] = useState(original?.note ?? '');

  if (!original) {
    return <><TopBar title="Workout" left={<BackButton />} /><div class="screen-body"><p class="empty">This workout was deleted.</p></div></>;
  }
  const s = original;
  const save = (change: (copy: Session) => void) => {
    const copy = structuredClone(s);
    change(copy);
    store.updateSession(copy);
  };

  const remove = async () => {
    const ok = await dialog.confirm({
      title: 'Delete this workout?',
      message: "It's removed from your history and charts. Current weights don't change.",
      confirm: 'Delete workout', destructive: true,
    });
    if (ok) { store.deleteSession(s.id); nav.pop(); }
  };

  return (
    <>
      <TopBar title={`${s.workoutName} · ${dayFmt(s.startedAt)}`} left={<BackButton />} />
      <div class="screen-body">
        <p class="muted small">
          {new Date(s.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          {s.finishedAt ? ` · ${formatDuration(s.finishedAt - s.startedAt)}` : ''}
        </p>
        {s.lifts.map((l, e) => (
          <section class="exercise" key={l.id}>
            <div class="exercise-head" style={{ cursor: 'default' }}>
              <span class="name">{l.name}</span>
              <NumberField value={l.weight} label={`${l.name} weight`} unit={store.unit} max={2000}
                onCommit={(w) => save((c) => { c.lifts[e]!.weight = w; })} />
            </div>
            <div class="set-row">
              {l.sets.map((r, i) => (
                <SetButton key={i} small reps={r} target={l.targetReps}
                  onTap={() => save((c) => { c.lifts[e]!.sets[i] = nextReps(r, l.targetReps); })} />
              ))}
            </div>
          </section>
        ))}
        <p class="footnote">Corrections here fix your log and charts. They don't change the weights for your next workout; adjust those on the exercise.</p>
        <div class="section-title">Note</div>
        <div class="list" style={{ padding: '10px 14px' }}>
          <textarea class="field" value={note} maxLength={2000} placeholder="No note" aria-label="Note"
            onInput={(ev) => setNote((ev.target as HTMLTextAreaElement).value)}
            onBlur={() => { if (note !== s.note) save((c) => { c.note = note; }); }} />
        </div>
        {s.outcome && s.outcome.length > 0 && (
          <>
            <div class="section-title">Result</div>
            <ul class="summary small" style={{ paddingLeft: '20px' }}>{s.outcome.map((o, i) => <li key={i}>{o}</li>)}</ul>
          </>
        )}
        <div class="list" style={{ marginTop: '20px' }}>
          <button class="row danger" onClick={remove}><span class="grow">Delete workout</span></button>
        </div>
      </div>
    </>
  );
}
