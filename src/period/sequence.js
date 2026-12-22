// A run of consecutive periods, which is what a closing is taken over. The closing stock of a
// store in one period is the opening stock of the next, so a run of periods is one system rather
// than a sequence of independent ones, and the figure that enters at the head of the run is the
// stock the document declares.

import { UsageError } from '../errors.js';
import { positionOf, abut } from './window.js';

/**
 * The periods from the named one, inclusive, for the given count. Refuses a run that leaves the
 * document, and states where a gap falls when the periods do not abut.
 */
export function runOf(document, { from, count = 1 }) {
  const head = from === undefined ? document.periods[0].id : from;
  const position = positionOf(document, head);
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new UsageError(`a run of ${count} periods`);
  }
  if (position + count > document.periods.length) {
    throw new UsageError(
      `a run of ${count} periods from ${head} leaves the document, which states ${document.periods.length - position} from there`,
    );
  }
  const periods = document.periods.slice(position, position + count);
  const gaps = [];
  for (let index = 1; index < periods.length; index += 1) {
    if (!abut(periods[index - 1], periods[index])) {
      gaps.push(Object.freeze({ after: periods[index - 1].id, before: periods[index].id }));
    }
  }
  return Object.freeze({
    periods: Object.freeze(periods),
    head: periods[0].id,
    tail: periods[periods.length - 1].id,
    gaps: Object.freeze(gaps),
    from: periods[0].from,
    to: periods[periods.length - 1].to,
  });
}

/** Whether the run starts at the first period the document states, which is where stock is given. */
export function startsAtOrigin(document, run) {
  return document.periods[0].id === run.head;
}

/**
 * The stock each holding opens the run with. At the origin this is the document's declaration; from
 * anywhere else the caller states it, because the periods before the run were closed elsewhere.
 */
export function openingStock(document, run, stated = {}) {
  const opening = new Map();
  for (const holding of document.holdings) {
    const tag = `${holding.node}/${holding.material}`;
    const given = stated[tag];
    if (given !== undefined) {
      if (!Number.isSafeInteger(given) || given < 0) {
        throw new UsageError(`an opening stock for ${tag} that is not a count of grams: ${given}`);
      }
      opening.set(tag, given);
      continue;
    }
    if (startsAtOrigin(document, run)) {
      opening.set(tag, document.openingOf(holding.node, holding.material));
      continue;
    }
    throw new UsageError(
      `a run from ${run.head} with no opening stock stated for ${tag}, which the document states only at ${document.periods[0].id}`,
    );
  }
  return opening;
}

export function describeRun(run) {
  return `${run.head}..${run.tail} (${run.periods.length} periods, minutes ${run.from} to ${run.to})`;
}
