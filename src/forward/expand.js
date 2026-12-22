// A requirement taken one demanded stream at a time, for one gram each, and recombined.
//
// The statements a requirement is solved against are linear, so the answer for a demand is the sum
// of the answers for each gram of it. One stream is taken for a gram with every other product
// standing at nothing, which is a plant the statements still pin; adding those answers back in the
// proportions of the demand gives the same flows as solving the demand whole, by a different set of
// eliminations, and a disagreement between them is a defect. The per-gram answers are also the
// figure a plant quotes with: how much virgin material a gram of finished product takes once what
// comes back is counted.

import { isRefusal, refuse } from '../errors.js';
import { ZERO, add, mul, fromInt, equals, div } from '../mass/rational.js';
import { ledger } from '../mass/matrix.js';
import { requirementFor } from './requirement.js';
import { productStreams } from '../plant/topology.js';

const UNIT = 1000000;

/**
 * The flows one demanded stream takes on its own, per gram carried. Solved at a round quantity and
 * divided, so the figure is exact rather than scaled from one gram of a lumpy recipe.
 */
export function unitRequirement(document, streamId, { book = ledger() } = {}) {
  const demand = {};
  for (const stream of productStreams(document)) demand[stream.id] = 0;
  demand[streamId] = UNIT;
  const solved = requirementFor(document, demand, { book });
  if (isRefusal(solved)) return solved;
  const perGram = new Map();
  for (const [name, value] of solved.flows) perGram.set(name, div(value, fromInt(UNIT)));
  return Object.freeze({ stream: streamId, perGram, book });
}

/** The per-gram answers for each demanded stream, combined by the demand. */
export function combinedRequirement(document, demand, { book = ledger() } = {}) {
  const parts = [];
  for (const streamId of Object.keys(demand).sort()) {
    const unit = unitRequirement(document, streamId, { book });
    if (isRefusal(unit)) {
      return refuse('a demanded stream does not pin the plant on its own', {
        stream: streamId,
        reason: unit.reason,
        facts: unit.facts,
      });
    }
    parts.push({ stream: streamId, quantity: demand[streamId], unit });
  }
  const flows = new Map();
  for (const stream of document.streams) flows.set(stream.id, ZERO);
  for (const part of parts) {
    for (const [name, perGram] of part.unit.perGram) {
      flows.set(name, add(flows.get(name), mul(perGram, fromInt(part.quantity))));
    }
  }
  return Object.freeze({ flows, parts: Object.freeze(parts), book });
}

/** The two routes to a requirement, compared flow by flow. */
export function agree(document, demand, { book = ledger() } = {}) {
  const whole = requirementFor(document, demand, { book });
  if (isRefusal(whole)) return Object.freeze({ compared: 0, disagreements: [], refused: whole });
  const combined = combinedRequirement(document, demand, { book });
  if (isRefusal(combined)) return Object.freeze({ compared: 0, disagreements: [], refused: combined });
  const disagreements = [];
  for (const stream of document.streams) {
    const left = whole.flows.get(stream.id) ?? ZERO;
    const right = combined.flows.get(stream.id) ?? ZERO;
    if (!equals(left, right)) {
      disagreements.push(Object.freeze({ stream: stream.id, whole: left, combined: right }));
    }
  }
  return Object.freeze({
    compared: document.streams.length,
    disagreements: Object.freeze(disagreements),
    whole,
    combined,
    book,
  });
}

/**
 * What a gram of a demanded stream draws across the boundary of the plant, which is the figure a
 * quotation is built on.
 */
export function intensityOf(document, streamId, { book = ledger() } = {}) {
  const unit = unitRequirement(document, streamId, { book });
  if (isRefusal(unit)) return unit;
  const entering = [];
  const lost = [];
  for (const stream of document.streams) {
    const value = unit.perGram.get(stream.id) ?? ZERO;
    if (document.node(stream.from).kind === 'source') {
      entering.push(Object.freeze({ stream: stream.id, material: stream.material, perGram: value }));
    }
    if (document.node(stream.to).loss === true) {
      lost.push(Object.freeze({ stream: stream.id, material: stream.material, perGram: value }));
    }
  }
  return Object.freeze({
    stream: streamId,
    entering: Object.freeze(entering),
    lost: Object.freeze(lost),
    book,
  });
}
