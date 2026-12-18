import { useStore } from '../../../app/context';
import { formatWeight, mediumDate } from '../../../lib/format';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Empty, SubScreen } from '../../components/layout';

export function BodyWeightsScreen() {
  const store = useStore();
  const dialog = useDialog();
  const entries = [...store.data.bodyWeights].reverse();
  return (
    <SubScreen title="Body weight">
      {entries.length === 0 ? (
        <Empty icon="chart" title="No entries">
          Log your body weight from the Progress tab.
        </Empty>
      ) : (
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
      )}
    </SubScreen>
  );
}
