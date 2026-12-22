// Write a generated plant and a set of readings over it, so a case can be kept and run again.
//
//   node src/cli/generate.js --seed=7 --lines=3 --out=.tmp

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { flags, table, fail, flagNumber, flagText } from './load.js';
import { generatePlantRaw } from '../generator/plant.js';
import { buildDocument, describe } from '../plant/document.js';
import { runOf } from '../period/sequence.js';
import { generateObservations, scaleFor } from '../generator/observations.js';
import { encodeObservations } from '../contract/observations.js';
import { isRefusal } from '../errors.js';

try {
  const given = flags();
  const seed = flagNumber(given, 'seed', 1);
  const lines = flagNumber(given, 'lines', 2);
  const periods = flagNumber(given, 'periods', 2);
  const out = resolve(process.cwd(), flagText(given, 'out', '.tmp'));

  const raw = generatePlantRaw({ seed, lines, periods: periods + 1 });
  const document = buildDocument(raw);
  const run = runOf(document, { count: periods });
  const register = generateObservations(document, run, {
    seed,
    scale: scaleFor(seed),
    coverage: flagNumber(given, 'coverage', 1000000),
    wild: flagNumber(given, 'wild', 0),
  });
  if (isRefusal(register)) {
    throw new Error(`${register.reason}: ${JSON.stringify(register.facts)}`);
  }

  await mkdir(out, { recursive: true });
  const plantPath = join(out, `plant-${seed}-${lines}.json`);
  const readingsPath = join(out, `readings-${seed}-${lines}.json`);
  await writeFile(plantPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
  await writeFile(
    readingsPath,
    `${JSON.stringify(encodeObservations(document, register), null, 2)}\n`,
    'utf8',
  );

  const shape = describe(document);
  console.log(
    table(
      [
        { wrote: plantPath, entries: shape.nodes + shape.streams },
        { wrote: readingsPath, entries: register.count() },
      ],
      ['wrote', 'entries'],
    ),
  );
  console.log('');
  console.log(
    `plant      ${shape.nodes} nodes · ${shape.streams} streams · ${shape.materials} materials · ${shape.periods} periods`,
  );
  console.log(`run        ${run.head} to ${run.tail}`);
} catch (error) {
  fail(error);
}
