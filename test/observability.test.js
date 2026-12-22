import test from 'node:test';
import assert from 'node:assert/strict';
import { determinacy, classify, redundancyOf } from '../src/system/observability.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { ledger } from '../src/mass/matrix.js';
import { createRegister } from '../src/measure/register.js';
import { line, loop, registerOf } from './_fixture.js';

function systemOf(document, periods = 1) {
  return buildSystem(document, runOf(document, { count: periods }));
}

test('with nothing read the statements reach nothing', () => {
  const document = line();
  const system = systemOf(document);
  const outcome = determinacy(system, new Set(), ledger());
  assert.equal(outcome.determined.size, 0);
  assert.equal(outcome.undetermined.size, system.variables.count);
});

test('two readings on a line of four streams reach the rest', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [['s1', 'weighbridge', 'p1', 1000000]],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const classification = classify(system, register);
  assert.deepEqual(classification.loose, []);
  assert.equal(classification.counts.deduced, 3);
  assert.equal(classification.counts['read-once'], 2);
  assert.equal(classification.counts['read-redundant'], 0);
});

test('one reading short of enough leaves the rest loose, and says which', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(document, [['s1', 'weighbridge', 'p1', 1000000]]);
  const classification = classify(system, register);
  assert.ok(classification.loose.length > 0);
  assert.ok(classification.loose.includes('stock:silo/resin@p1'));
});

test('a reading the statements would reach anyway is labelled redundant', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s2', 'hopper-cell', 'p1', 1000000],
      ['s3', 'floor-count', 'p1', 980000],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const classification = classify(system, register);
  assert.equal(classification.counts.loose, 0);
  assert.ok(classification.counts['read-redundant'] > 0);
  const share = redundancyOf(classification);
  assert.equal(share.read, 4);
  assert.ok(Number(share.share) > 0);
});

test('the quick pass labels readings without putting each one to the test', () => {
  const document = loop();
  const system = systemOf(document);
  const register = registerOf(document, [['s1', 'weighbridge', 'p1', 1000000]]);
  const quick = classify(system, register, { redundancy: false });
  assert.equal(quick.counts.read, 1);
  assert.equal(quick.counts['read-redundant'], 0);
  assert.equal(quick.book.eliminations, 1);
});

test('labelling every reading costs one elimination per reading', () => {
  const document = line();
  const system = systemOf(document);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s3', 'floor-count', 'p1', 980000],
    ],
    [['silo', 'resin', 'hopper-cell', 'p1', 40000000]],
  );
  const book = ledger();
  classify(system, register, { book });
  assert.equal(book.eliminations, 1 + register.count());
});

test('an empty register leaves every unknown loose', () => {
  const document = loop();
  const system = systemOf(document);
  const classification = classify(system, createRegister(document));
  assert.equal(classification.loose.length, system.variables.count);
  assert.equal(redundancyOf(classification).read, 0);
});

test('a run of two periods is one system rather than two', () => {
  const document = line();
  const system = systemOf(document, 2);
  const register = registerOf(
    document,
    [
      ['s1', 'weighbridge', 'p1', 1000000],
      ['s1', 'weighbridge', 'p2', 1000000],
    ],
    [
      ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
      ['silo', 'resin', 'hopper-cell', 'p2', 40000000],
    ],
  );
  const classification = classify(system, register, { redundancy: false });
  assert.deepEqual(classification.loose, []);
  assert.equal(classification.counts.deduced, 6);
});
