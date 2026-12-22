// A second exact route to a closing, in closed form rather than by elimination of the whole system.
//
// Where every unknown of the run is read, the answer is the reading moved onto the statements:
// x = m + Wi.At.(A.Wi.At)^-1.(b - A.m), with Wi the reciprocal weights. The matrix inverted is of
// the order of the statements rather than of the unknowns, and the route costs what the statements
// cost rather than what the plant does. A fully read line is a real regime, and on it the two
// answers must agree exactly.

import { refuse } from '../errors.js';
import { ZERO, add, sub, mul, div, isZero, equals } from '../mass/rational.js';
import { matrix, zeros, apply, transpose, solve as solveSquare, ledger } from '../mass/matrix.js';
import { independentStatements, weighting } from '../system/solve.js';

/**
 * Close by projection. Refuses when an unknown is unread, which leaves its weight at zero and the
 * reciprocal undefined.
 */
export function closeByProjection(system, register, { book = ledger() } = {}) {
  const { weights, targets } = weighting(system, register);
  const width = system.variables.count;
  const unread = [];
  for (let index = 0; index < width; index += 1) {
    const weight = weights.get(index);
    if (weight === undefined || isZero(weight)) unread.push(system.variables.at(index));
  }
  if (unread.length > 0) {
    return refuse('this route is taken only where every unknown is read', {
      unread: unread.slice(0, 12),
      unreadCount: unread.length,
      unknowns: width,
    });
  }
  const independent = independentStatements(system, book);
  if (independent.contradictions.length > 0) {
    return refuse('the statements of the document cannot all hold', {
      statements: independent.contradictions.map((row) => system.equations[row].tag),
    });
  }
  const rank = independent.rank;
  const reading = [];
  for (let index = 0; index < width; index += 1) {
    reading.push(div(targets.get(index), weights.get(index)));
  }
  const a = independent.matrix;
  const residual = apply(a, reading, book).map((value, row) => sub(independent.constants[row], value));

  const scaled = zeros(rank, width);
  for (let row = 0; row < rank; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const value = a.rows[row][column];
      if (isZero(value)) continue;
      scaled.rows[row][column] = div(value, weights.get(column));
      book.terms += 1;
    }
  }
  const gram = zeros(rank, rank);
  for (let row = 0; row < rank; row += 1) {
    for (let column = 0; column < rank; column += 1) {
      let acc = ZERO;
      for (let index = 0; index < width; index += 1) {
        const left = scaled.rows[row][index];
        const right = a.rows[column][index];
        if (isZero(left) || isZero(right)) continue;
        acc = add(acc, mul(left, right));
        book.terms += 1;
      }
      gram.rows[row][column] = acc;
    }
  }
  const multipliers = solveSquare(gram, residual, book);
  if (multipliers === null) {
    return refuse('the statements do not stand independent of each other', { statements: rank });
  }
  const correction = apply(transpose(scaled), multipliers, book);
  const values = new Map();
  for (let index = 0; index < width; index += 1) {
    values.set(system.variables.at(index), add(reading[index], correction[index]));
  }
  return Object.freeze({ values, statements: rank, unknowns: width, book });
}

/** The elimination and the projection over one closing, compared unknown by unknown. */
export function compare(system, register, closing, options = {}) {
  const other = closeByProjection(system, register, options);
  if (other.reason !== undefined) {
    return Object.freeze({ taken: false, reason: other.reason, facts: other.facts });
  }
  const disagreements = [];
  for (const name of system.variables.names) {
    const left = closing.values.get(name) ?? ZERO;
    const right = other.values.get(name) ?? ZERO;
    if (!equals(left, right)) {
      disagreements.push(Object.freeze({ variable: name, elimination: left, projection: right }));
    }
  }
  return Object.freeze({
    taken: true,
    compared: system.variables.count,
    disagreements: Object.freeze(disagreements),
    book: other.book,
  });
}

/** Whether the run is in the regime this route is taken in. */
export function applies(system, register) {
  const { weights } = weighting(system, register);
  for (let index = 0; index < system.variables.count; index += 1) {
    const weight = weights.get(index);
    if (weight === undefined || isZero(weight)) return false;
  }
  return true;
}
