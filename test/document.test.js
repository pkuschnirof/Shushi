import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { buildDocument, loadDocument, describe } from '../src/plant/document.js';
import { UsageError } from '../src/errors.js';
import { lineRaw, line, loop } from './_fixture.js';
import { ROOT } from '../src/cli/load.js';

test('a document answers for what it holds and refuses what it does not', () => {
  const document = line();
  assert.equal(document.node('press').recipe, 'mould');
  assert.equal(document.stream('s2').from, 'silo');
  assert.equal(document.material('resin').class, 'polymer');
  assert.equal(document.source('weighbridge').toleranceRelative, 2000);
  assert.throws(() => document.node('nowhere'), UsageError);
  assert.throws(() => document.stream('s99'), UsageError);
});

test('a document indexes what arrives at and leaves each node', () => {
  const document = loop();
  assert.deepEqual(document.inflowsOf('press').map((stream) => stream.id), ['s2', 's3']);
  assert.deepEqual(document.outflowsOf('press').map((stream) => stream.id), ['s4', 's5', 's6']);
  assert.deepEqual(document.inflowsOf('intake'), []);
});

test('holdings are one per store and material', () => {
  const document = loop();
  assert.deepEqual(document.holdings.map((holding) => `${holding.node}/${holding.material}`), [
    'silo/resin',
    'bin/regrind',
  ]);
});

test('opening stock is read from the document and defaults to nothing', () => {
  const document = loop();
  assert.equal(document.openingOf('silo', 'resin'), 40000000);
  assert.equal(document.openingOf('bin', 'nothing'), 0);
});

test('a document knows which of its nodes are passive and which are at the boundary', () => {
  const document = loop();
  assert.ok(document.isPassive('silo'));
  assert.ok(!document.isPassive('press'));
  assert.ok(document.isBoundary('intake'));
  assert.ok(document.isBoundary('skip'));
  assert.deepEqual(document.lossNodes(), ['skip']);
});

test('the figures a report heads a page with', () => {
  const shape = describe(loop());
  assert.equal(shape.nodes, 8);
  assert.equal(shape.streams, 9);
  assert.equal(shape.process, 2);
  assert.equal(shape.store, 2);
  assert.equal(shape.sink, 3);
  assert.equal(shape.holdings, 2);
});

test('a document that is not an object is refused', () => {
  assert.throws(() => buildDocument([]), UsageError);
  assert.throws(() => buildDocument(null), UsageError);
});

test('a document missing a required list is refused', () => {
  const raw = lineRaw();
  delete raw.streams;
  assert.throws(() => buildDocument(raw), UsageError);
});

test('each shipped plant loads and states what it claims', async () => {
  for (const name of ['moulding', 'extrusion', 'blending']) {
    const document = await loadDocument(join(ROOT, 'plants', `${name}.json`));
    const shape = describe(document);
    assert.ok(shape.nodes > 8, `${name} has ${shape.nodes} nodes`);
    assert.ok(shape.streams >= 13, `${name} has ${shape.streams} streams`);
    assert.ok(shape.process >= 3, `${name} has ${shape.process} processes`);
    assert.ok(shape.periods >= 3, `${name} has ${shape.periods} periods`);
    assert.ok(document.lossNodes().length >= 1, `${name} declares no loss`);
  }
});
