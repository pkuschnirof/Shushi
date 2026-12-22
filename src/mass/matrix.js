// Dense matrices of exact rationals, and the elimination the engine solves every system with.
// Every routine takes a ledger and adds to it the multiply-add terms it evaluated, which is the
// figure the baseline reports.

import { UsageError } from '../errors.js';
import { ZERO, ONE, add, sub, mul, div, neg, isZero, equals, cmp, abs } from './rational.js';

export function ledger() {
  return { terms: 0, pivots: 0, eliminations: 0, expansions: 0 };
}

export function matrix(rows) {
  const height = rows.length;
  const width = height === 0 ? 0 : rows[0].length;
  for (const row of rows) {
    if (row.length !== width) throw new UsageError('a matrix with rows of unequal width');
  }
  return { height, width, rows: rows.map((row) => row.slice()) };
}

export function zeros(height, width) {
  return matrix(Array.from({ length: height }, () => Array.from({ length: width }, () => ZERO)));
}

export function copy(m) {
  return matrix(m.rows);
}

/**
 * Row-reduce in place to a reduced echelon form. Returns the pivot column of each row that has
 * one, in row order, and the rank.
 */
export function reduce(m, book) {
  const pivots = [];
  let row = 0;
  for (let column = 0; column < m.width && row < m.height; column += 1) {
    let chosen = -1;
    for (let candidate = row; candidate < m.height; candidate += 1) {
      if (!isZero(m.rows[candidate][column])) {
        chosen = candidate;
        break;
      }
    }
    if (chosen < 0) continue;
    if (chosen !== row) {
      const swap = m.rows[chosen];
      m.rows[chosen] = m.rows[row];
      m.rows[row] = swap;
    }
    const head = m.rows[row][column];
    if (!equals(head, ONE)) {
      for (let c = column; c < m.width; c += 1) {
        m.rows[row][c] = div(m.rows[row][c], head);
        book.terms += 1;
      }
    }
    for (let other = 0; other < m.height; other += 1) {
      if (other === row) continue;
      const factor = m.rows[other][column];
      if (isZero(factor)) continue;
      for (let c = column; c < m.width; c += 1) {
        m.rows[other][c] = sub(m.rows[other][c], mul(factor, m.rows[row][c]));
        book.terms += 1;
      }
    }
    book.pivots += 1;
    pivots.push(column);
    row += 1;
  }
  book.eliminations += 1;
  return { pivots, rank: pivots.length };
}

/** The reduced form of a copy, leaving the argument untouched. */
export function reduced(m, book) {
  const work = copy(m);
  const outcome = reduce(work, book);
  return { matrix: work, ...outcome };
}

/**
 * Solve a square system by elimination on the augmented matrix. Returns the solution, or null when
 * the matrix is singular, in which case the caller asks observability which variables are loose.
 */
export function solve(a, b, book) {
  if (a.height !== a.width) throw new UsageError('a square solve of a matrix that is not square');
  if (b.length !== a.height) throw new UsageError('a solve whose right-hand side is the wrong length');
  const augmented = matrix(a.rows.map((row, index) => [...row, b[index]]));
  const { pivots } = reduce(augmented, book);
  if (pivots.length !== a.width) return null;
  for (let index = 0; index < pivots.length; index += 1) {
    if (pivots[index] !== index) return null;
  }
  return augmented.rows.map((row) => row[a.width]);
}

/** Multiply a matrix by a column. */
export function apply(m, column, book) {
  if (m.width !== column.length) throw new UsageError('a product of mismatched shapes');
  const out = [];
  for (let r = 0; r < m.height; r += 1) {
    let acc = ZERO;
    for (let c = 0; c < m.width; c += 1) {
      if (isZero(m.rows[r][c]) || isZero(column[c])) continue;
      acc = add(acc, mul(m.rows[r][c], column[c]));
      book.terms += 1;
    }
    out.push(acc);
  }
  return out;
}

export function transpose(m) {
  const rows = [];
  for (let c = 0; c < m.width; c += 1) {
    const row = [];
    for (let r = 0; r < m.height; r += 1) row.push(m.rows[r][c]);
    rows.push(row);
  }
  return matrix(rows);
}

/**
 * The determinant by expansion along the first row, taken deliberately without elimination. The
 * verification route is written on this; the engine's own path is not.
 */
export function determinant(m, book) {
  if (m.height !== m.width) throw new UsageError('a determinant of a matrix that is not square');
  const order = m.height;
  if (order === 0) return ONE;
  if (order === 1) return m.rows[0][0];
  if (order === 2) {
    book.terms += 2;
    return sub(mul(m.rows[0][0], m.rows[1][1]), mul(m.rows[0][1], m.rows[1][0]));
  }
  let acc = ZERO;
  for (let column = 0; column < order; column += 1) {
    const head = m.rows[0][column];
    if (isZero(head)) continue;
    const minor = matrix(
      m.rows.slice(1).map((row) => row.filter((_, index) => index !== column)),
    );
    const term = mul(head, determinant(minor, book));
    acc = column % 2 === 0 ? add(acc, term) : sub(acc, term);
    book.terms += 1;
    book.expansions += 1;
  }
  return acc;
}

/**
 * Solve a system of any shape by reduction of the augmented matrix. Reports a unique answer, the
 * columns the statements leave loose, or the statements that cannot hold together.
 */
export function solveByReduction(a, b, book) {
  if (b.length !== a.height) throw new UsageError('a solve whose right-hand side is the wrong length');
  const augmented = matrix(a.rows.map((row, index) => [...row, b[index]]));
  const { pivots } = reduce(augmented, book);
  const inconsistent = [];
  for (let row = 0; row < augmented.height; row += 1) {
    const body = augmented.rows[row].slice(0, a.width);
    if (body.every(isZero) && !isZero(augmented.rows[row][a.width])) inconsistent.push(row);
  }
  if (inconsistent.length > 0) return { status: 'inconsistent', rows: inconsistent };
  const pivotOf = new Map(pivots.filter((column) => column < a.width).map((column, row) => [column, row]));
  const loose = [];
  for (let column = 0; column < a.width; column += 1) {
    if (!pivotOf.has(column)) loose.push(column);
  }
  if (loose.length > 0) return { status: 'loose', loose };
  const values = [];
  for (let column = 0; column < a.width; column += 1) {
    values.push(augmented.rows[pivotOf.get(column)][a.width]);
  }
  return { status: 'unique', values };
}

export function largestMagnitude(column) {
  let best = ZERO;
  for (const value of column) {
    const magnitude = abs(value);
    if (cmp(magnitude, best) > 0) best = magnitude;
  }
  return best;
}

export function negateColumn(column) {
  return column.map((value) => neg(value));
}
