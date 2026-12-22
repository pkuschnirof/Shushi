import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocument } from '../src/plant/schema.js';
import { UsageError } from '../src/errors.js';
import { lineRaw, loopRaw } from './_fixture.js';

function refusedBy(change) {
  const raw = lineRaw();
  change(raw);
  return () => checkDocument(raw);
}

test('a written document is accepted and frozen', () => {
  const document = checkDocument(lineRaw());
  assert.equal(document.unit, 'gram');
  assert.ok(Object.isFrozen(document));
  assert.ok(Object.isFrozen(document.nodes));
});

test('a name outside the accepted shape is refused', () => {
  assert.throws(refusedBy((raw) => { raw.nodes[0].id = 'Intake'; }), UsageError);
  assert.throws(refusedBy((raw) => { raw.nodes[0].id = ''; }), UsageError);
});

test('a name stated twice is refused', () => {
  assert.throws(refusedBy((raw) => { raw.streams[1].id = 's1'; }), UsageError);
});

test('a stream that names no node is refused', () => {
  assert.throws(refusedBy((raw) => { raw.streams[0].from = 'nowhere'; }), UsageError);
});

test('a stream that leaves a sink or arrives at a source is refused', () => {
  assert.throws(refusedBy((raw) => { raw.streams[2].from = 'goods'; }), UsageError);
  assert.throws(refusedBy((raw) => { raw.streams[2].to = 'intake'; }), UsageError);
});

test('a stream into a store that does not hold the material is refused', () => {
  assert.throws(refusedBy((raw) => { raw.streams[0].material = 'part'; }), UsageError);
});

test('a store that holds nothing is refused', () => {
  assert.throws(refusedBy((raw) => { raw.nodes[1].holds = []; }), UsageError);
});

test('a process with no recipe, and a recipe on what is not a process, are both refused', () => {
  assert.throws(refusedBy((raw) => { delete raw.nodes[2].recipe; }), UsageError);
  assert.throws(refusedBy((raw) => { raw.nodes[1].recipe = 'mould'; }), UsageError);
});

test('a recipe whose sides do not state the same parts is refused', () => {
  assert.throws(
    refusedBy((raw) => {
      raw.recipes[0].outputs[0].parts = 900;
    }),
    UsageError,
  );
});

test('a recipe naming a material the document does not state is refused', () => {
  assert.throws(refusedBy((raw) => { raw.recipes[0].inputs[0].material = 'steel'; }), UsageError);
});

test('a loss marked on what is not a sink is refused', () => {
  assert.throws(refusedBy((raw) => { raw.nodes[1].loss = true; }), UsageError);
});

test('periods that overlap or end before they start are refused', () => {
  assert.throws(refusedBy((raw) => { raw.periods[1].from = 0; }), UsageError);
  assert.throws(refusedBy((raw) => { raw.periods[0].to = 0; }), UsageError);
});

test('an opening stock on what is not a store is refused', () => {
  assert.throws(refusedBy((raw) => { raw.openings[0].node = 'press'; }), UsageError);
});

test('an opening stock of a material the store does not hold is refused', () => {
  assert.throws(refusedBy((raw) => { raw.openings[0].material = 'part'; }), UsageError);
});

test('an allowance below one part is refused', () => {
  assert.throws(refusedBy((raw) => { raw.allowanceRelative = 0; }), UsageError);
});

test('a document with grinding fed back is accepted', () => {
  const document = checkDocument(loopRaw());
  assert.equal(document.streams.length, 9);
  assert.equal(document.recipes.length, 2);
});
