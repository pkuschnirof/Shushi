// A period is a half-open window of integer minutes from the document's origin. Every figure a
// closing reports belongs to exactly one period, and a period is named, not computed.

import { UsageError } from '../errors.js';

export function lengthOf(period) {
  return period.to - period.from;
}

export function contains(period, minute) {
  return minute >= period.from && minute < period.to;
}

export function overlaps(a, b) {
  return a.from < b.to && b.from < a.to;
}

/** The period a minute falls in, or null when it falls in none of the document's periods. */
export function periodAt(document, minute) {
  if (!Number.isSafeInteger(minute)) throw new UsageError(`a minute that is not an integer: ${minute}`);
  for (const period of document.periods) {
    if (contains(period, minute)) return period;
  }
  return null;
}

export function positionOf(document, periodId) {
  const position = document.periods.findIndex((period) => period.id === periodId);
  if (position < 0) throw new UsageError(`no period named ${periodId}`);
  return position;
}

/** The period before this one in the document, or null when it is the first. */
export function periodBefore(document, periodId) {
  const position = positionOf(document, periodId);
  return position === 0 ? null : document.periods[position - 1];
}

export function periodAfter(document, periodId) {
  const position = positionOf(document, periodId);
  return position === document.periods.length - 1 ? null : document.periods[position + 1];
}

/** Whether two periods in the document meet with no gap between them. */
export function abut(a, b) {
  return a.to === b.from;
}

export function encode(period) {
  return `${period.id}[${period.from},${period.to})`;
}
