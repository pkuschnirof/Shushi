import test from 'node:test';
import assert from 'node:assert/strict';
import { sidesOf, lockedProportions, shareOf, processes } from '../src/plant/recipe.js';
import { buildDocument } from '../src/plant/document.js';
import { UsageError } from '../src/errors.js';
import { line, loop, loopRaw } from './_fixture.js';

test('a recipe is read against the streams that carry its materials', () => {
  const sides = sidesOf(loop(), 'press');
  assert.equal(sides.recipe, 'mould');
  assert.deepEqual(sides.inputs.members.map((member) => member.material), ['resin', 'regrind']);
  assert.deepEqual(sides.inputs.members[0].streams, ['s2']);
  assert.deepEqual(sides.outputs.members.map((member) => member.material), ['part', 'sprue', 'purge']);
  assert.equal(sides.inputs.parts, 1000);
  assert.equal(sides.outputs.parts, 1000);
});

test('asking a store for its recipe is refused', () => {
  assert.throws(() => sidesOf(loop(), 'silo'), UsageError);
});

test('a recipe that states a material no stream carries is refused when read', () => {
  const raw = loopRaw();
  raw.streams = raw.streams.filter((stream) => stream.id !== 's3');
  const document = buildDocument(raw);
  assert.throws(() => sidesOf(document, 'press'), UsageError);
});

test('a stream the recipe does not state is refused when read', () => {
  const raw = loopRaw();
  raw.streams.push({ id: 's10', from: 'silo', to: 'press', material: 'resin' });
  raw.streams.push({ id: 's11', from: 'bin', to: 'grinder', material: 'regrind' });
  const document = buildDocument(raw);
  assert.throws(() => sidesOf(document, 'grinder'), UsageError);
});

test('two streams of the same material are one member of the recipe', () => {
  const raw = loopRaw();
  raw.streams.push({ id: 's10', from: 'silo', to: 'press', material: 'resin' });
  const sides = sidesOf(buildDocument(raw), 'press');
  assert.deepEqual(sides.inputs.members[0].streams, ['s10', 's2']);
});

test('only a locked member makes a statement beyond conservation', () => {
  const statements = lockedProportions(loop(), 'press');
  assert.deepEqual(
    statements.map((statement) => `${statement.side}:${statement.material}`),
    ['in:resin', 'out:sprue', 'out:purge'],
  );
  const resin = statements[0];
  assert.equal(resin.parts, 940);
  assert.equal(resin.sideParts, 1000);
  assert.deepEqual(resin.sideStreams, ['s2', 's3']);
});

test('a side with nothing locked makes no statement', () => {
  const statements = lockedProportions(line(), 'press');
  assert.deepEqual(statements.map((statement) => statement.material), ['purge']);
});

test('a share is the parts of a member against the parts of the recipe', () => {
  assert.deepEqual(shareOf(loop(), 'mould', 'out', 'sprue'), { parts: 100, of: 1000 });
  assert.throws(() => shareOf(loop(), 'mould', 'out', 'resin'), UsageError);
});

test('every process of the document is listed with its sides', () => {
  const listed = processes(loop());
  assert.deepEqual(listed.map((entry) => entry.node), ['press', 'grinder']);
  assert.equal(listed[1].inputs.members.length, 1);
});
