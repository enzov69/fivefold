import { useEffect, useRef, useState } from 'preact/hooks';
import { UNITS, type WeightUnit } from '../model';
import { clean, parseNumber } from '../engine';
import { MAX_IMPORT_BYTES, makeExportFiles, parseBackup } from '../backup';
import type { BackupInfo } from '../storage';
import { isStandalone, shareFiles } from '../platform';
import {
  BackButton, Icon, SectionTitle, Segmented, StepperRow, ToggleRow, TopBar, mmss, useDialog, useNav, useStore,
} from './components';

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function SettingsScreen({ onShowInstall }: { onShowInstall: () => void }) {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const { settings, history } = store.data;
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const setUnit = async (to: WeightUnit) => {
    if (to === settings.unit) return;
    const ok = await dialog.confirm({
      title: `Switch to ${to}?`,
      message: `All weights, your history and body weight log are converted to ${to} and rounded to plates you can load. Your plate list resets to standard ${to} plates.`,
      confirm: `Switch to ${to}`,
    });
    if (ok) store.changeUnit(to);
  };

  const exportData = async () => {
    setBusy(true);
    try {
      await store.flush();
      const files = makeExportFiles(store.data, store.now());
      const result = await shareFiles([files.json, files.csv]);
      if (result !== 'cancelled') {
        store.markExported();
        if (result === 'downloaded') {
          await dialog.alert('Backup saved', 'Two files were downloaded: a backup (.json) you can restore from, and your history as a spreadsheet (.csv).');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const importData = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      await dialog.alert("Can't open this file", 'It is far larger than any Fivefold backup.');
      return;
    }
    let data;
    try {
      data = parseBackup(await file.text());
    } catch (err) {
      await dialog.alert("Can't restore this file", err instanceof Error ? err.message : 'It is not a Fivefold backup.');
      return;
    }
    const ok = await dialog.confirm({
      title: 'Replace your data with this backup?',
      message: `The backup has ${data.history.length} workout${data.history.length === 1 ? '' : 's'}` +
        (data.history.length ? `, the last on ${new Date(data.history[data.history.length - 1]!.startedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : '') +
        `, in ${data.settings.unit}. ` +
        `Your current data (${history.length} workout${history.length === 1 ? '' : 's'}) is kept as an automatic backup first, so you can undo this.`,
      confirm: 'Restore backup', destructive: true,
    });
    if (!ok) return;
    try {
      await store.restore(data);
    } catch (err) {
      await dialog.alert("Couldn't restore", `Nothing was changed. (${err instanceof Error ? err.message : 'unknown error'})`);
      return;
    }
    await dialog.alert('Backup restored');
  };

  return (
    <>
      <h1 class="large-title">Settings</h1>

      {!isStandalone() && (
        <button class="banner warn" style={{ width: '100%', textAlign: 'left' }} onClick={onShowInstall}>
          <span class="grow"><strong>Add Fivefold to your Home Screen</strong> so it opens full screen and keeps your data in one place.</span>
          <span aria-hidden="true">›</span>
        </button>
      )}

      <SectionTitle>Units</SectionTitle>
      <Segmented label="Weight unit" value={settings.unit} onChange={setUnit}
        options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]} />
      <div class="list">
        <button class="row link" onClick={() => nav.push({ kind: 'plates' })}>
          <span class="grow">Plates</span><span class="value small">{settings.plates.map(clean).join(', ')}</span>
        </button>
      </div>

      <SectionTitle>Rest timer</SectionTitle>
      <div class="list">
        <StepperRow label="After a completed set" value={settings.restSuccess} display={mmss(settings.restSuccess)}
          min={30} max={600} step={15} onChange={(v) => store.updateSettings({ restSuccess: v })} />
        <StepperRow label="After a missed set" value={settings.restFail} display={mmss(settings.restFail)}
          min={30} max={900} step={15} onChange={(v) => store.updateSettings({ restFail: v })} />
        <StepperRow label="After warmups" value={settings.restWarmup} display={mmss(settings.restWarmup)}
          min={0} max={300} step={15} onChange={(v) => store.updateSettings({ restWarmup: v })} />
        <ToggleRow label="Sounds" checked={settings.sounds} onChange={(v) => store.updateSettings({ sounds: v })} />
        <ToggleRow label="Keep screen on during workouts" checked={settings.keepScreenOn} onChange={(v) => store.updateSettings({ keepScreenOn: v })} />
      </div>
      <p class="footnote">
        A short beep plays a minute before longer rests end, and a triple beep when rest is over. iPhone web apps can't
        alert you while the screen is off or the app is in the background, so keeping the screen on is recommended.
        Turn off silent mode to hear the beeps.
      </p>

      <SectionTitle>Workout</SectionTitle>
      <div class="list">
        <ToggleRow label="Show warmup sets" checked={settings.warmupsEnabled} onChange={(v) => store.updateSettings({ warmupsEnabled: v })} />
      </div>

      <SectionTitle>Your data</SectionTitle>
      <div class="list">
        <button class="row accent" onClick={exportData} disabled={busy}>
          <span class="grow">Export backup</span>
          <span class="value small">{settings.lastExportAt ? `Last: ${new Date(settings.lastExportAt).toLocaleDateString()}` : 'Never'}</span>
        </button>
        <button class="row link" onClick={() => fileInput.current?.click()}>
          <span class="grow">Restore from a backup file</span>
        </button>
        <button class="row link" onClick={() => nav.push({ kind: 'backups' })}>
          <span class="grow">Automatic backups</span>
        </button>
      </div>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden aria-hidden="true"
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          void importData(input.files?.[0]);
          input.value = '';
        }} />
      <p class="footnote">
        Everything stays on this iPhone. Export saves a backup to Files (or iCloud Drive) plus a spreadsheet of your
        history. Deleting Fivefold from your Home Screen deletes its data, so export now and then.
      </p>

      <div class="list" style={{ marginTop: '20px' }}>
        <button class="row link" onClick={() => nav.push({ kind: 'about' })}>
          <Icon name="shield" size={18} /><span class="grow">Privacy and about</span>
        </button>
      </div>
    </>
  );
}

export function PlatesScreen() {
  const store = useStore();
  const unit = store.unit;
  const [text, setText] = useState('');
  const plates = store.data.settings.plates;
  const save = (list: number[]) => store.updateSettings({ plates: [...new Set(list)].sort((a, b) => b - a).slice(0, 20) });
  const add = () => {
    const n = parseNumber(text);
    if (n !== null && n >= 0.1 && n <= 100) save([...plates, n]);
    setText('');
  };
  return (
    <>
      <TopBar title="Plates" left={<BackButton />} />
      <div class="screen-body">
        <p class="muted small">The plate sizes you have, in {unit}. Weights are rounded so you can always load them with these.</p>
        <div class="list">
          {plates.map((p) => (
            <div class="row" key={p}>
              <span class="grow num">{clean(p)} {unit}</span>
              <button class="icon-btn" style={{ color: 'var(--danger)' }} aria-label={`Remove ${clean(p)} ${unit} plates`}
                disabled={plates.length <= 1} onClick={() => save(plates.filter((x) => x !== p))}><Icon name="close" size={18} /></button>
            </div>
          ))}
          <label class="row">
            <input class="field wide" style={{ textAlign: 'left' }} inputMode="decimal" placeholder="Add a plate size" value={text}
              aria-label="New plate size" onInput={(e) => setText((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
            <button class="btn pill primary" onClick={add} disabled={parseNumber(text) === null}>Add</button>
          </label>
        </div>
        <div class="list" style={{ marginTop: '20px' }}>
          <button class="row link" onClick={() => save([...UNITS[unit].defaultPlates])}><span class="grow">Use standard plates</span></button>
        </div>
        <p class="footnote">Small plates (like 1.25 kg or 2.5 lb) let weights go up in smaller steps.</p>
      </div>
    </>
  );
}

export function BackupsScreen() {
  const store = useStore();
  const dialog = useDialog();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const refresh = () => { void store.storage.listBackups().then(setList).catch(() => setList([])); };
  useEffect(refresh, []);

  const restore = async (b: BackupInfo) => {
    const ok = await dialog.confirm({
      title: 'Restore this backup?',
      message: `From ${when(b.savedAt)} with ${b.workouts} workout${b.workouts === 1 ? '' : 's'}. Your current data is saved as another backup first.`,
      confirm: 'Restore', destructive: true,
    });
    if (!ok) return;
    const data = await store.storage.readBackup(b.key);
    if (!data) { await dialog.alert("This backup can't be read"); return; }
    try {
      await store.restore(data);
    } catch (err) {
      await dialog.alert("Couldn't restore", `Nothing was changed. (${err instanceof Error ? err.message : 'unknown error'})`);
      return;
    }
    refresh();
    await dialog.alert('Backup restored');
  };

  return (
    <>
      <TopBar title="Automatic backups" left={<BackButton />} />
      <div class="screen-body">
        <p class="muted small">
          Fivefold keeps a copy of your data each day you use it (the last 14), plus a copy before any restore. They live
          on this iPhone only, so also export to Files now and then.
        </p>
        {list === null ? <p class="muted">Loading…</p> : list.length === 0 ? <p class="empty">No automatic backups yet.</p> : (
          <div class="list">
            {list.map((b) => (
              <button class="row link" key={b.key} onClick={() => restore(b)}>
                <span class="grow" style={{ flex: 1 }}>
                  <div>{when(b.savedAt)}</div>
                  <div class="tiny muted">{b.kind === 'before-restore' ? 'Before a restore' : 'Daily'} · {b.workouts} workout{b.workouts === 1 ? '' : 's'}</div>
                </span>
                <span class="value small">Restore</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function AboutScreen() {
  return (
    <>
      <TopBar title="Privacy and about" left={<BackButton />} />
      <div class="screen-body">
        <div class="section-title">Privacy</div>
        <div class="card small">
          <ul style={{ margin: 0, paddingLeft: '18px' }}>
            <li>No account, no sign-in, no ads, no analytics, no trackers.</li>
            <li>Your workouts are stored only on this iPhone, inside this web app's own storage.</li>
            <li>After the first load the app makes no network requests except checking for its own updates from the same site.</li>
            <li>It asks for no permissions: no location, camera, contacts, health data or notifications.</li>
            <li>A strict content security policy blocks code from any other site.</li>
          </ul>
        </div>
        <div class="section-title">How the program works</div>
        <div class="card small">
          <p style={{ marginTop: 0 }}>
            Two workouts, A and B, alternate three times a week. Each lift is 5 sets of 5 reps (deadlift 1 set of 5).
            Finish every rep and the weight goes up next time; miss and you repeat it; miss three times in a row and it
            drops 10% so you can build back up.
          </p>
          <p style={{ marginBottom: 0 }}>
            This approach, called linear progression, is the standard for beginners because new lifters can recover from
            and adapt to a little more weight every session for months.
          </p>
        </div>
        <div class="section-title">Health</div>
        <div class="card small">
          <p style={{ margin: 0 }}>
            Fivefold is a logbook, not medical advice. Check with a doctor before starting if you have an injury or health
            condition, and stop any lift that causes sharp pain.
          </p>
        </div>
        <p class="footnote center">Fivefold · built for personal use</p>
      </div>
    </>
  );
}
