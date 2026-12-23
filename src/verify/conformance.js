// The harness that runs the routes against each other over a corpus.
//
// For each case it builds readings from a seed, closes by elimination, and then takes whichever of
// the other routes the case is in the regime for: determinants where the system is small enough to
// expand, projection where every unknown is read. Each answer also goes through the gate. A case
// where two routes differ by a gram is printed with the seed that produced it.
//
// The gate reports two different things and the harness keeps them apart. A statement broken or a
// period unaccounted is a defect in an answer. A mass below zero is a statement about the readings:
// they are jointly impossible, and no answer that satisfies the statements as equalities can be
// non-negative. Readings a corpus moved far outside their tolerance are expected to produce the
// second and never the first.

import { isRefusal } from '../errors.js';
import { ledger } from '../mass/matrix.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { runOf } from '../period/sequence.js';
import { generateObservations, scaleFor } from '../generator/observations.js';
import { gate } from './conservation.js';
import { compare as compareDeterminants, ORDER_LIMIT } from './cramer.js';
import { compare as compareProjection, applies as projectionApplies } from './projection.js';

/** One case: a seed, the readings it makes, and what each route said about them. */
export function runCase(document, { seed = 1, periods = 1, coverage = 1000000, wild = 0, limit = ORDER_LIMIT } = {}) {
  const run = runOf(document, { count: periods });
  const register = generateObservations(document, run, {
    seed,
    scale: scaleFor(seed),
    coverage,
    wild,
  });
  if (isRefusal(register)) {
    return Object.freeze({ seed, taken: false, reason: register.reason, facts: register.facts });
  }
  const system = buildSystem(document, run);
  const book = ledger();
  const closing = closeRun(system, register, { book });
  if (isRefusal(closing)) {
    return Object.freeze({ seed, taken: false, reason: closing.reason, facts: closing.facts });
  }
  const outcome = gate(system, closing.values);
  const determinants = compareDeterminants(system, register, closing, { limit });
  const projection = projectionApplies(system, register)
    ? compareProjection(system, register, closing)
    : { taken: false, reason: 'not every unknown is read' };
  return Object.freeze({
    seed,
    taken: true,
    unknowns: system.variables.count,
    statements: closing.statements,
    readings: register.count(),
    gate: outcome,
    determinants,
    projection,
    terms: book.terms,
    disagreements:
      (determinants.taken ? determinants.disagreements.length : 0) +
      (projection.taken ? projection.disagreements.length : 0),
  });
}

/** A corpus of cases over one document. */
export function runCorpus(document, { cases = 20, from = 1, ...options } = {}) {
  const results = [];
  for (let index = 0; index < cases; index += 1) {
    results.push(runCase(document, { ...options, seed: from + index }));
  }
  const taken = results.filter((entry) => entry.taken);
  return Object.freeze({
    cases: results.length,
    taken: taken.length,
    skipped: results.length - taken.length,
    byDeterminants: taken.filter((entry) => entry.determinants.taken).length,
    byProjection: taken.filter((entry) => entry.projection.taken).length,
    gated: taken.filter((entry) => entry.gate.passes).length,
    disagreements: Object.freeze(taken.filter((entry) => entry.disagreements > 0)),
    failedGate: Object.freeze(taken.filter((entry) => !entry.gate.passes)),
    defective: Object.freeze(
      taken.filter(
        (entry) => entry.gate.broken.length > 0 || entry.gate.unaccounted.length > 0,
      ),
    ),
    infeasible: Object.freeze(
      taken.filter(
        (entry) =>
          entry.gate.negative.length > 0 &&
          entry.gate.broken.length === 0 &&
          entry.gate.unaccounted.length === 0,
      ),
    ),
    results: Object.freeze(results),
  });
}

/** The one line a command prints about a corpus. */
export function describeCorpus(summary) {
  const parts = [
    `${summary.taken} of ${summary.cases} cases taken`,
    `${summary.byDeterminants} against determinants`,
    `${summary.byProjection} against projection`,
    `${summary.gated} through the gate`,
  ];
  if (summary.disagreements.length > 0) {
    parts.push(`${summary.disagreements.length} disagreements`);
  }
  if (summary.defective.length > 0) parts.push(`${summary.defective.length} answers defective`);
  if (summary.infeasible.length > 0) {
    parts.push(`${summary.infeasible.length} sets of readings jointly impossible`);
  }
  return parts.join(', ');
}
