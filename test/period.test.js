import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lengthOf,
  contains,
  overlaps,
  periodAt,
  positionOf,
  periodBefore,
  periodAfter,
  abut,
  encode,
} from '../src/period/window.js';
import { runOf, startsAtOrigin, openingStock, describeRun } from '../src/period/sequence.js';
import { UsageError } from '../src/errors.js';
import { line, loop, MINUTES_PER_DAY } from './_fixture.js';

test('a period is a half-open window of whole minutes', () => {
  const document = line();
  const first = document.period('p1');
  assert.equal(lengthOf(first), MINUTES_PER_DAY);
  assert.ok(contains(first, 0));
  assert.ok(!contains(first, MINUTES_PER_DAY));
  assert.equal(encode(first), 'p1[0,1440)');
});

test('two periods of a document do not overlap', () => {
  const document = line();
  assert.ok(!overlaps(document.period('p1'), document.period('p2')));
  assert.ok(abut(document.period('p1'), document.period('p2')));
});

test('the period a minute falls in is the one that contains it', () => {
  const document = line();
  assert.equal(periodAt(document, 10).id, 'p1');
  assert.equal(periodAt(document, MINUTES_PER_DAY).id, 'p2');
  assert.equal(periodAt(document, 10 * MINUTES_PER_DAY), null);
  assert.throws(() => periodAt(document, 1.5), UsageError);
});

test('a period knows where it sits in the document', () => {
  const document = line();
  assert.equal(positionOf(document, 'p2'), 1);
  assert.equal(periodBefore(document, 'p1'), null);
  assert.equal(periodBefore(document, 'p2').id, 'p1');
  assert.equal(periodAfter(document, 'p2'), null);
  assert.throws(() => positionOf(document, 'p9'), UsageError);
});

test('a run is a stretch of consecutive periods', () => {
  const document = line();
  const run = runOf(document, { from: 'p1', count: 2 });
  assert.equal(run.head, 'p1');
  assert.equal(run.tail, 'p2');
  assert.equal(run.periods.length, 2);
  assert.deepEqual(run.gaps, []);
  assert.equal(run.from, 0);
  assert.equal(run.to, 2 * MINUTES_PER_DAY);
  assert.ok(describeRun(run).startsWith('p1..p2'));
});

test('a run that leaves the document is refused', () => {
  const document = line();
  assert.throws(() => runOf(document, { from: 'p2', count: 2 }), UsageError);
  assert.throws(() => runOf(document, { from: 'p1', count: 0 }), UsageError);
});

test('a run with no head starts at the first period the document states', () => {
  const run = runOf(line(), {});
  assert.equal(run.head, 'p1');
  assert.ok(startsAtOrigin(line(), run));
});

test('stock enters a run at the origin from the document', () => {
  const document = loop();
  const run = runOf(document, { from: 'p1', count: 1 });
  const opening = openingStock(document, run);
  assert.equal(opening.get('silo/resin'), 40000000);
  assert.equal(opening.get('bin/regrind'), 3000000);
});

test('a run from anywhere else needs the stock it opens with stated', () => {
  const document = loop();
  const run = runOf(document, { from: 'p2', count: 1 });
  assert.throws(() => openingStock(document, run), UsageError);
  const opening = openingStock(document, run, { 'silo/resin': 10, 'bin/regrind': 20 });
  assert.equal(opening.get('silo/resin'), 10);
  assert.equal(opening.get('bin/regrind'), 20);
});

test('an opening stock that is not a count of grams is refused', () => {
  const document = loop();
  const run = runOf(document, { from: 'p2', count: 1 });
  assert.throws(() => openingStock(document, run, { 'silo/resin': -1, 'bin/regrind': 0 }), UsageError);
});
