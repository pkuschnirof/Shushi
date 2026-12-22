// A set of readings over a run, built from a seed.
//
// The flows are first solved forward from a demand, so they satisfy every statement of the document
// exactly; each reading is then that flow moved by a figure drawn inside the tolerance of the source
// taking it, and a stated number of readings are moved well outside it. The run is read in full and
// readings are then dropped while the statements still reach every unknown, which is what makes a
// corpus of partly read plants rather than a corpus of fully read ones.

import { isRefusal, UsageError } from '../errors.js';
import { ZERO, fromInt, mul, div, add, roundToInt } from '../mass/rational.js';
import { ledger } from '../mass/matrix.js';
import { PPM } from '../mass/quantity.js';
import { createRegister } from '../measure/register.js';
import { streamObservation, stockObservation } from '../measure/observation.js';
import { requirementFor } from '../forward/requirement.js';
import { productStreams } from '../plant/topology.js';
import { buildSystem } from '../system/build.js';
import { determinacy } from '../system/observability.js';
import { sequence } from './random.js';

function trueFlows(document, { seed, scale }) {
  const draw = sequence(seed);
  const products = productStreams(document);
  if (products.length === 0) throw new UsageError('a document nothing leaves as product');
  const demand = {};
  for (const stream of products) demand[stream.id] = scale * draw.between(1, 4);
  return requirementFor(document, demand, { book: ledger() });
}

function disturb(draw, value, toleranceRelative, wild) {
  const span = wild ? toleranceRelative * 12 : toleranceRelative;
  const offset = draw.between(-span, span);
  const moved = add(value, div(mul(value, fromInt(offset)), fromInt(PPM)));
  const quantity = Number(roundToInt(moved));
  return quantity < 0 ? 0 : quantity;
}

/**
 * Readings over a run. `coverage` is the share of readings kept, in parts per million; `wild` is how
 * many readings are moved far outside the tolerance of their source.
 */
export function generateObservations(document, run, { seed = 1, scale = 1000000, coverage = 1000000, wild = 0 } = {}) {
  const flows = trueFlows(document, { seed, scale });
  if (isRefusal(flows)) return flows;
  const draw = sequence(seed + 7);
  const sources = document.sources;
  const candidates = [];
  for (const period of run.periods) {
    for (const stream of document.streams) {
      candidates.push({
        subject: 'stream',
        stream: stream.id,
        period: period.id,
        value: flows.flows.get(stream.id) ?? ZERO,
      });
    }
    for (const holding of document.holdings) {
      candidates.push({
        subject: 'stock',
        node: holding.node,
        material: holding.material,
        period: period.id,
        value: fromInt(document.openingOf(holding.node, holding.material)),
      });
    }
  }
  const wildAt = new Set(draw.shuffled(candidates.map((_, index) => index)).slice(0, wild));
  const register = createRegister(document);
  candidates.forEach((candidate, index) => {
    const source = draw.pick(sources);
    const grams = disturb(draw, candidate.value, source.toleranceRelative, wildAt.has(index));
    if (candidate.subject === 'stream') {
      register.add(
        streamObservation({ stream: candidate.stream, source: source.id, period: candidate.period, grams }),
        `generated reading ${index}`,
      );
      return;
    }
    register.add(
      stockObservation({
        node: candidate.node,
        material: candidate.material,
        source: source.id,
        period: candidate.period,
        grams,
      }),
      `generated reading ${index}`,
    );
  });
  if (coverage >= PPM) return register;
  return thin(document, run, register, { coverage, seed });
}

/** Drop readings while the statements still reach every unknown. */
export function thin(document, run, register, { coverage = 800000, seed = 1 } = {}) {
  const system = buildSystem(document, run);
  const draw = sequence(seed + 31);
  const target = Math.max(1, Math.floor((register.count() * coverage) / PPM));
  let kept = register;
  for (const observation of draw.shuffled(register.all())) {
    if (kept.count() <= target) break;
    const candidate = kept.without(observation);
    const read = new Set();
    for (const name of system.variables.names) {
      if (candidate.of(name).length > 0) read.add(system.variables.positionOf(name));
    }
    if (determinacy(system, read, ledger()).undetermined.size === 0) kept = candidate;
  }
  return kept;
}

/** The demand a corpus is built on, scaled by the seed so no two cases carry the same mass. */
export function scaleFor(seed, base = 1000000) {
  const draw = sequence(seed);
  return base * draw.between(1, 9);
}
