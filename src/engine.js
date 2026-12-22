// Document, readings and run in one object. Every command and every test reaches the engine through
// this: it holds no state of its own beyond the register it was given, and each call builds the
// system it needs from the document.

import { ledger } from './mass/matrix.js';
import { createRegister, coverageOf } from './measure/register.js';
import { runOf, describeRun } from './period/sequence.js';
import { buildSystem, describeSystem } from './system/build.js';
import { closeRun } from './system/solve.js';
import { classify } from './system/observability.js';
import { imbalances, reach } from './system/residual.js';
import { localise } from './system/detect.js';
import { gate } from './verify/conservation.js';
import { accounts } from './attribute/account.js';
import { lossesIn, byNode, byClass, yields } from './attribute/loss.js';
import { requirementFor } from './forward/requirement.js';
import { describe as describeDocument } from './plant/document.js';
import { cycles, recycleStreams } from './plant/topology.js';

export function createEngine(document, { register = createRegister(document) } = {}) {
  const systemFor = (options = {}) => buildSystem(document, runOf(document, options), options);

  return Object.freeze({
    document,
    register,
    runOf: (options) => runOf(document, options),
    systemFor,
    close: (options = {}) => {
      const system = systemFor(options);
      const book = ledger();
      return { system, closing: closeRun(system, register, { book }), book };
    },
    observe: (options = {}) => {
      const system = systemFor(options);
      const book = ledger();
      return { system, classification: classify(system, register, { ...options, book }) };
    },
    imbalances: (options = {}) => imbalances(systemFor(options), register),
    reach: (options = {}) => reach(systemFor(options), register),
    localise: (options = {}) => {
      const { system, closing } = createEngine(document, { register }).close(options);
      if (closing.reason !== undefined) return { system, closing, outcome: null };
      return { system, closing, outcome: localise(system, register, closing, options) };
    },
    gate: (system, values) => gate(system, values),
    accounts: (system, closing) => accounts(document, system, closing),
    losses: (closing, periodId) => ({
      losses: lossesIn(document, closing, periodId),
      byNode: byNode(document, closing, periodId),
      byClass: byClass(document, closing, periodId),
      yields: yields(document, closing, periodId),
    }),
    requirement: (demand, options = {}) => requirementFor(document, demand, options),
    coverage: (options = {}) => coverageOf(document, register, runOf(document, options)),
  });
}

/** The figures a command prints before it does anything else. */
export function describe(engine) {
  const document = engine.document;
  const circuits = cycles(document);
  return Object.freeze({
    ...describeDocument(document),
    observations: engine.register.count(),
    cycles: circuits.length,
    cycleNodes: circuits.reduce((acc, group) => acc + group.length, 0),
    recycleStreams: recycleStreams(document).length,
  });
}

export { describeRun, describeSystem };
