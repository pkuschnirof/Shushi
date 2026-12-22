// An observation: one source's reading of one stream, or of one store's stock, over one period.
// Two sources may read the same thing and disagree; that is the normal case, not the exception, and
// the reading is kept exactly as it was taken.

import { UsageError } from '../errors.js';
import { grams, nonNegativeGrams } from '../mass/quantity.js';

export const SUBJECTS = Object.freeze(['stream', 'stock']);

function subjectTag(observation) {
  return observation.subject === 'stream'
    ? `stream:${observation.stream}`
    : `stock:${observation.node}/${observation.material}`;
}

/** An observation of a stream's total over a period. */
export function streamObservation({ stream, source, period, grams: quantity, at = null }) {
  return Object.freeze({
    subject: 'stream',
    stream,
    node: null,
    material: null,
    source,
    period,
    grams: nonNegativeGrams(quantity),
    at,
  });
}

/** An observation of the stock a store closes a period with, which is what a count produces. */
export function stockObservation({ node, material, source, period, grams: quantity, at = null }) {
  return Object.freeze({
    subject: 'stock',
    stream: null,
    node,
    material,
    source,
    period,
    grams: nonNegativeGrams(quantity),
    at,
  });
}

/** Check an observation against a document and return it, or throw what does not resolve. */
export function checkObservation(document, observation, where = 'an observation') {
  if (!SUBJECTS.includes(observation.subject)) {
    throw new UsageError(`${where} is of no subject the engine reads: ${observation.subject}`);
  }
  if (!document.hasSource(observation.source)) {
    throw new UsageError(`${where} names no measurement source: ${observation.source}`);
  }
  if (!document.hasPeriod(observation.period)) {
    throw new UsageError(`${where} names no period: ${observation.period}`);
  }
  grams(observation.grams);
  if (observation.subject === 'stream') {
    if (!document.hasStream(observation.stream)) {
      throw new UsageError(`${where} names no stream: ${observation.stream}`);
    }
    return observation;
  }
  if (!document.hasNode(observation.node)) {
    throw new UsageError(`${where} names no node: ${observation.node}`);
  }
  const node = document.node(observation.node);
  if (node.kind !== 'store') {
    throw new UsageError(`${where} reads stock at ${node.id}, which is not a store`);
  }
  if (!node.holds.includes(observation.material)) {
    throw new UsageError(
      `${where} reads ${observation.material} at ${node.id}, which does not hold it`,
    );
  }
  return observation;
}

/** The variable an observation reads, as the name the system gives it. */
export function variableOf(observation) {
  return observation.subject === 'stream'
    ? `stream:${observation.stream}@${observation.period}`
    : `stock:${observation.node}/${observation.material}@${observation.period}`;
}

export function encode(observation) {
  return `${observation.period} ${subjectTag(observation)} ${observation.source} ${observation.grams}`;
}

/** Observations in the one order every report and every system build walks them in. */
export function canonicalOrder(observations) {
  return Object.freeze(
    [...observations].sort(
      (a, b) =>
        a.period.localeCompare(b.period) ||
        a.subject.localeCompare(b.subject) ||
        subjectTag(a).localeCompare(subjectTag(b)) ||
        a.source.localeCompare(b.source) ||
        a.grams - b.grams,
    ),
  );
}

export { subjectTag };
