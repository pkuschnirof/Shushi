// A plant document built from a seed and a count of lines. The shape is always the same — virgin
// material into a store, a blend header, presses drawing on the header and on ground material, one
// grinder taking what the presses offcut, and a surplus leaving as material rather than as product —
// and what the seed moves is the proportions, the tolerances and the quantities.
//
// A generated document is checked by the same schema as a written one, so a seed that produces
// something the engine cannot read fails where a written document would.

import { buildDocument } from '../plant/document.js';
import { sequence } from './random.js';

const MINUTES_PER_DAY = 1440;

export function generatePlantRaw({ seed = 1, lines = 2, periods = 2 } = {}) {
  const draw = sequence(seed);
  const regrindParts = draw.between(40, 120);
  const sprueParts = draw.between(80, 160);
  const purgeParts = draw.between(10, 30);
  const grindLoss = draw.between(5, 25);

  const materials = [
    { id: 'resin', class: 'polymer', label: 'virgin polymer' },
    { id: 'regrind', class: 'polymer', label: 'ground polymer' },
    { id: 'sprue', class: 'offcut', label: 'runner and offcut' },
    { id: 'purge', class: 'residue', label: 'purge and sweepings' },
  ];
  const nodes = [
    { id: 'intake', kind: 'source', label: 'goods inwards' },
    { id: 'silo', kind: 'store', holds: ['resin'], label: 'resin silo' },
    { id: 'header', kind: 'junction', label: 'blend header' },
    { id: 'bin', kind: 'store', holds: ['regrind'], label: 'regrind bin' },
    { id: 'grinder', kind: 'process', recipe: 'grind', label: 'granulator' },
    { id: 'goods', kind: 'sink', label: 'finished goods' },
    { id: 'sale', kind: 'sink', label: 'material sold on' },
    { id: 'skip', kind: 'sink', loss: true, label: 'skip' },
  ];
  const streams = [
    { id: 'in-resin', from: 'intake', to: 'silo', material: 'resin' },
    { id: 'silo-header', from: 'silo', to: 'header', material: 'resin' },
    { id: 'grinder-bin', from: 'grinder', to: 'bin', material: 'regrind' },
    { id: 'grinder-skip', from: 'grinder', to: 'skip', material: 'purge' },
    { id: 'bin-sale', from: 'bin', to: 'sale', material: 'regrind' },
  ];
  const recipes = [
    {
      id: 'grind',
      inputs: [{ material: 'sprue', parts: 1000 }],
      outputs: [
        { material: 'regrind', parts: 1000 - grindLoss },
        { material: 'purge', parts: grindLoss, locked: true },
      ],
    },
  ];

  for (let line = 1; line <= lines; line += 1) {
    const part = `part-${line}`;
    materials.push({ id: part, class: 'goods', label: `moulding ${line}` });
    nodes.push({ id: `press-${line}`, kind: 'process', recipe: `mould-${line}`, label: `press ${line}` });
    recipes.push({
      id: `mould-${line}`,
      inputs: [
        { material: 'resin', parts: 1000 - regrindParts, locked: true },
        { material: 'regrind', parts: regrindParts },
      ],
      outputs: [
        { material: part, parts: 1000 - sprueParts - purgeParts },
        { material: 'sprue', parts: sprueParts, locked: true },
        { material: 'purge', parts: purgeParts, locked: true },
      ],
    });
    streams.push(
      { id: `header-press-${line}`, from: 'header', to: `press-${line}`, material: 'resin' },
      { id: `bin-press-${line}`, from: 'bin', to: `press-${line}`, material: 'regrind' },
      { id: `press-goods-${line}`, from: `press-${line}`, to: 'goods', material: part },
      { id: `press-grinder-${line}`, from: `press-${line}`, to: 'grinder', material: 'sprue' },
      { id: `press-skip-${line}`, from: `press-${line}`, to: 'skip', material: 'purge' },
    );
  }

  const sources = [
    { id: 'weighbridge', toleranceRelative: draw.between(1000, 3000), label: 'weighbridge' },
    { id: 'hopper-cell', toleranceRelative: draw.between(5000, 12000), label: 'hopper load cell' },
    { id: 'belt-scale', toleranceRelative: draw.between(8000, 20000), label: 'belt scale' },
    { id: 'floor-count', toleranceRelative: draw.between(20000, 40000), label: 'counted on the floor' },
  ];

  const window = [];
  for (let period = 1; period <= periods; period += 1) {
    window.push({
      id: `p${period}`,
      from: (period - 1) * MINUTES_PER_DAY,
      to: period * MINUTES_PER_DAY,
    });
  }

  return {
    name: `generated plant of ${lines} lines`,
    allowanceRelative: draw.between(1000, 4000),
    materials,
    sources,
    recipes,
    nodes,
    streams,
    periods: window,
    openings: [
      { node: 'silo', material: 'resin', grams: draw.between(10, 400) * 1000000 },
      { node: 'bin', material: 'regrind', grams: draw.between(1, 40) * 1000000 },
    ],
  };
}

export function generatePlant(options) {
  return buildDocument(generatePlantRaw(options));
}
