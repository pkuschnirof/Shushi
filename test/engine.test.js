import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, describe, describeRun, describeSystem } from '../src/engine.js';
import { isRefusal } from '../src/errors.js';
import { equals, ZERO } from '../src/mass/rational.js';
import { line, loop, registerOf } from './_fixture.js';

const readings = [
  ['s1', 'weighbridge', 'p1', 1000000],
  ['s2', 'weighbridge', 'p1', 1000000],
  ['s3', 'weighbridge', 'p1', 980000],
  ['s4', 'weighbridge', 'p1', 20000],
];

function engineOf(document = line()) {
  return createEngine(document, {
    register: registerOf(document, readings, [['silo', 'resin', 'hopper-cell', 'p1', 40000000]]),
  });
}

test('an engine built with no readings holds an empty register', () => {
  const engine = createEngine(line());
  assert.equal(engine.register.count(), 0);
  assert.equal(describe(engine).observations, 0);
});

test('the engine closes a run and passes its own gate', () => {
  const engine = engineOf();
  const { system, closing } = engine.close({ count: 1 });
  assert.ok(!isRefusal(closing));
  assert.ok(engine.gate(system, closing.values).passes);
  assert.equal(describeSystem(system).unknowns, 5);
});

test('the engine labels what its readings reach', () => {
  const engine = engineOf();
  const { classification } = engine.observe({ count: 1, redundancy: false });
  assert.deepEqual(classification.loose, []);
  assert.equal(classification.counts.read, 5);
});

test('the engine reports the account of each period and the losses of one', () => {
  const engine = engineOf();
  const { system, closing } = engine.close({ count: 1 });
  const ledgerOf = engine.accounts(system, closing);
  assert.equal(ledgerOf.length, 1);
  assert.ok(ledgerOf[0].holds);
  const losses = engine.losses(closing, 'p1');
  assert.equal(losses.losses.length, 1);
  assert.equal(losses.yields.length, 1);
  assert.deepEqual(losses.byClass.map((entry) => entry.class), ['residue']);
});

test('the engine answers a requirement from the same document', () => {
  const engine = engineOf(loop());
  const solved = engine.requirement({ s4: 880000 });
  assert.ok(!isRefusal(solved));
  assert.ok(!equals(solved.flows.get('s1'), ZERO));
});

test('the engine reports what its readings cover and what they miss', () => {
  const engine = engineOf();
  const spread = engine.coverage({ count: 1 });
  assert.equal(spread.observations, 5);
  assert.equal(spread.streamsRead, 4);
  assert.equal(spread.stockRead, 1);
  const found = engine.reach({ count: 1 });
  assert.equal(found.statements, 3);
  assert.equal(found.breached, 0);
});

test('the engine localises a gap without being handed a closing', () => {
  const document = line();
  const engine = createEngine(document, {
    register: registerOf(
      document,
      [...readings, ['s3', 'floor-count', 'p1', 700000]],
      [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
    ),
  });
  const { outcome } = engine.localise({ count: 1, depth: 3 });
  assert.notEqual(outcome, null);
  assert.notEqual(outcome.culprit, null);
  assert.equal(outcome.culprit.source, 'floor-count');
});

test('the figures a command heads a page with', () => {
  const shape = describe(engineOf(loop()));
  assert.equal(shape.cycles, 1);
  assert.equal(shape.cycleNodes, 3);
  assert.equal(shape.recycleStreams, 3);
  assert.equal(shape.streams, 9);
});

test('a run describes itself by its ends', () => {
  const engine = engineOf();
  assert.match(describeRun(engine.runOf({ count: 2 })), /p1\.\.p2/);
});

test('the engine refuses a run that leaves the document', () => {
  const engine = engineOf();
  assert.throws(() => engine.runOf({ from: 'p2', count: 4 }));
});

test('the imbalances the engine reports are the ones its readings leave', () => {
  const document = line();
  const engine = createEngine(document, {
    register: registerOf(document, [
      ['s2', 'weighbridge', 'p1', 1000000],
      ['s3', 'weighbridge', 'p1', 900000],
      ['s4', 'weighbridge', 'p1', 20000],
    ]),
  });
  const found = engine.imbalances({ count: 1 });
  const process = found.find((entry) => entry.statement === 'process:press@p1');
  assert.ok(process.complete);
  assert.ok(!process.within);
});
