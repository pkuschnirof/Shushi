import test from 'node:test';
import assert from 'node:assert/strict';
import { closeRun, weighting, independentStatements, statementsHold, valueOf } from '../src/system/solve.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { imbalances, breaches, reach, readValue } from '../src/system/residual.js';
import { isRefusal } from '../src/errors.js';
import { ZERO, fromInt, equals, add, toDecimal } from '../src/mass/rational.js';
import { ledger } from '../src/mass/matrix.js';
import { createRegister } from '../src/measure/register.js';
import { line, loop, registerOf } from './_fixture.js';

function systemOf(document, periods = 1) {
  return buildSystem(document, runOf(document, { count: periods }));
}

test('a closing satisfies every statement of the document exactly', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [['s1', 'weighbridge', 'p1', 1000000]],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  assert.ok(statementsHold(system, closing));
  assert.ok(equals(valueOf(closing, 'stream:s3@p1'), fromInt(980000)));
  assert.ok(equals(valueOf(closing, 'stream:s4@p1'), fromInt(20000)));
});

test('what the readings do not reach is refused, with the unknowns named', () => {
  const document = line();
  const system = systemOf(document);
  const closing = closeRun(system, createRegister(document));
  assert.ok(isRefusal(closing));
  assert.equal(closing.reason, 'the run leaves unknowns the statements do not reach');
  assert.ok(closing.facts.loose.length > 0);
});

test('two sources that disagree are both moved, the looser one further', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s1', 'floor-count', 'p1', 1040000],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  const moved = new Map(closing.adjustments.map((entry) => [entry.observation.source, entry.adjustment]));
  const tight = Number(toDecimal(moved.get('weighbridge'), 3));
  const loose = Number(toDecimal(moved.get('floor-count'), 3));
  assert.ok(tight > 0, 'the tighter reading moves up');
  assert.ok(loose < 0, 'the looser reading moves down');
  assert.ok(Math.abs(loose) > Math.abs(tight), 'the looser reading moves further');
});

test('a reading the statements reach anyway is moved onto them', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s3', 'weighbridge', 'p1', 1000000],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  assert.ok(closing.adjustments.some((entry) => !equals(entry.adjustment, ZERO)));
  assert.ok(statementsHold(system, closing));
});

test('readings that already satisfy the statements are not moved at all', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s2', 'weighbridge', 'p1', 1000000],
      ['s3', 'weighbridge', 'p1', 980000],
      ['s4', 'weighbridge', 'p1', 20000],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  for (const entry of closing.adjustments) assert.ok(equals(entry.adjustment, ZERO));
});

test('the weight of an unknown is the sum of the weights of its readings', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(document, [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s1', 'weighbridge', 'p1', 1000000],
  ]);
  const { weights } = weighting(system, register);
  const position = system.variables.positionOf('stream:s1@p1');
  const single = weighting(
    system,
    registerOf(document, [['s1', 'weighbridge', 'p1', 1000000]]),
  ).weights.get(position);
  assert.ok(equals(weights.get(position), add(single, single)));
});

test('a statement that follows from the others is dropped rather than solved twice', () => {
  const document = loop();
  const system = systemOf(document);
  const outcome = independentStatements(system, ledger());
  assert.ok(outcome.rank <= system.equations.length);
  assert.equal(outcome.contradictions.length, 0);
});

test('what the readings say an unknown is, is their mean by weight', () => {
  const document = line();
  const agreeing = registerOf(document, [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s1', 'floor-count', 'p1', 1000000],
  ]);
  assert.ok(equals(readValue(document, agreeing, 'stream:s1@p1'), fromInt(1000000)));

  const disagreeing = registerOf(document, [
    ['s1', 'weighbridge', 'p1', 1000000],
    ['s1', 'floor-count', 'p1', 1100000],
  ]);
  const mean = Number(toDecimal(readValue(document, disagreeing, 'stream:s1@p1'), 0));
  assert.ok(mean > 1000000 && mean < 1100000, 'the mean lies between the two readings');
  assert.ok(mean < 1050000, 'and nearer the reading whose source is tighter');
  assert.equal(readValue(document, disagreeing, 'stream:s2@p1'), null);
});

test('a statement every one of whose unknowns is read stands on the readings alone', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s2', 'weighbridge', 'p1', 1000000],
      ['s3', 'weighbridge', 'p1', 900000],
      ['s4', 'weighbridge', 'p1', 20000],
    ],
    [],
  );
  const found = imbalances(system, register);
  const process = found.find((entry) => entry.statement === 'process:press@p1');
  assert.ok(process.complete);
  assert.ok(equals(process.residual, fromInt(80000)));
  assert.ok(!process.within);
  const store = found.find((entry) => entry.statement === 'store:silo/resin@p1');
  assert.ok(!store.complete);
  assert.equal(breaches(system, register).length, 2);
  assert.deepEqual(reach(system, register), {
    statements: 3,
    checkable: 2,
    within: 0,
    breached: 2,
  });
});

test('a closing over two periods carries the stock from one into the next', () => {
  const document = line();
  const system = systemOf(document, 2);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s2', 'weighbridge', 'p1', 900000],
      ['s1', 'weighbridge', 'p2', 1000000],
      ['s2', 'weighbridge', 'p2', 1100000],
    ],
    [],
  );
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  assert.ok(equals(valueOf(closing, 'stock:silo/resin@p1'), fromInt(40100000)));
  assert.ok(equals(valueOf(closing, 'stock:silo/resin@p2'), fromInt(40000000)));
  assert.ok(statementsHold(system, closing));
});
