// Small documents the tests are written against. Each one is the smallest plant that still makes
// the statement under test: a line with one process, the same line with grinding fed back, and a
// line whose store is read by two sources that disagree.

import { buildDocument } from '../src/plant/document.js';
import { createRegister } from '../src/measure/register.js';
import { streamObservation, stockObservation } from '../src/measure/observation.js';

export const MINUTES_PER_DAY = 1440;

export function lineRaw() {
  return {
    name: 'one line',
    allowanceRelative: 2000,
    materials: [
      { id: 'resin', class: 'polymer' },
      { id: 'part', class: 'goods' },
      { id: 'purge', class: 'residue' },
    ],
    sources: [
      { id: 'weighbridge', toleranceRelative: 2000 },
      { id: 'hopper-cell', toleranceRelative: 8000 },
      { id: 'floor-count', toleranceRelative: 20000 },
    ],
    recipes: [
      {
        id: 'mould',
        inputs: [{ material: 'resin', parts: 1000 }],
        outputs: [
          { material: 'part', parts: 980 },
          { material: 'purge', parts: 20, locked: true },
        ],
      },
    ],
    nodes: [
      { id: 'intake', kind: 'source' },
      { id: 'silo', kind: 'store', holds: ['resin'] },
      { id: 'press', kind: 'process', recipe: 'mould' },
      { id: 'goods', kind: 'sink' },
      { id: 'skip', kind: 'sink', loss: true },
    ],
    streams: [
      { id: 's1', from: 'intake', to: 'silo', material: 'resin' },
      { id: 's2', from: 'silo', to: 'press', material: 'resin' },
      { id: 's3', from: 'press', to: 'goods', material: 'part' },
      { id: 's4', from: 'press', to: 'skip', material: 'purge' },
    ],
    periods: [
      { id: 'p1', from: 0, to: MINUTES_PER_DAY },
      { id: 'p2', from: MINUTES_PER_DAY, to: 2 * MINUTES_PER_DAY },
    ],
    openings: [{ node: 'silo', material: 'resin', grams: 40000000 }],
  };
}

export function line() {
  return buildDocument(lineRaw());
}

/** The same line with sprue ground and fed back into the silo, which makes the graph a cycle. */
export function loopRaw() {
  const raw = lineRaw();
  raw.name = 'one line with grinding';
  raw.materials.push({ id: 'sprue', class: 'offcut' }, { id: 'regrind', class: 'polymer' });
  raw.recipes = [
    {
      id: 'mould',
      inputs: [
        { material: 'resin', parts: 940, locked: true },
        { material: 'regrind', parts: 60 },
      ],
      outputs: [
        { material: 'part', parts: 880 },
        { material: 'sprue', parts: 100, locked: true },
        { material: 'purge', parts: 20, locked: true },
      ],
    },
    {
      id: 'grind',
      inputs: [{ material: 'sprue', parts: 1000 }],
      outputs: [
        { material: 'regrind', parts: 985 },
        { material: 'purge', parts: 15, locked: true },
      ],
    },
  ];
  raw.nodes = [
    { id: 'intake', kind: 'source' },
    { id: 'silo', kind: 'store', holds: ['resin'] },
    { id: 'bin', kind: 'store', holds: ['regrind'] },
    { id: 'press', kind: 'process', recipe: 'mould' },
    { id: 'grinder', kind: 'process', recipe: 'grind' },
    { id: 'goods', kind: 'sink' },
    { id: 'sale', kind: 'sink' },
    { id: 'skip', kind: 'sink', loss: true },
  ];
  raw.streams = [
    { id: 's1', from: 'intake', to: 'silo', material: 'resin' },
    { id: 's2', from: 'silo', to: 'press', material: 'resin' },
    { id: 's3', from: 'bin', to: 'press', material: 'regrind' },
    { id: 's4', from: 'press', to: 'goods', material: 'part' },
    { id: 's5', from: 'press', to: 'grinder', material: 'sprue' },
    { id: 's6', from: 'press', to: 'skip', material: 'purge' },
    { id: 's7', from: 'grinder', to: 'bin', material: 'regrind' },
    { id: 's8', from: 'grinder', to: 'skip', material: 'purge' },
    { id: 's9', from: 'bin', to: 'sale', material: 'regrind' },
  ];
  raw.openings = [
    { node: 'silo', material: 'resin', grams: 40000000 },
    { node: 'bin', material: 'regrind', grams: 3000000 },
  ];
  return raw;
}

export function loop() {
  return buildDocument(loopRaw());
}

/** A register over a document, built from plain triples. */
export function registerOf(document, streams = [], stocks = []) {
  const register = createRegister(document);
  for (const [stream, source, period, grams] of streams) {
    register.add(streamObservation({ stream, source, period, grams }), `stream ${stream}`);
  }
  for (const [node, material, source, period, grams] of stocks) {
    register.add(
      stockObservation({ node, material, source, period, grams }),
      `stock ${node}/${material}`,
    );
  }
  return register;
}
