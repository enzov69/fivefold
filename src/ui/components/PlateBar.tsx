import { loadLabel, platesPerSide } from '../../domain/plates';
import type { WeightUnit } from '../../domain/types';
import { convert } from '../../domain/units';
import { clean } from '../../lib/numbers';

const MAX_PLATE_HEIGHT = 128;
const MIN_PLATE_HEIGHT = 34;

/** Colour by size (in kg), like the usual competition colours. Smallest first match wins from the top. */
const PLATE_COLOURS: readonly [minKg: number, className: string][] = [
  [23, 'plate-red'],
  [18, 'plate-blue'],
  [13, 'plate-yellow'],
  [8, 'plate-green'],
  [4, 'plate-white'],
  [0, 'plate-grey'],
];

function colourClass(plate: number, unit: WeightUnit): string {
  const kg = convert(plate, unit, 'kg');
  return PLATE_COLOURS.find(([min]) => kg >= min)?.[1] ?? 'plate-grey';
}

/** A drawing of the loaded bar, with the plates per side written out underneath. */
export function PlateBar({
  total,
  bar,
  plates,
  unit,
}: {
  total: number;
  bar: number;
  plates: readonly number[];
  unit: WeightUnit;
}) {
  const load = platesPerSide(total, bar, plates);
  const biggest = Math.max(1, ...plates);
  const label = loadLabel(total, bar, unit, plates);
  const plate = (p: number, i: number) => (
    <div
      key={i}
      class={`plate ${colourClass(p, unit)}${p >= biggest * 0.4 ? '' : ' thin'}`}
      style={{
        height: `${Math.min(MAX_PLATE_HEIGHT, MIN_PLATE_HEIGHT + (MAX_PLATE_HEIGHT - MIN_PLATE_HEIGHT) * (p / biggest))}px`,
      }}
    >
      {clean(p)}
    </div>
  );
  return (
    <figure class="plate-figure" aria-label={`${clean(total)} ${unit}: ${label}`}>
      <div class={load.plates.length ? 'plate-bar' : 'plate-bar bare'} aria-hidden="true">
        <div class="sleeve" />
        {[...load.plates].reverse().map(plate)}
        <div class="collar" />
        <div class="shaft" />
        <div class="collar" />
        {load.plates.map(plate)}
        <div class="sleeve" />
      </div>
      <figcaption class="center muted small">{label}</figcaption>
      {load.remainder > 0 && (
        <p class="center tiny warn-text">
          Your plates can't make this exactly ({clean(load.remainder)} {unit} per side short).
        </p>
      )}
    </figure>
  );
}
