import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rational,
  fromInt,
  add,
  sub,
  mul,
  div,
  neg,
  abs,
  cmp,
  equals,
  sum,
  isZero,
  sign,
  roundToInt,
  toDecimal,
  encode,
  decode,
  ZERO,
  ONE,
} from '../src/mass/rational.js';
import { UsageError } from '../src/errors.js';

test('a rational is kept reduced with a positive denominator', () => {
  const value = rational(-6n, -8n);
  assert.equal(value.n, 3n);
  assert.equal(value.d, 4n);
});

test('a zero denominator is refused', () => {
  assert.throws(() => rational(1n, 0n), UsageError);
});

test('equal values have equal components', () => {
  assert.ok(equals(rational(2n, 4n), rational(1n, 2n)));
  assert.equal(encode(rational(2n, 4n)), encode(rational(1n, 2n)));
});

test('arithmetic is exact where floating point is not', () => {
  const tenth = rational(1n, 10n);
  const total = sum([tenth, tenth, tenth, tenth, tenth, tenth, tenth, tenth, tenth, tenth]);
  assert.ok(equals(total, ONE));
  let inFloat = 0;
  for (let step = 0; step < 10; step += 1) inFloat += 0.1;
  assert.notEqual(inFloat, 1);
});

test('subtraction and negation agree', () => {
  const a = rational(7n, 3n);
  const b = rational(5n, 11n);
  assert.ok(equals(sub(a, b), add(a, neg(b))));
});

test('division by zero is refused', () => {
  assert.throws(() => div(ONE, ZERO), UsageError);
});

test('comparison does not go through a float', () => {
  const big = rational(10n ** 30n + 1n, 10n ** 30n);
  assert.equal(cmp(big, ONE), 1);
  assert.equal(cmp(ONE, big), -1);
  assert.equal(cmp(ONE, ONE), 0);
});

test('absolute value and sign', () => {
  assert.ok(equals(abs(rational(-5n, 2n)), rational(5n, 2n)));
  assert.equal(sign(rational(-1n)), -1);
  assert.equal(sign(ZERO), 0);
  assert.ok(isZero(sub(ONE, ONE)));
});

test('rounding takes halves away from zero', () => {
  assert.equal(roundToInt(rational(3n, 2n)), 2n);
  assert.equal(roundToInt(rational(-3n, 2n)), -2n);
  assert.equal(roundToInt(rational(1n, 3n)), 0n);
  assert.equal(roundToInt(rational(2n, 3n)), 1n);
  assert.equal(roundToInt(rational(-2n, 3n)), -1n);
  assert.equal(roundToInt(fromInt(7)), 7n);
});

test('a decimal is truncated toward zero at the stated place', () => {
  assert.equal(toDecimal(rational(1n, 3n), 6), '0.333333');
  assert.equal(toDecimal(rational(-1n, 3n), 3), '-0.333');
  assert.equal(toDecimal(fromInt(5), 2), '5.00');
});

test('encoding round-trips', () => {
  for (const value of [ZERO, ONE, rational(-22n, 7n), fromInt(1000000)]) {
    assert.ok(equals(decode(encode(value)), value));
  }
});

test('multiplication of large numerators stays exact', () => {
  const a = rational(10n ** 20n + 7n, 3n);
  const b = rational(3n, 10n ** 20n + 7n);
  assert.ok(equals(mul(a, b), ONE));
});
