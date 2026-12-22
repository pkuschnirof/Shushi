// What a measurement source contributes to a closing. A source declares one figure, a relative
// tolerance in parts per million, and everything the closing does with its observations follows
// from that figure: the deviation it attributes to an observation of a given size, and the weight
// the adjustment of that observation carries against the adjustments of the others.

import { deviationOf, weightOf, standardised, isWithinTolerance } from '../mass/quantity.js';
import { toDecimal } from '../mass/rational.js';

export function deviationFor(document, sourceId, observedGrams) {
  return deviationOf(observedGrams, document.source(sourceId).toleranceRelative);
}

export function weightFor(document, sourceId, observedGrams) {
  return weightOf(observedGrams, document.source(sourceId).toleranceRelative);
}

export function standardisedFor(document, sourceId, observedGrams, adjustment) {
  return standardised(adjustment, observedGrams, document.source(sourceId).toleranceRelative);
}

export function withinToleranceFor(document, sourceId, observedGrams, adjustment) {
  return isWithinTolerance(adjustment, observedGrams, document.source(sourceId).toleranceRelative);
}

/** The sources a document states, with the deviation each gives an observation of a stated size. */
export function describeSources(document, atGrams = 1000000) {
  return Object.freeze(
    document.sources.map((source) =>
      Object.freeze({
        id: source.id,
        label: source.label,
        toleranceRelative: source.toleranceRelative,
        deviationAt: toDecimal(deviationOf(atGrams, source.toleranceRelative), 1),
      }),
    ),
  );
}

/** The tightest and loosest tolerance in the document, which bound every adjustment it can make. */
export function toleranceRange(document) {
  const figures = document.sources.map((source) => source.toleranceRelative);
  return Object.freeze({ tightest: Math.min(...figures), loosest: Math.max(...figures) });
}
