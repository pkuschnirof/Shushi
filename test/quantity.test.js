import test from 'node:test';
import assert from 'node:assert/strict';
import {
  grams,
  nonNegativeGrams,
  toRational,
  deviationOf,
  weightOf,
  standardised,
  isWithinTolerance,
  asKilograms,
  asTonnes,
  kilograms,
  tonnes,
  PPM,
} from '../src/mass/quantity.js';
import { fromInt, equals, div, mul, rational, toDecimal } from '../src/mass/rational.js';
import { UsageError } from '../src/errors.js';

test('a mass that is not a whole gram is refused', () => {
  assert.throws(() => grams(1.5), UsageError);
  assert.throws(() => grams(Number.MAX_SAFE_INTEGER + 2), UsageError);
  assert.equal(grams(-5), -5);
});

test('a negative mass is refused where one cannot be meant', () => {
  assert.throws(() => nonNegativeGrams(-1), UsageError);
  assert.equal(nonNegativeGrams(0), 0);
});

test('the deviation of a reading is its tolerance times its size', () => {
  assert.ok(equals(deviationOf(1000000, 2000), fromInt(2000)));
  assert.ok(equals(deviationOf(500000, 4000), fromInt(2000)));
});

test('the deviation of a reading near zero does not collapse to nothing', () => {
  assert.ok(equals(deviationOf(0, 2000), div(mul(fromInt(1000), fromInt(2000)), fromInt(PPM))));
});

test('a tolerance that is not a positive count of parts is refused', () => {
  assert.throws(() => deviationOf(1000, 0), UsageError);
  assert.throws(() => deviationOf(1000, -3), UsageError);
});

test('weight is the reciprocal of the variance', () => {
  const weight = weightOf(1000000, 2000);
  assert.ok(equals(weight, rational(1n, 4000000n)));
});

test('a tighter source carries more weight than a looser one', () => {
  const tight = weightOf(1000000, 2000);
  const loose = weightOf(1000000, 20000);
  assert.ok(tight.n * loose.d > loose.n * tight.d);
});

test('an adjustment is reported in units of the deviation of its own source', () => {
  assert.ok(equals(standardised(fromInt(4000), 1000000, 2000), fromInt(2)));
  assert.ok(equals(standardised(fromInt(-2000), 1000000, 2000), fromInt(-1)));
});

test('a reading sits inside its tolerance up to and including the deviation', () => {
  assert.ok(isWithinTolerance(fromInt(2000), 1000000, 2000));
  assert.ok(isWithinTolerance(fromInt(-2000), 1000000, 2000));
  assert.ok(!isWithinTolerance(fromInt(2001), 1000000, 2000));
});

test('masses print in kilograms and tonnes at three places', () => {
  assert.equal(asKilograms(fromInt(1234567)), '1234.567');
  assert.equal(asTonnes(fromInt(1234567)), '1.234');
  assert.equal(kilograms(2500), '2.500');
  assert.equal(tonnes(2500000), '2.500');
});

test('a mass converts to a rational without passing through a float', () => {
  const big = 9007199254740991;
  assert.equal(toDecimal(toRational(big), 0), String(big));
});
