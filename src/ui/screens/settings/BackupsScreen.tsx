import { useEffect, useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { openWorkoutWarning } from '../../../content/restore';
import type { BackupInfo } from '../../../data/repository';
import { MAX_DAILY_BACKUPS } from '../../../data/repository';
import { mediumDateTime, plural } from '../../../lib/format';
import { useDialog } from '../../components/Dialog';
import { Empty, SubScreen } from '../../components/layout';

export function BackupsScreen() {
  const store = useStore();
  const dialog = useDialog();
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const refresh = () => {
    store
      .listBackups()
      .then(setList)
      .catch(() => setList([]));
  };
  useEffect(refresh, []);

  const restore = async (b: BackupInfo) => {
    const ok = await dialog.confirm({
      title: 'Restore this backup?',
      message: `From ${mediumDateTime(b.savedAt)} with ${plural(b.workouts, 'workout')}. Your current data is saved as another backup first.${openWorkoutWarning(store.data.active)}`,
      confirm: 'Restore',
      destructive: true,
    });
    if (!ok) return;
    try {
      if (!(await store.restoreBackup(b.key))) {
        await dialog.alert("This backup can't be read");
        return;
      }
    } catch (err) {
      await dialog.alert("Couldn't restore", `Nothing was changed. (${err instanceof Error ? err.message : 'unknown error'})`);
      return;
    }
    refresh();
    await dialog.alert('Backup restored');
  };

  return (
    <SubScreen title="Automatic backups">
      <p class="muted small">
        Fivefold keeps a copy of your data each day you use it (the last {MAX_DAILY_BACKUPS}), plus a copy before any restore.
        They live on this iPhone only, so also export to Files now and then.
      </p>
      {list === null ? (
        <p class="muted">Loading…</p>
      ) : list.length === 0 ? (
        <Empty>No automatic backups yet.</Empty>
      ) : (
        <div class="list">
          {list.map((b) => (
            <button type="button" class="row" key={b.key} onClick={() => restore(b)}>
              <span class="grow">
                {mediumDateTime(b.savedAt)}
                <span class="row-sub">
                  {b.kind === 'before-restore' ? 'Before a restore' : 'Daily'} · {plural(b.workouts, 'workout')}
                </span>
              </span>
              <span class="row-add">Restore</span>
            </button>
          ))}
        </div>
      )}
    </SubScreen>
  );
}
