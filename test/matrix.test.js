import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matrix,
  zeros,
  reduce,
  reduced,
  solve,
  solveByReduction,
  apply,
  transpose,
  determinant,
  ledger,
} from '../src/mass/matrix.js';
import { fromInt, equals, div, ZERO, ONE } from '../src/mass/rational.js';
import { UsageError } from '../src/errors.js';

const row = (...values) => values.map((value) => fromInt(value));

test('rows of unequal width are refused', () => {
  assert.throws(() => matrix([row(1, 2), row(1)]), UsageError);
});

test('reduction reports the pivot column of each row it pivots on', () => {
  const m = matrix([row(0, 2, 4), row(1, 1, 1)]);
  const outcome = reduce(m, ledger());
  assert.deepEqual(outcome.pivots, [0, 1]);
  assert.equal(outcome.rank, 2);
});

test('reduction counts the terms it evaluated', () => {
  const book = ledger();
  reduced(matrix([row(2, 1), row(1, 3)]), book);
  assert.ok(book.terms > 0);
  assert.equal(book.eliminations, 1);
  assert.equal(book.pivots, 2);
});

test('a square solve returns the exact answer', () => {
  const a = matrix([row(2, 1), row(1, 3)]);
  const answer = solve(a, row(5, 10), ledger());
  assert.ok(equals(answer[0], ONE));
  assert.ok(equals(answer[1], fromInt(3)));
});

test('a singular square solve returns nothing rather than an approximation', () => {
  const a = matrix([row(1, 2), row(2, 4)]);
  assert.equal(solve(a, row(1, 3), ledger()), null);
});

test('reduction solves a system that is not square', () => {
  const a = matrix([row(1, 1, 0), row(0, 1, 1), row(1, 0, 1), row(1, 1, 1)]);
  const outcome = solveByReduction(a, row(3, 5, 4, 6), ledger());
  assert.equal(outcome.status, 'unique');
  assert.ok(equals(outcome.values[0], ONE));
  assert.ok(equals(outcome.values[1], fromInt(2)));
  assert.ok(equals(outcome.values[2], fromInt(3)));
});

test('reduction names the columns the statements leave loose', () => {
  const a = matrix([row(1, 1, 0)]);
  const outcome = solveByReduction(a, row(2), ledger());
  assert.equal(outcome.status, 'loose');
  assert.deepEqual(outcome.loose, [1, 2]);
});

test('reduction reports statements that cannot hold together', () => {
  const a = matrix([row(1, 1), row(2, 2)]);
  const outcome = solveByReduction(a, row(1, 3), ledger());
  assert.equal(outcome.status, 'inconsistent');
  assert.equal(outcome.rows.length, 1);
});

test('applying a matrix to a column skips the zeros', () => {
  const book = ledger();
  const m = matrix([row(1, 0, 2), row(0, 0, 0)]);
  const out = apply(m, row(3, 9, 4), book);
  assert.ok(equals(out[0], fromInt(11)));
  assert.ok(equals(out[1], ZERO));
  assert.equal(book.terms, 2);
});

test('transposing twice returns the matrix', () => {
  const m = matrix([row(1, 2, 3), row(4, 5, 6)]);
  const back = transpose(transpose(m));
  assert.deepEqual(back.rows, m.rows);
});

test('the determinant agrees with elimination on an invertible matrix', () => {
  const a = matrix([row(2, 1, 0), row(1, 3, 1), row(0, 1, 4)]);
  const book = ledger();
  assert.ok(equals(determinant(a, book), fromInt(18)));
  assert.ok(book.expansions > 0);
});

test('the determinant of a singular matrix is zero', () => {
  const a = matrix([row(1, 2, 3), row(2, 4, 6), row(1, 0, 1)]);
  assert.ok(equals(determinant(a, ledger()), ZERO));
});

test('determinants and elimination answer the same system', () => {
  const a = matrix([row(4, 1, 2), row(1, 5, 1), row(2, 1, 6)]);
  const right = row(7, 7, 9);
  const byElimination = solve(a, right, ledger());
  const base = determinant(a, ledger());
  const byDeterminants = [0, 1, 2].map((column) => {
    const replaced = matrix(
      a.rows.map((entry, index) => entry.map((value, position) => (position === column ? right[index] : value))),
    );
    return div(determinant(replaced, ledger()), base);
  });
  for (let index = 0; index < 3; index += 1) {
    assert.ok(equals(byElimination[index], byDeterminants[index]));
  }
});

test('zeros builds the shape it is asked for', () => {
  const m = zeros(2, 3);
  assert.equal(m.height, 2);
  assert.equal(m.width, 3);
  assert.ok(m.rows.every((entry) => entry.every((value) => equals(value, ZERO))));
});
