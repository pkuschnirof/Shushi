// Which unknowns the statements pin down, and which of the observations the statements would pin
// down anyway.
//
// An unknown nobody read is determined when no movement of it satisfies the statements with every
// read unknown held still. An observation is redundant when its unknown stays determined with that
// observation taken away, and a redundant observation is the only kind a closing can adjust with
// anything to compare against.

import { matrix, reduce, ledger } from '../mass/matrix.js';
import { isZero } from '../mass/rational.js';

function columnsOutside(constraints, held) {
  const columns = [];
  for (let column = 0; column < constraints.width; column += 1) {
    if (!held.has(column)) columns.push(column);
  }
  const rows = constraints.rows.map((row) => columns.map((column) => row[column]));
  return { columns, matrix: matrix(rows) };
}

/**
 * The unknowns outside `held` that the statements pin to a single value, with every unknown inside
 * `held` standing still. One elimination.
 */
export function determinacy(system, held, book) {
  const { columns, matrix: loose } = columnsOutside(system.constraints, held);
  if (columns.length === 0) {
    return Object.freeze({ determined: new Set(), undetermined: new Set() });
  }
  const work = matrix(loose.rows);
  const { pivots } = reduce(work, book);
  const pivotOf = new Map(pivots.map((column, row) => [column, row]));
  const free = columns.map((_, position) => position).filter((position) => !pivotOf.has(position));
  const determined = new Set();
  const undetermined = new Set();
  for (let position = 0; position < columns.length; position += 1) {
    const row = pivotOf.get(position);
    if (row === undefined) {
      undetermined.add(columns[position]);
      continue;
    }
    const movesWithFree = free.some((other) => !isZero(work.rows[row][other]));
    if (movesWithFree) undetermined.add(columns[position]);
    else determined.add(columns[position]);
  }
  return Object.freeze({ determined, undetermined });
}

/**
 * Every unknown of the run, labelled. `redundancy` costs one elimination per observed unknown and
 * is what says whether a disagreement between a source and the statements can be localised at all.
 */
export function classify(system, register, { redundancy = true, book = ledger() } = {}) {
  const read = new Set();
  const readCount = new Map();
  for (const name of system.variables.names) {
    const count = register.of(name).length;
    if (count > 0) {
      read.add(system.variables.positionOf(name));
      readCount.set(name, count);
    }
  }
  const { determined, undetermined } = determinacy(system, read, book);
  const redundant = new Set();
  if (redundancy) {
    for (const position of [...read].sort((a, b) => a - b)) {
      const without = new Set(read);
      without.delete(position);
      const outcome = determinacy(system, without, book);
      if (outcome.determined.has(position)) redundant.add(position);
    }
  }
  const entries = system.variables.names.map((name, position) => {
    const observations = readCount.get(name) ?? 0;
    let label;
    if (observations > 0) {
      if (!redundancy) label = 'read';
      else label = redundant.has(position) ? 'read-redundant' : 'read-once';
    } else {
      label = determined.has(position) ? 'deduced' : 'loose';
    }
    return Object.freeze({ name, position, observations, label });
  });
  const counts = { 'read-redundant': 0, 'read-once': 0, read: 0, deduced: 0, loose: 0 };
  for (const entry of entries) counts[entry.label] += 1;
  return Object.freeze({
    entries: Object.freeze(entries),
    counts: Object.freeze(counts),
    loose: Object.freeze(entries.filter((entry) => entry.label === 'loose').map((entry) => entry.name)),
    redundantNames: Object.freeze(
      entries.filter((entry) => entry.label === 'read-redundant').map((entry) => entry.name),
    ),
    determinedCount: determined.size,
    undeterminedCount: undetermined.size,
    book,
  });
}

/**
 * The share of what is read that the statements would reach without it. The figure a plant watches
 * when it decides where to put the next instrument.
 */
export function redundancyOf(classification) {
  const read = classification.counts['read-redundant'] + classification.counts['read-once'];
  if (read === 0) return { read: 0, redundant: 0, share: '0.000' };
  const redundant = classification.counts['read-redundant'];
  return {
    read,
    redundant,
    share: (redundant / read).toFixed(3),
  };
}
