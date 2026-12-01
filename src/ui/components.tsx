import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Store } from '../store';
import type { WeightUnit } from '../model';
import { clean, loadLabel, parseNumber, platesPerSide } from '../engine';

// ---------------------------------------------------------------- contexts

export const StoreContext = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(StoreContext);

export type Route =
  | { kind: 'lift'; id: string }
  | { kind: 'session'; id: string }
  | { kind: 'addLift'; workoutIndex: number }
  | { kind: 'bodyWeights' }
  | { kind: 'plates' }
  | { kind: 'backups' }
  | { kind: 'about' };

export interface Nav {
  push: (r: Route) => void;
  pop: () => void;
}
export const NavContext = createContext<Nav>({ push: () => undefined, pop: () => undefined });
export const useNav = () => useContext(NavContext);

// ---------------------------------------------------------------- dialogs

export interface DialogOptions {
  title: string;
  message?: string;
  confirm?: string;
  cancel?: string | null;
  destructive?: boolean;
  /** Ask for a number; the resolved value is the parsed number. */
  numberInput?: { label: string; initial?: string };
}

type DialogResult = boolean | number | null;
interface DialogApi {
  show: (o: DialogOptions) => Promise<DialogResult>;
}
const DialogContext = createContext<DialogApi>({ show: async () => false });

export function useDialog() {
  const api = useContext(DialogContext);
  return {
    confirm: (o: DialogOptions) => api.show(o).then((r) => r === true),
    alert: (title: string, message?: string) => api.show({ title, message, confirm: 'OK', cancel: null }).then(() => undefined),
    askNumber: (o: DialogOptions & { numberInput: NonNullable<DialogOptions['numberInput']> }) =>
      api.show(o).then((r) => (typeof r === 'number' ? r : null)),
  };
}

export function DialogHost({ children }: { children: ComponentChildren }) {
  const [current, setCurrent] = useState<{ o: DialogOptions; resolve: (r: DialogResult) => void } | null>(null);
  const [text, setText] = useState('');
  const api: DialogApi = {
    show: (o) => new Promise((resolve) => {
      setText(o.numberInput?.initial ?? '');
      setCurrent({ o, resolve });
    }),
  };
  const close = (r: DialogResult) => {
    current?.resolve(r);
    setCurrent(null);
  };
  const submit = () => {
    if (!current) return;
    if (current.o.numberInput) {
      const n = parseNumber(text);
      if (n === null) return;
      close(n);
    } else close(true);
  };
  const o = current?.o;
  return (
    <DialogContext.Provider value={api}>
      {children}
      {o && (
        <div class="backdrop" onClick={(e) => { if (e.target === e.currentTarget && o.cancel !== null) close(null); }}>
          <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title">
            <h2 id="dlg-title">{o.title}</h2>
            {o.message && <p>{o.message}</p>}
            {o.numberInput && (
              <div class="list" style={{ marginBottom: '14px' }}>
                <label class="row">
                  <span class="grow">{o.numberInput.label}</span>
                  <input
                    class="field"
                    inputMode="decimal"
                    autoFocus
                    value={text}
                    onInput={(e) => setText((e.target as HTMLInputElement).value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                    aria-label={o.numberInput.label}
                  />
                </label>
              </div>
            )}
            <div class="actions">
              <button class={`btn block ${o.destructive ? 'danger' : 'primary'}`} onClick={submit}
                disabled={!!o.numberInput && parseNumber(text) === null}>
                {o.confirm ?? 'OK'}
              </button>
              {o.cancel !== null && (
                <button class="btn block" onClick={() => close(null)}>{o.cancel ?? 'Cancel'}</button>
              )}
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

// ---------------------------------------------------------------- icons

const PATHS: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  program: 'M4 5h16M4 12h16M4 19h10',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  chart: 'M4 19h16M5 16l4-5 4 3 6-8',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z',
  back: 'M15 5l-7 7 7 7',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  check: 'M5 12.5l4.5 4.5L19 7',
  plus: 'M12 5v14M5 12h14',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  up: 'M12 19V5M6 11l6-6 6 6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
};

export function Icon({ name, size = 22 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

// ---------------------------------------------------------------- layout

export function TopBar({ title, left, right }: { title: string; left?: ComponentChildren; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      <div class="side">{left}</div>
      <h1>{title}</h1>
      <div class="side right">{right}</div>
    </header>
  );
}

export function BackButton({ label = 'Back' }: { label?: string }) {
  const nav = useNav();
  return (
    <button class="btn text" onClick={nav.pop} aria-label={label} style={{ paddingLeft: 0 }}>
      <Icon name="back" /> {label}
    </button>
  );
}

export function Card({ children, class: cls = '' }: { children: ComponentChildren; class?: string }) {
  return <div class={`card ${cls}`}>{children}</div>;
}

export function SectionTitle({ children }: { children: ComponentChildren }) {
  return <div class="section-title">{children}</div>;
}

// ---------------------------------------------------------------- controls

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button class="toggle" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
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

export function Stepper({ value, onChange, min, max, step = 1, label }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; label: string;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 1000) / 1000)));
  return (
    <span class="stepper">
      <button aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - step)}>−</button>
      <button aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + step)}>+</button>
    </span>
  );
}

export function StepperRow({ label, value, display, ...rest }: {
  label: string; value: number; display?: string; onChange: (v: number) => void; min: number; max: number; step?: number;
}) {
  return (
    <div class="row">
      <span class="grow">{label}</span>
      <span class="value">{display ?? value}</span>
      <Stepper label={label} value={value} {...rest} />
    </div>
  );
}

/** A number typed by the user, saved when they leave the field. */
export function NumberField({ value, onCommit, label, min = 0, max = 10000, class: cls = 'field', unit }: {
  value: number; onCommit: (v: number) => void; label: string; min?: number; max?: number; class?: string; unit?: string;
}) {
  const [text, setText] = useState(clean(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(clean(value)); }, [value]);
  const commit = () => {
    focused.current = false;
    const n = parseNumber(text);
    if (n !== null && n >= min && n <= max && n !== value) onCommit(n);
    // Show what was actually stored (the store may round or clamp it); the effect only runs when the value changes.
    setText(clean(value));
  };
  return (
    <span class="hstack" style={{ gap: '4px' }}>
      <input
        class={cls}
        inputMode="decimal"
        enterKeyHint="done"
        value={text}
        aria-label={label}
        onFocus={(e) => { focused.current = true; (e.target as HTMLInputElement).select(); }}
        onInput={(e) => setText((e.target as HTMLInputElement).value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      />
      {unit && <span class="muted">{unit}</span>}
    </span>
  );
}

export function NumberRow(props: { label: string; value: number; onCommit: (v: number) => void; unit?: string; min?: number; max?: number }) {
  return (
    <label class="row">
      <span class="grow">{props.label}</span>
      <NumberField {...props} />
    </label>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- domain widgets

export function SetButton({ reps, target, onTap, small }: { reps: number | null; target: number; onTap: () => void; small?: boolean }) {
  const state = reps === null ? '' : reps >= target ? 'full' : reps > 0 ? 'partial' : 'zero';
  const label = reps === null ? `Set not logged, target ${target} reps` : `${reps} of ${target} reps`;
  return (
    <button class={`set-btn ${state} ${small ? 'small' : ''}`} onClick={onTap} aria-label={label}>
      {reps ?? target}
    </button>
  );
}

function plateColor(plate: number, unit: WeightUnit): string {
  const kg = unit === 'kg' ? plate : plate / 2.20462;
  if (kg >= 23) return '#e34545';
  if (kg >= 18) return '#407ef2';
  if (kg >= 13) return '#fad140';
  if (kg >= 8) return '#4cbf66';
  if (kg >= 4) return '#ebebeb';
  return '#b3b3b3';
}

export function PlateBar({ total, bar, plates, unit }: { total: number; bar: number; plates: number[]; unit: WeightUnit }) {
  const load = platesPerSide(total, bar, plates);
  const biggest = Math.max(1, ...plates);
  const plate = (p: number, i: number) => (
    <div key={i} class="plate" style={{
      height: `${Math.min(128, 34 + 94 * (p / biggest))}px`,
      width: `${p >= biggest * 0.4 ? 16 : 10}px`,
      background: plateColor(p, unit),
    }}>{clean(p)}</div>
  );
  return (
    <div role="img" aria-label={`${clean(total)} ${unit}: ${load.plates.length ? `${load.plates.map(clean).join(', ')} per side` : 'empty bar'}`}>
      <div class="plate-bar" aria-hidden="true">
        <div class="sleeve" />
        {[...load.plates].reverse().map(plate)}
        <div class="collar" />
        <div class="shaft" />
        <div class="collar" />
        {load.plates.map(plate)}
        <div class="sleeve" />
      </div>
      <div class="center muted small">{loadLabel(total, bar, unit)}</div>
      {load.remainder > 0 && (
        <div class="center tiny" style={{ color: 'var(--miss)', marginTop: '4px' }}>
          Your plates can't make this exactly ({clean(load.remainder)} {unit} per side short).
        </div>
      )}
    </div>
  );
}

export interface Point { t: number; v: number }

export function LineChart({ points, unit, height = 180 }: { points: Point[]; unit: string; height?: number }) {
  if (points.length === 0) return null;
  const W = 340, H = height, padL = 34, padR = 10, padT = 10, padB = 22;
  const ts = points.map((p) => p.t), vs = points.map((p) => p.v);
  const t0 = Math.min(...ts), t1 = Math.max(...ts);
  let v0 = Math.min(...vs), v1 = Math.max(...vs);
  if (v1 - v0 < 1) { v0 -= 2.5; v1 += 2.5; }
  const pad = (v1 - v0) * 0.1;
  v0 = Math.max(0, v0 - pad); v1 += pad;
  const x = (t: number) => padL + (t1 === t0 ? (W - padL - padR) / 2 : ((t - t0) / (t1 - t0)) * (W - padL - padR));
  const y = (v: number) => padT + (1 - (v - v0) / (v1 - v0)) * (H - padT - padB);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const last = points[points.length - 1]!;
  const ticks = [v0, (v0 + v1) / 2, v1];
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Chart of ${points.length} entries, from ${clean(points[0]!.v)} to ${clean(last.v)} ${unit}`}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" />
          <text x={padL - 6} y={y(v) + 3} text-anchor="end">{Math.round(v)}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      {points.length <= 60 && points.map((p, i) => <circle key={i} cx={x(p.t)} cy={y(p.v)} r="3" fill="var(--accent)" />)}
      <text x={padL} y={H - 6}>{fmt(t0)}</text>
      <text x={W - padR} y={H - 6} text-anchor="end">{fmt(t1)}</text>
    </svg>
  );
}

export type Range = '3M' | '6M' | '1Y' | 'All';
export const RANGES: { value: Range; label: string }[] = ['3M', '6M', '1Y', 'All'].map((v) => ({ value: v as Range, label: v }));
export function rangeStart(r: Range, now: number): number {
  const d = new Date(now);
  if (r === '3M') d.setMonth(d.getMonth() - 3);
  else if (r === '6M') d.setMonth(d.getMonth() - 6);
  else if (r === '1Y') d.setFullYear(d.getFullYear() - 1);
  else return 0;
  return d.getTime();
}

export function formatDuration(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
