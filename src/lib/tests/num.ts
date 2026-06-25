// Precise numeric helpers for the test calc engines. decimal.js avoids float drift in
// density ratios, regression sums, and rounding to a standard's required precision.
import Decimal from "decimal.js";

Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

/** Round to a fixed number of decimal places (half-up), returning a plain number. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return NaN;
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

/** Round to the nearest multiple of `step` (e.g. 0.5 lb/ft³, 0.008 g/cm³). */
export function roundToStep(value: number, step: number): number {
  if (!Number.isFinite(value) || step <= 0) return value;
  return new Decimal(value).div(step).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(step).toNumber();
}

/** numer / denom × 100, guarding division by zero. */
export function pct(numer: number, denom: number): number {
  if (denom === 0) return NaN;
  return new Decimal(numer).div(denom).times(100).toNumber();
}

/** Arithmetic mean with Decimal summation. */
export function mean(xs: number[]): number {
  if (!xs.length) return NaN;
  const sum = xs.reduce((acc, x) => acc.plus(x), new Decimal(0));
  return sum.div(xs.length).toNumber();
}

export { Decimal };
