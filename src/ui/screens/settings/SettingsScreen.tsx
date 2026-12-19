import { useRef, useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { openWorkoutWarning } from '../../../content/restore';
import { parseBackup } from '../../../data/backupFile';
import { makeExportFiles } from '../../../data/exportFiles';
import { LIMITS } from '../../../domain/limits';
import type { AppData, WeightUnit } from '../../../domain/types';
import { ValidationError } from '../../../domain/validate';
import { mediumDate, mmss, plural } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { isStandalone } from '../../../platform/env';
import { shareFiles } from '../../../platform/share';
import { Segmented, type SegmentOption, StepperRow, ToggleRow } from '../../components/controls';
import { useDialog } from '../../components/Dialog';
import { ActionRow, BannerButton, Footnote, LinkRow, PageTitle, SectionTitle } from '../../components/layout';

const UNIT_OPTIONS: readonly SegmentOption<WeightUnit>[] = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
];

/** Stepper ranges for the rest timer, in seconds. */
export const REST_STEP = 15;
export const REST_RANGES = {
  restSuccess: { min: 30, max: 600 },
  restFail: { min: 30, max: 900 },
  restWarmup: { min: 0, max: 300 },
} as const;

/** When the "get ready" beep can play, in seconds before the end of a rest (0 = off). */
const REMINDER_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 30, label: '30 s before' },
  { value: 60, label: '1 min before' },
  { value: 90, label: '1:30 before' },
];

const reminderText = (seconds: number) =>
  seconds === 0
    ? 'No early beep plays'
    : `A short beep plays ${seconds % 60 === 0 ? `${seconds / 60} min` : seconds < 60 ? `${seconds} s` : mmss(seconds)} before rests of 2 minutes or more end`;

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'unknown error');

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
      message: `Program weights are converted to ${to} and rounded to plates you can load, and your plate list resets to standard ${to} plates. History and body weight are converted exactly.`,
      confirm: `Switch to ${to}`,
    });
    if (ok) store.changeUnit(to);
  };

  const exportData = async () => {
    setBusy(true);
    try {
      // Open the share sheet before awaiting anything: iOS only allows it straight after the tap.
      const saved = store.flush();
      const result = await shareFiles(makeExportFiles(store.data, store.now()), 'Fivefold backup');
      await saved;
      if (result === 'cancelled') return;
      store.markExported();
      if (result === 'downloaded') {
        await dialog.alert(
          'Backup saved',
          'Two files were downloaded: a backup (.json) you can restore from, and your history as a spreadsheet (.csv).',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const importData = async (file: File | undefined) => {
    if (!file) return;
    let data: AppData;
    try {
      if (file.size > LIMITS.importBytes) throw new ValidationError('It is far larger than any Fivefold backup.');
      data = parseBackup(await file.text());
    } catch (err) {
      await dialog.alert(
        "Can't restore this file",
        err instanceof ValidationError ? err.message : 'It is not a Fivefold backup.',
      );
      return;
    }
    const last = data.history.at(-1);
    const ok = await dialog.confirm({
      title: 'Replace your data with this backup?',
      message:
        `The backup has ${plural(data.history.length, 'workout')}${last ? `, the last on ${mediumDate(last.startedAt)}` : ''}, in ${data.settings.unit}. ` +
        `Your current data (${plural(history.length, 'workout')}) is kept as an automatic backup first, so you can undo this.` +
        openWorkoutWarning(store.data.active),
      confirm: 'Restore backup',
      destructive: true,
    });
    if (!ok) return;
    try {
      await store.restore(data);
    } catch (err) {
      await dialog.alert("Couldn't restore", `Nothing was changed. (${errorText(err)})`);
      return;
    }
    await dialog.alert('Backup restored');
  };

  const restStepper = (key: keyof typeof REST_RANGES, label: string) => (
    <StepperRow
      label={label}
      value={settings[key]}
      display={mmss(settings[key])}
      min={REST_RANGES[key].min}
      max={REST_RANGES[key].max}
      step={REST_STEP}
      onChange={(v) => store.updateSettings({ [key]: v })}
    />
  );

  return (
    <>
      <PageTitle>Settings</PageTitle>

      {!isStandalone() && (
        <BannerButton tone="warn" onClick={onShowInstall}>
          <strong>Add Fivefold to your Home Screen</strong> so it opens full screen and keeps your data in one place.
        </BannerButton>
      )}

      <SectionTitle>Units</SectionTitle>
      <Segmented label="Weight unit" value={settings.unit} onChange={setUnit} options={UNIT_OPTIONS} />
      <div class="list">
        <LinkRow label="Plates" detail={settings.plates.map(clean).join(', ')} onClick={() => nav.push({ kind: 'plates' })} />
      </div>

      <SectionTitle>Rest timer</SectionTitle>
      <div class="list">
        {restStepper('restSuccess', 'After a completed set')}
        {restStepper('restFail', 'After a missed set')}
        {restStepper('restWarmup', 'After warmups')}
        <label class="row">
          <span class="grow">Get-ready beep</span>
          <select
            class="field wide"
            value={String(settings.restReminder)}
            onChange={(e) => store.updateSettings({ restReminder: Number(e.currentTarget.value) })}
          >
            {(REMINDER_OPTIONS.some((o) => o.value === settings.restReminder)
              ? REMINDER_OPTIONS
              : [...REMINDER_OPTIONS, { value: settings.restReminder, label: `${mmss(settings.restReminder)} before` }]
            ).map((o) => (
              <option key={o.value} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <ToggleRow label="Sounds" checked={settings.sounds} onChange={(v) => store.updateSettings({ sounds: v })} />
        <ToggleRow
          label="Keep screen on during workouts"
          checked={settings.keepScreenOn}
          onChange={(v) => store.updateSettings({ keepScreenOn: v })}
        />
      </div>
      <Footnote>
        {reminderText(settings.restReminder)}, and a triple beep when rest is over. Exercises can have their own rest times (open
        one and scroll to Rest). iPhone web apps can't alert you while the screen is off or the app is in the background, so
        keeping the screen on is recommended. Turn off silent mode to hear the beeps.
      </Footnote>

      <SectionTitle>Workout</SectionTitle>
      <div class="list">
        <ToggleRow
          label="Show warmup sets"
          checked={settings.warmupsEnabled}
          onChange={(v) => store.updateSettings({ warmupsEnabled: v })}
        />
      </div>

      <SectionTitle>Your data</SectionTitle>
      <div class="list">
        <ActionRow
          label="Export backup"
          detail={settings.lastExportAt ? `Last: ${mediumDate(settings.lastExportAt)}` : 'Never'}
          disabled={busy}
          onClick={exportData}
        />
        <LinkRow label="Restore from a backup file" onClick={() => fileInput.current?.click()} />
        <LinkRow label="Automatic backups" onClick={() => nav.push({ kind: 'backups' })} />
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const input = e.currentTarget;
          void importData(input.files?.[0]);
          input.value = '';
        }}
      />
      <Footnote>
        Everything stays on this iPhone. Export saves a backup to Files (or iCloud Drive) plus a spreadsheet of your history.
        Deleting Fivefold from your Home Screen deletes its data, so export now and then.
      </Footnote>

      <div class="list spaced-top">
        <LinkRow label="Privacy and about" onClick={() => nav.push({ kind: 'about' })} />
      </div>
    </>
  );
}
