// The unknowns a closing solves for. Over a run of periods there is one unknown per stream per
// period, and one per store holding per period: the stock that holding closes the period with.

import { UsageError } from '../errors.js';

export function streamVariable(streamId, periodId) {
  return `stream:${streamId}@${periodId}`;
}

export function stockVariable(nodeId, materialId, periodId) {
  return `stock:${nodeId}/${materialId}@${periodId}`;
}

export function parseVariable(name) {
  const at = name.lastIndexOf('@');
  if (at < 0) throw new UsageError(`a variable with no period: ${name}`);
  const period = name.slice(at + 1);
  const body = name.slice(0, at);
  if (body.startsWith('stream:')) {
    return Object.freeze({ kind: 'stream', stream: body.slice(7), node: null, material: null, period });
  }
  if (body.startsWith('stock:')) {
    const holding = body.slice(6);
    const slash = holding.indexOf('/');
    if (slash < 0) throw new UsageError(`a stock variable with no material: ${name}`);
    return Object.freeze({
      kind: 'stock',
      stream: null,
      node: holding.slice(0, slash),
      material: holding.slice(slash + 1),
      period,
    });
  }
  throw new UsageError(`a variable of no kind the engine solves for: ${name}`);
}

/**
 * Every unknown of a run, in the one order the system is always built in: streams in document
 * order, then holdings in document order, period by period.
 */
export function variablesOf(document, run) {
  const names = [];
  for (const period of run.periods) {
    for (const stream of document.streams) names.push(streamVariable(stream.id, period.id));
    for (const holding of document.holdings) {
      names.push(stockVariable(holding.node, holding.material, period.id));
    }
  }
  const index = new Map(names.map((name, position) => [name, position]));
  return Object.freeze({
    names: Object.freeze(names),
    count: names.length,
    positionOf: (name) => {
      const position = index.get(name);
      if (position === undefined) throw new UsageError(`${name} is not an unknown of this run`);
      return position;
    },
    has: (name) => index.has(name),
    at: (position) => names[position],
  });
}

/** The label a report puts on a variable. */
export function describeVariable(document, name) {
  const parsed = parseVariable(name);
  if (parsed.kind === 'stream') {
    const stream = document.stream(parsed.stream);
    return `${stream.from} to ${stream.to}, ${stream.material}`;
  }
  return `${parsed.node} holding ${parsed.material}`;
}
