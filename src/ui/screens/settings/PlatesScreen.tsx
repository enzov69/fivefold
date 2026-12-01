import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { LIMITS } from '../../../domain/limits';
import { UNITS } from '../../../domain/units';
import { formatWeight } from '../../../lib/format';
import { parseNumber } from '../../../lib/numbers';
import { Icon } from '../../components/Icon';
import { ActionRow, Footnote, SubScreen } from '../../components/layout';

export function PlatesScreen() {
  const store = useStore();
  const { unit, plates } = store.settings;
  const [text, setText] = useState('');
  const value = parseNumber(text);
  const valid = value !== null && value >= LIMITS.plate.min && value <= LIMITS.plate.max;
  const save = (list: number[]) => store.updateSettings({ plates: list });
  const add = () => {
    if (!valid) return;
    save([...plates, value]);
    setText('');
  };

  return (
    <SubScreen title="Plates">
      <p class="muted small">The plate sizes you have, in {unit}. Weights are rounded so you can always load them with these.</p>
      <div class="list">
        {plates.map((p) => (
          <div class="row" key={p}>
            <span class="grow num">{formatWeight(p, unit)}</span>
            <button
              type="button"
              class="icon-btn danger"
              aria-label={`Remove ${formatWeight(p, unit)} plates`}
              disabled={plates.length <= 1}
              onClick={() => save(plates.filter((x) => x !== p))}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        ))}
        <div class="row">
          <input
            class="field wide start"
            inputMode="decimal"
            placeholder={`Add a plate size (${unit})`}
            aria-label={`New plate size in ${unit}`}
            value={text}
            onInput={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add();
            }}
          />
          <button type="button" class="btn pill primary" onClick={add} disabled={!valid || plates.length >= LIMITS.plateSizes}>
            Add
          </button>
        </div>
      </div>
      <div class="list spaced-top">
        <ActionRow label="Use standard plates" onClick={() => save([...UNITS[unit].defaultPlates])} />
      </div>
      <Footnote>Small plates (like 1.25 kg or 2.5 lb) let weights go up in smaller steps.</Footnote>
    </SubScreen>
  );
}
