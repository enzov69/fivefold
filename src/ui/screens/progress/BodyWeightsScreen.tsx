import { useStore } from '../../../app/context';
import { movingAverage } from '../../../domain/stats';
import { formatWeight, mediumDate } from '../../../lib/format';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Empty, Stat, Stats, StatWeight, SubScreen } from '../../components/layout';

export function BodyWeightsScreen() {
  const store = useStore();
  const dialog = useDialog();
  const entries = [...store.data.bodyWeights].reverse();
  const latest = entries[0];
  const average = movingAverage(store.data.bodyWeights.map((b) => ({ t: b.date, v: b.weight }))).at(-1);
  return (
    <SubScreen title="Body weight">
      {entries.length === 0 ? (
        <Empty icon="chart" title="No entries">
          Log your body weight from the Progress tab.
        </Empty>
      ) : (
        <>
          {latest && average && (
            <Stats>
              <Stat label="Latest" value={<StatWeight value={latest.weight} unit={store.unit} />} />
              <Stat label="7-day average" value={<StatWeight value={average.v} unit={store.unit} />} />
            </Stats>
          )}
          <div class="list">
            {entries.map((b) => (
              <div class="row" key={b.id}>
                <span class="grow">{mediumDate(b.date)}</span>
                <span class="value">{formatWeight(b.weight, store.unit)}</span>
                <button
                  type="button"
                  class="icon-btn danger"
                  aria-label={`Delete entry from ${mediumDate(b.date)}`}
                  onClick={async () => {
                    const ok = await dialog.confirm({ title: 'Delete this entry?', confirm: 'Delete', destructive: true });
                    if (ok) store.deleteBodyWeight(b.id);
                  }}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </SubScreen>
  );
}
