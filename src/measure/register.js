// The observations a closing is taken over, held by the variable each one reads. A variable with
// more than one observation is redundantly read; a variable with none is determined by conservation
// or by nothing at all, and which of the two is what observability answers.

import { UsageError } from '../errors.js';
import { checkObservation, variableOf, canonicalOrder, encode } from './observation.js';

export function createRegister(document) {
  const held = [];
  const byVariable = new Map();

  const add = (observation, where) => {
    checkObservation(document, observation, where);
    held.push(observation);
    const variable = variableOf(observation);
    const seen = byVariable.get(variable);
    if (seen === undefined) byVariable.set(variable, [observation]);
    else seen.push(observation);
    return observation;
  };

  return Object.freeze({
    add,
    addAll: (observations, where = 'an observation') => {
      observations.forEach((observation, index) => add(observation, `${where}[${index}]`));
      return held.length;
    },
    all: () => canonicalOrder(held),
    count: () => held.length,
    variables: () => Object.freeze([...byVariable.keys()].sort()),
    of: (variable) => Object.freeze(byVariable.get(variable) ?? []),
    has: (variable) => byVariable.has(variable),
    inPeriod: (periodId) => canonicalOrder(held.filter((entry) => entry.period === periodId)),
    bySource: (sourceId) => canonicalOrder(held.filter((entry) => entry.source === sourceId)),
    /** Variables read more than once, which are the only ones a disagreement can show up on. */
    doubleRead: () =>
      Object.freeze(
        [...byVariable.entries()]
          .filter(([, entries]) => entries.length > 1)
          .map(([variable]) => variable)
          .sort(),
      ),
    /** The register with one observation dropped, which is how a source is put to the test. */
    without: (observation) => {
      const other = createRegister(document);
      const target = encode(observation);
      let dropped = false;
      for (const entry of held) {
        if (!dropped && encode(entry) === target) {
          dropped = true;
          continue;
        }
        other.add(entry, 'a kept observation');
      }
      if (!dropped) throw new UsageError(`no observation to drop matching ${target}`);
      return other;
    },
    encode: () => canonicalOrder(held).map(encode).join('\n'),
  });
}

/** How much of what the document could be read is read, which is the figure a closing stands on. */
export function coverageOf(document, register, run) {
  const periodIds = run.periods.map((period) => period.id);
  let streamsRead = 0;
  for (const stream of document.streams) {
    for (const periodId of periodIds) {
      if (register.has(`stream:${stream.id}@${periodId}`)) streamsRead += 1;
    }
  }
  let stockRead = 0;
  for (const holding of document.holdings) {
    for (const periodId of periodIds) {
      if (register.has(`stock:${holding.node}/${holding.material}@${periodId}`)) stockRead += 1;
    }
  }
  const streamSlots = document.streams.length * periodIds.length;
  const stockSlots = document.holdings.length * periodIds.length;
  return Object.freeze({
    observations: register.count(),
    streamsRead,
    streamSlots,
    stockRead,
    stockSlots,
    doubleRead: register.doubleRead().length,
  });
}
