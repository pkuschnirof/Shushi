// The long route to a closing: the same system solved by determinants, one unknown at a time.
//
// Nothing is shared with the elimination the engine uses. Each unknown is a ratio of two
// determinants, each determinant is an expansion along a row, and no intermediate result is carried
// from one unknown to the next. The route costs a factorial in the order of the system and is taken
// on small plants and on cut-downs of large ones, which is where a disagreement would show.

import { refuse } from '../errors.js';
import { ZERO, div, isZero, equals } from '../mass/rational.js';
import { matrix, zeros, determinant, ledger } from '../mass/matrix.js';
import { independentStatements, weighting } from '../system/solve.js';

export const ORDER_LIMIT = 11;

/** The square system a closing is the answer to: the weights, the statements, and the two sides. */
export function kktOf(system, register, book) {
  const independent = independentStatements(system, book);
  const { weights, targets } = weighting(system, register);
  const width = system.variables.count;
  const rank = independent.rank;
  const order = width + rank;
  const square = zeros(order, order);
  for (let index = 0; index < width; index += 1) {
    square.rows[index][index] = weights.get(index) ?? ZERO;
  }
  for (let row = 0; row < rank; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const value = independent.matrix.rows[row][column];
      if (isZero(value)) continue;
      square.rows[width + row][column] = value;
      square.rows[column][width + row] = value;
    }
  }
  const right = [];
  for (let index = 0; index < width; index += 1) right.push(targets.get(index) ?? ZERO);
  for (let row = 0; row < rank; row += 1) right.push(independent.constants[row]);
  return { square, right, width, rank, order };
}

function withColumnReplaced(square, column, right) {
  return matrix(square.rows.map((row, index) => row.map((value, position) => (position === column ? right[index] : value))));
}

/**
 * Solve a closing by determinants. Refuses a system past the order limit rather than running for
 * longer than a person will wait.
 */
export function closeByDeterminants(system, register, { book = ledger(), limit = ORDER_LIMIT } = {}) {
  const { square, right, width, order } = kktOf(system, register, book);
  if (order > limit) {
    return refuse('the system is past the order this route is taken at', { order, limit });
  }
  const base = determinant(square, book);
  if (isZero(base)) {
    return refuse('the system has no single answer', { order });
  }
  const values = new Map();
  for (let column = 0; column < width; column += 1) {
    const replaced = withColumnReplaced(square, column, right);
    values.set(system.variables.at(column), div(determinant(replaced, book), base));
  }
  return Object.freeze({ values, order, book });
}

/** The two routes over one closing, compared unknown by unknown. */
export function compare(system, register, closing, options = {}) {
  const other = closeByDeterminants(system, register, options);
  if (other.reason !== undefined) return Object.freeze({ taken: false, reason: other.reason, facts: other.facts });
  const disagreements = [];
  for (const name of system.variables.names) {
    const left = closing.values.get(name) ?? ZERO;
    const right = other.values.get(name) ?? ZERO;
    if (!equals(left, right)) {
      disagreements.push(Object.freeze({ variable: name, elimination: left, determinants: right }));
    }
  }
  return Object.freeze({
    taken: true,
    compared: system.variables.count,
    order: other.order,
    disagreements: Object.freeze(disagreements),
    book: other.book,
  });
}
