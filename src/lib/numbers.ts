/** Number helpers shared by the rules and the UI. Pure and locale-independent. */

/** Tolerance for comparing weights that went through floating-point arithmetic. */
export const EPSILON = 0.0001;

/** Removes floating-point noise such as 62.50000001. */
export const tidy = (value: number): number => Math.round(value * 1000) / 1000;

export function roundDown(value: number, step: number): number {
  if (step <= 0) return value;
  return tidy(Math.floor((value + EPSILON) / step) * step);
}

export function roundNearest(value: number, step: number): number {
  if (step <= 0) return value;
  return tidy(Math.round(value / step) * step);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rounds to an integer within range; non-numbers become `min`. */
export function clampInt(value: number, min: number, max: number): number {
  return clamp(Math.round(Number.isFinite(value) ? value : min), min, max);
}

/** 62.5 → "62.5", 60 → "60", 21.25 → "21.25". */
export function clean(value: number): string {
  const t = tidy(value);
  if (Number.isInteger(t)) return String(t);
  return t.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/** Parses typed numbers, accepting a comma as the decimal mark. Empty or invalid text gives null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  const n = Number(trimmed.replace(',', '.'));
  return trimmed !== '' && Number.isFinite(n) ? n : null;
}
