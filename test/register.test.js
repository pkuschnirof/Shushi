import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegister, coverageOf } from '../src/measure/register.js';
import {
  streamObservation,
  stockObservation,
  checkObservation,
  variableOf,
  canonicalOrder,
  encode,
} from '../src/measure/observation.js';
import { describeSources, toleranceRange, deviationFor, weightFor } from '../src/measure/source.js';
import { runOf } from '../src/period/sequence.js';
import { UsageError } from '../src/errors.js';
import { line, loop, registerOf } from './_fixture.js';
import { fromInt, equals } from '../src/mass/rational.js';

test('an observation names the variable it reads', () => {
  const stream = streamObservation({ stream: 's1', source: 'weighbridge', period: 'p1', grams: 10 });
  assert.equal(variableOf(stream), 'stream:s1@p1');
  const stock = stockObservation({
    node: 'silo',
    material: 'resin',
    source: 'silo-cell',
    period: 'p2',
    grams: 10,
  });
  assert.equal(variableOf(stock), 'stock:silo/resin@p2');
});

test('an observation of something the document does not state is refused', () => {
  const document = line();
  assert.throws(
    () => checkObservation(document, streamObservation({ stream: 's9', source: 'weighbridge', period: 'p1', grams: 1 })),
    UsageError,
  );
  assert.throws(
    () => checkObservation(document, streamObservation({ stream: 's1', source: 'nobody', period: 'p1', grams: 1 })),
    UsageError,
  );
  assert.throws(
    () => checkObservation(document, streamObservation({ stream: 's1', source: 'weighbridge', period: 'p9', grams: 1 })),
    UsageError,
  );
});

test('a stock reading of something that is not a store is refused', () => {
  const document = line();
  assert.throws(
    () =>
      checkObservation(
        document,
        stockObservation({ node: 'press', material: 'resin', source: 'weighbridge', period: 'p1', grams: 1 }),
      ),
    UsageError,
  );
  assert.throws(
    () =>
      checkObservation(
        document,
        stockObservation({ node: 'silo', material: 'part', source: 'weighbridge', period: 'p1', grams: 1 }),
      ),
    UsageError,
  );
});

test('a negative reading is refused', () => {
  assert.throws(
    () => streamObservation({ stream: 's1', source: 'weighbridge', period: 'p1', grams: -1 }),
    UsageError,
  );
});

test('a register holds readings by the variable each one reads', () => {
  const document = line();
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000],
      ['s1', 'hopper-cell', 'p1', 1100],
      ['s3', 'floor-count', 'p1', 900],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 0]],
  );
  assert.equal(register.count(), 4);
  assert.equal(register.of('stream:s1@p1').length, 2);
  assert.deepEqual(register.doubleRead(), ['stream:s1@p1']);
  assert.ok(register.has('stock:silo/resin@p1'));
  assert.deepEqual(register.bySource('floor-count').map((entry) => entry.stream), ['s3']);
  assert.equal(register.inPeriod('p2').length, 0);
});

test('readings come back in one order whatever order they went in', () => {
  const document = line();
  const first = registerOf(document, [
    ['s3', 'weighbridge', 'p1', 2],
    ['s1', 'weighbridge', 'p1', 1],
  ]);
  const second = registerOf(document, [
    ['s1', 'weighbridge', 'p1', 1],
    ['s3', 'weighbridge', 'p1', 2],
  ]);
  assert.equal(first.encode(), second.encode());
  assert.deepEqual(canonicalOrder(first.all()).map(encode), canonicalOrder(second.all()).map(encode));
});

test('a register can be taken with one reading dropped', () => {
  const document = line();
  const register = registerOf(document, [
    ['s1', 'weighbridge', 'p1', 1000],
    ['s1', 'hopper-cell', 'p1', 1100],
  ]);
  const without = register.without(register.all()[0]);
  assert.equal(without.count(), 1);
  assert.equal(register.count(), 2);
  assert.throws(
    () =>
      without.without(
        streamObservation({ stream: 's3', source: 'weighbridge', period: 'p1', grams: 7 }),
      ),
    UsageError,
  );
});

test('coverage counts what is read against what could be', () => {
  const document = loop();
  const run = runOf(document, { count: 1 });
  const register = registerOf(document, [['s1', 'weighbridge', 'p1', 1000]]);
  const spread = coverageOf(document, register, run);
  assert.equal(spread.streamSlots, 9);
  assert.equal(spread.streamsRead, 1);
  assert.equal(spread.stockSlots, 2);
  assert.equal(spread.stockRead, 0);
});

test('a source states one figure and everything follows from it', () => {
  const document = line();
  assert.ok(equals(deviationFor(document, 'weighbridge', 1000000), fromInt(2000)));
  assert.ok(equals(weightFor(document, 'weighbridge', 1000000), { n: 1n, d: 4000000n }));
  assert.deepEqual(toleranceRange(document), { tightest: 2000, loosest: 20000 });
  assert.equal(describeSources(document).length, 3);
});

test('an empty register reads nothing and knows it', () => {
  const register = createRegister(line());
  assert.equal(register.count(), 0);
  assert.deepEqual(register.variables(), []);
  assert.deepEqual(register.of('stream:s1@p1'), []);
});
