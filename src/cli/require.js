// What has to move for a stated quantity to leave, and what a gram of each product draws across the
// boundary of the plant once what comes back is counted.
//
//   node src/cli/require.js --plant=moulding --demand=press-goods-1=8000000

import { flags, documentOf, table, heading, fail, flagText, flagNumber } from './load.js';
import { requirementFor, boundaryOf } from '../forward/requirement.js';
import { agree, intensityOf } from '../forward/expand.js';
import { productStreams } from '../plant/topology.js';
import { isRefusal } from '../errors.js';
import { toDecimal, add, ZERO } from '../mass/rational.js';
import { asKilograms } from '../mass/quantity.js';
import { ledger } from '../mass/matrix.js';

function demandOf(document, given) {
  const stated = flagText(given, 'demand');
  if (stated === null) {
    const each = flagNumber(given, 'each', 1000000);
    return Object.fromEntries(productStreams(document).map((stream) => [stream.id, each]));
  }
  const out = {};
  for (const part of stated.split(',')) {
    const split = part.indexOf('=');
    out[part.slice(0, split)] = Number(part.slice(split + 1));
  }
  return out;
}

try {
  const given = flags();
  const document = await documentOf(given);
  const demand = demandOf(document, given);
  const book = ledger();

  console.log(`plant      ${heading(document)}`);
  console.log('');
  console.log(
    table(
      Object.entries(demand).map(([stream, grams]) => ({
        demanded: stream,
        material: document.stream(stream).material,
        kilograms: (grams / 1000).toFixed(3),
      })),
      ['demanded', 'material', 'kilograms'],
    ),
  );

  const solved = requirementFor(document, demand, { book });
  if (isRefusal(solved)) {
    console.log('');
    console.log(`refused    ${solved.reason}`);
    for (const [name, value] of Object.entries(solved.facts)) {
      console.log(`           ${name}: ${Array.isArray(value) ? value.slice(0, 10).join(', ') : value}`);
    }
    process.exitCode = 1;
  } else {
    const edge = boundaryOf(document, solved);
    console.log('');
    console.log(
      table(
        [
          ...edge.entering.map((entry) => ({
            crossing: 'in',
            stream: entry.stream,
            material: entry.material,
            kilograms: asKilograms(entry.mass),
          })),
          ...edge.leaving.map((entry) => ({
            crossing: entry.loss ? 'lost' : 'out',
            stream: entry.stream,
            material: entry.material,
            kilograms: asKilograms(entry.mass),
          })),
        ],
        ['crossing', 'stream', 'material', 'kilograms'],
      ),
    );
    console.log('');
    const rows = [];
    for (const stream of productStreams(document)) {
      const intensity = intensityOf(document, stream.id, { book });
      if (isRefusal(intensity)) continue;
      for (const entry of intensity.entering) {
        rows.push({
          product: stream.material,
          draws: entry.material,
          perGram: toDecimal(entry.perGram, 6),
          lostPerGram: toDecimal(
            intensity.lost.reduce((acc, item) => add(acc, item.perGram), ZERO),
            6,
          ),
        });
      }
    }
    console.log(table(rows, ['product', 'draws', 'perGram', 'lostPerGram']));
    const both = agree(document, demand, { book });
    console.log('');
    console.log(
      `routes     ${both.compared} streams compared whole against per-gram, ${both.disagreements.length} disagreements`,
    );
    if (both.disagreements.length > 0) process.exitCode = 1;
    console.log('');
    console.log(`cost       ${book.terms} terms evaluated over ${book.eliminations} eliminations`);
  }
} catch (error) {
  fail(error);
}
