import test from 'node:test';
import assert from 'node:assert/strict';
import { adjacency, components, cycles, recycleStreams, flowOrder, productStreams } from '../src/plant/topology.js';
import { line, loop } from './_fixture.js';
import { generatePlant } from '../src/generator/plant.js';

test('a line without material fed back has no cycle', () => {
  const document = line();
  assert.deepEqual(cycles(document), []);
  assert.deepEqual(recycleStreams(document), []);
});

test('grinding fed back makes one cycle of the nodes it runs through', () => {
  const document = loop();
  const found = cycles(document);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0], ['bin', 'grinder', 'press']);
});

test('the streams inside a cycle are the ones that carry material back', () => {
  assert.deepEqual(
    recycleStreams(loop()).map((stream) => stream.id),
    ['s3', 's5', 's7'],
  );
});

test('every node appears in exactly one component', () => {
  const document = loop();
  const found = components(document);
  const members = found.flat();
  assert.equal(members.length, document.nodes.length);
  assert.equal(new Set(members).size, document.nodes.length);
});

test('a node follows everything that feeds it where there is no cycle', () => {
  const document = line();
  const order = flowOrder(document);
  const at = (id) => order.indexOf(id);
  assert.ok(at('intake') < at('silo'));
  assert.ok(at('silo') < at('press'));
  assert.ok(at('press') < at('goods'));
  assert.equal(order.length, document.nodes.length);
});

test('a cycle is collapsed rather than ordered', () => {
  const document = loop();
  const order = flowOrder(document);
  assert.equal(order.length, document.nodes.length);
  assert.ok(order.indexOf('intake') < order.indexOf('press'));
});

test('adjacency lists what each node feeds', () => {
  const next = adjacency(loop());
  assert.deepEqual(next.get('press').sort(), ['goods', 'grinder', 'skip']);
  assert.deepEqual(next.get('goods'), []);
});

test('a demand is stated on what a process sends out of the plant, not on a surplus', () => {
  const document = loop();
  assert.deepEqual(productStreams(document).map((stream) => stream.id), ['s4']);
  assert.ok(document.stream('s9').to === 'sale');
});

test('a generated plant of several lines has one circuit through the grinder', () => {
  const document = generatePlant({ seed: 4, lines: 3 });
  const found = cycles(document);
  assert.equal(found.length, 1);
  assert.ok(found[0].includes('grinder'));
  assert.ok(found[0].includes('bin'));
  assert.equal(productStreams(document).length, 3);
});
