import test from 'node:test';
import assert from 'node:assert/strict';
import { ranked, settles, localise, verdictOf } from '../src/system/detect.js';
import { closeRun } from '../src/system/solve.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { isRefusal } from '../src/errors.js';
import { line, registerOf } from './_fixture.js';

function closingOf(document, streams, stocks = []) {
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, streams, stocks);
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing), isRefusal(closing) ? closing.reason : '');
  return { system, register, closing };
}

const agreeing = [
  ['s1', 'weighbridge', 'p1', 1000000],
  ['s2', 'weighbridge', 'p1', 1000000],
  ['s3', 'weighbridge', 'p1', 980000],
  ['s4', 'weighbridge', 'p1', 20000],
];

test('readings are ordered by how far each had to move in its own deviations', () => {
  const document = line();
  const { system, closing } = closingOf(document, agreeing, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  const order = ranked(system, closing);
  assert.equal(order.length, 5);
  for (let index = 1; index < order.length; index += 1) {
    const before = Math.abs(Number(order[index - 1].standardised.n) / Number(order[index - 1].standardised.d));
    const after = Math.abs(Number(order[index].standardised.n) / Number(order[index].standardised.d));
    assert.ok(before >= after - 1e-9);
  }
});

test('readings that agree with the statements settle', () => {
  const document = line();
  const { system, closing } = closingOf(document, agreeing, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  assert.ok(settles(system, closing));
  const outcome = localise(system, closingOf(document, agreeing, [['silo', 'resin', 'hopper-cell', 'p1', 40000000]]).register, closing);
  assert.ok(outcome.settled);
  assert.equal(outcome.culprit, null);
  assert.match(verdictOf(outcome), /inside the deviation/);
});

test('one reading far out of step is named, and the rest settle without it', () => {
  const document = line();
  const skewed = [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s2', 'weighbridge', 'p1', 1000000],
    ['s3', 'weighbridge', 'p1', 980000],
    ['s4', 'weighbridge', 'p1', 20000],
    ['s3', 'floor-count', 'p1', 700000],
  ];
  const { system, register, closing } = closingOf(document, skewed, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  assert.ok(!settles(system, closing));
  const outcome = localise(system, register, closing, { depth: 3 });
  assert.notEqual(outcome.culprit, null);
  assert.equal(outcome.culprit.source, 'floor-count');
  assert.match(verdictOf(outcome), /out of step/);
});

test('a gap no single reading accounts for is reported as mass that left', () => {
  const document = line();
  const spread = [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s2', 'weighbridge', 'p1', 1000000],
    ['s3', 'weighbridge', 'p1', 700000],
    ['s4', 'weighbridge', 'p1', 20000],
    ['s3', 'weighbridge', 'p1', 700000],
    ['s4', 'weighbridge', 'p1', 20000],
  ];
  const { system, register, closing } = closingOf(document, spread, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  assert.ok(!settles(system, closing));
  const outcome = localise(system, register, closing, { depth: 6 });
  assert.equal(outcome.culprit, null);
  assert.match(verdictOf(outcome), /no single reading/);
});

test('the reading moved furthest in its own deviations is the one tested first', () => {
  const document = line();
  const skewed = [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s2', 'weighbridge', 'p1', 1000000],
    ['s3', 'weighbridge', 'p1', 980000],
    ['s4', 'weighbridge', 'p1', 20000],
    ['s3', 'floor-count', 'p1', 700000],
  ];
  const { system, register, closing } = closingOf(document, skewed, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  const outcome = localise(system, register, closing, { depth: 1 });
  assert.equal(outcome.verdicts[0].source, 'floor-count');
  assert.equal(outcome.verdicts[0].variable, 'stream:s3@p1');
  assert.equal(outcome.verdicts.length, register.count());
  assert.equal(new Set(outcome.verdicts.map((entry) => `${entry.variable}/${entry.source}`)).size >= 1, true);
});

test('the depth bounds how many readings are tested and names the rest untested', () => {
  const document = line();
  const spread = [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s2', 'weighbridge', 'p1', 1000000],
    ['s3', 'weighbridge', 'p1', 700000],
    ['s4', 'weighbridge', 'p1', 20000],
    ['s3', 'weighbridge', 'p1', 700000],
    ['s4', 'weighbridge', 'p1', 20000],
  ];
  const { system, register, closing } = closingOf(document, spread, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  const outcome = localise(system, register, closing, { depth: 2 });
  assert.equal(outcome.tested, 2);
  assert.equal(outcome.verdicts.filter((entry) => entry.verdict === 'untested').length, register.count() - 2);
});

test('a closing that already settles has nothing to localise', () => {
  const document = line();
  const { system, register, closing } = closingOf(document, agreeing, [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  const outcome = localise(system, register, closing);
  assert.equal(outcome.tested, 0);
  assert.equal(outcome.culprit, null);
  assert.ok(outcome.settled);
});
