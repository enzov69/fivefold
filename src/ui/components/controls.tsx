/** Form controls: switches, steppers, number fields and segmented pickers. */

import { useEffect, useRef, useState } from 'preact/hooks';
import { clamp, clean, parseNumber, tidy } from '../../lib/numbers';

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      class="toggle"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  );
}

export function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div class="row">
      <span class="grow">{label}</span>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

interface StepperProps {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  /** What's being changed, for screen readers ("Sets"). */
  label: string;
}

export function Stepper({ value, onChange, min, max, step = 1, label }: StepperProps) {
  const set = (v: number) => onChange(clamp(tidy(v), min, max));
  return (
    <span class="stepper">
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - step)}>
        −
      </button>
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + step)}>
        +
      </button>
    </span>
  );
}

export function StepperRow({ label, display, ...rest }: StepperProps & { display?: string }) {
  return (
    <div class="row">
      <span class="grow">{label}</span>
      <span class="value" aria-live="polite">
        {display ?? rest.value}
      </span>
      <Stepper label={label} {...rest} />
    </div>
  );
}

interface NumberFieldProps {
  value: number;
  onCommit: (v: number) => void;
  label: string;
  min?: number;
  max?: number;
  unit?: string;
  class?: string;
}

/** A number typed by the person, saved when they leave the field. Out-of-range input is put back. */
export function NumberField({
  value,
  onCommit,
  label,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  unit,
  class: cls,
}: NumberFieldProps) {
  const [text, setText] = useState(clean(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(clean(value));
  }, [value]);
  const commit = () => {
    focused.current = false;
    const n = parseNumber(text);
    if (n !== null && n >= min && n <= max && n !== value) onCommit(n);
    // Show what was stored (the store may round it); the effect above only runs when the value changes.
    setText(clean(value));
  };
  return (
    <span class="number-field">
      <input
        class={cls ?? 'field'}
        inputMode="decimal"
        enterKeyHint="done"
        value={text}
        aria-label={unit ? `${label} (${unit})` : label}
        onFocus={(e) => {
          focused.current = true;
          e.currentTarget.select();
        }}
        onInput={(e) => setText(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {unit && <span class="muted">{unit}</span>}
    </span>
  );
}

export function NumberRow(props: NumberFieldProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is inside NumberField
    <label class="row">
      <span class="grow">{props.label}</span>
      <NumberField {...props} />
    </label>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
