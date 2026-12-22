// Mass is an integer count of grams. A tolerance is a relative figure in parts per million, and the
// weight a measurement carries in a closing is derived from it as an exact rational.

import { UsageError } from '../errors.js';
import { rational, div, mul, fromInt, ZERO, cmp, toDecimal } from './rational.js';

export const PPM = 1000000;
const FLOOR_GRAMS = 1000;

export function grams(value) {
  if (!Number.isSafeInteger(value)) {
    throw new UsageError(`a mass that is not an integer count of grams: ${value}`);
  }
  return value;
}

export function nonNegativeGrams(value) {
  const g = grams(value);
  if (g < 0) throw new UsageError(`a negative mass: ${value}`);
  return g;
}

export function toRational(value) {
  return fromInt(grams(value));
}

/** The standard deviation a source attributes to an observation of this size, in grams. */
export function deviationOf(observedGrams, toleranceRelative) {
  if (!Number.isSafeInteger(toleranceRelative) || toleranceRelative <= 0) {
    throw new UsageError(`a tolerance that is not a positive count of parts per million: ${toleranceRelative}`);
  }
  const magnitude = Math.max(Math.abs(grams(observedGrams)), FLOOR_GRAMS);
  return div(mul(fromInt(magnitude), fromInt(toleranceRelative)), fromInt(PPM));
}

/** The weight the closing gives an observation: the reciprocal of its variance. */
export function weightOf(observedGrams, toleranceRelative) {
  const deviation = deviationOf(observedGrams, toleranceRelative);
  return div(rational(1n), mul(deviation, deviation));
}

/** An adjustment in units of the deviation the source declared. The figure a report ranks by. */
export function standardised(adjustment, observedGrams, toleranceRelative) {
  return div(adjustment, deviationOf(observedGrams, toleranceRelative));
}

export function isWithinTolerance(adjustment, observedGrams, toleranceRelative) {
  const deviation = deviationOf(observedGrams, toleranceRelative);
  const magnitude = cmp(adjustment, ZERO) < 0 ? mul(adjustment, fromInt(-1)) : adjustment;
  return cmp(magnitude, deviation) <= 0;
}

/** A mass held as a rational, printed in kilograms. */
export function asKilograms(mass) {
  return toDecimal(div(mass, fromInt(1000)), 3);
}

/** A mass held as a rational, printed in tonnes. */
export function asTonnes(mass) {
  return toDecimal(div(mass, fromInt(1000000)), 3);
}

export function kilograms(value) {
  return toDecimal(div(fromInt(grams(value)), fromInt(1000)), 3);
}

export function tonnes(value) {
  return toDecimal(div(fromInt(grams(value)), fromInt(1000000)), 3);
}
