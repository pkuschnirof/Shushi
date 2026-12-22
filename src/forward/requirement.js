// The other direction. A closing asks what moved; a requirement asks what has to move for a stated
// quantity to leave the plant.
//
// With material fed back, the answer is not an expansion of a tree. A press fed partly on its own
// ground sprue consumes virgin resin as a function of how much it consumes, which is the same
// statement of conservation read the other way round, and so the requirement is the solution of the
// system rather than a walk over it.

import { refuse } from '../errors.js';
import { ZERO, ONE, fromInt, add, neg, isZero } from '../mass/rational.js';
import { matrix, solveByReduction, ledger } from '../mass/matrix.js';
import { lockedProportions } from '../plant/recipe.js';
import { UsageError } from '../errors.js';

function emptyRow(width) {
  return Array.from({ length: width }, () => ZERO);
}

function addTerm(row, position, value) {
  row[position] = add(row[position], value);
}

/** The statements a requirement is solved against: the plant standing still, stock unchanged. */
export function requirementStatements(document) {
  const names = document.streams.map((stream) => stream.id);
  const positionOf = new Map(names.map((name, position) => [name, position]));
  const width = names.length;
  const rows = [];

  const balance = (nodeId, material, tag, kind) => {
    const row = emptyRow(width);
    for (const stream of document.inflowsOf(nodeId)) {
      if (material !== null && stream.material !== material) continue;
      addTerm(row, positionOf.get(stream.id), ONE);
    }
    for (const stream of document.outflowsOf(nodeId)) {
      if (material !== null && stream.material !== material) continue;
      addTerm(row, positionOf.get(stream.id), neg(ONE));
    }
    rows.push({ tag, kind, node: nodeId, material, row, constant: ZERO });
  };

  for (const node of document.nodes) {
    if (node.kind === 'store') {
      for (const material of node.holds) {
        balance(node.id, material, `store:${node.id}/${material}`, 'store');
      }
      continue;
    }
    if (node.kind === 'junction') {
      const materials = new Set(
        [...document.inflowsOf(node.id), ...document.outflowsOf(node.id)].map((s) => s.material),
      );
      for (const material of [...materials].sort()) {
        balance(node.id, material, `junction:${node.id}/${material}`, 'junction');
      }
      continue;
    }
    if (node.kind === 'process') {
      balance(node.id, null, `process:${node.id}`, 'process');
      for (const statement of lockedProportions(document, node.id)) {
        const row = emptyRow(width);
        for (const streamId of statement.streams) {
          addTerm(row, positionOf.get(streamId), fromInt(statement.sideParts));
        }
        for (const streamId of statement.sideStreams) {
          addTerm(row, positionOf.get(streamId), neg(fromInt(statement.parts)));
        }
        rows.push({
          tag: `proportion:${node.id}/${statement.side}/${statement.material}`,
          kind: 'proportion',
          node: node.id,
          material: statement.material,
          row,
          constant: ZERO,
        });
      }
    }
  }
  return { names, positionOf, rows, width };
}

/**
 * What has to move for the stated quantities to leave. The demand names streams and the mass each
 * one is to carry; everything else follows, or the plant is reported as not pinned by that demand.
 */
export function requirementFor(document, demand, { book = ledger() } = {}) {
  const built = requirementStatements(document);
  const rows = built.rows.map((entry) => ({ ...entry }));
  for (const [streamId, quantity] of Object.entries(demand)) {
    if (!document.hasStream(streamId)) throw new UsageError(`a demand on no stream: ${streamId}`);
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new UsageError(`a demand on ${streamId} that is not a count of grams: ${quantity}`);
    }
    const row = emptyRow(built.width);
    row[built.positionOf.get(streamId)] = ONE;
    rows.push({
      tag: `demand:${streamId}`,
      kind: 'demand',
      node: document.stream(streamId).to,
      material: document.stream(streamId).material,
      row,
      constant: fromInt(quantity),
    });
  }
  const outcome = solveByReduction(
    matrix(rows.map((entry) => entry.row)),
    rows.map((entry) => entry.constant),
    book,
  );
  if (outcome.status === 'inconsistent') {
    return refuse('the demand cannot be met as stated', {
      statements: outcome.rows.map((row) => rows[row]?.tag ?? `row ${row}`),
    });
  }
  if (outcome.status === 'loose') {
    return refuse('the demand does not pin every stream', {
      loose: outcome.loose.map((column) => built.names[column]),
      stated: Object.keys(demand).sort(),
    });
  }
  const flows = new Map();
  built.names.forEach((name, position) => flows.set(name, outcome.values[position]));
  return Object.freeze({
    flows,
    statements: rows.length,
    unknowns: built.width,
    demand: Object.freeze({ ...demand }),
    book,
  });
}

/** What crosses the boundary of the plant under a requirement: what enters, and what leaves. */
export function boundaryOf(document, requirement) {
  const entering = [];
  const leaving = [];
  for (const stream of document.streams) {
    const value = requirement.flows.get(stream.id) ?? ZERO;
    if (isZero(value)) continue;
    if (document.node(stream.from).kind === 'source') {
      entering.push(Object.freeze({ stream: stream.id, material: stream.material, mass: value }));
    }
    if (document.node(stream.to).kind === 'sink') {
      leaving.push(
        Object.freeze({
          stream: stream.id,
          material: stream.material,
          mass: value,
          loss: document.node(stream.to).loss,
        }),
      );
    }
  }
  return Object.freeze({ entering: Object.freeze(entering), leaving: Object.freeze(leaving) });
}
