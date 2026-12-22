// Write the movements of a closing: whole grams per stream and per holding, and the rounding each
// statement carries. This is what the next system posts.
//
//   node src/cli/emit.js --plant=moulding --periods=1 --out=.tmp/movements.json

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagText, flagNumber } from './load.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { encodeMovements, emittedHolds } from '../contract/movements.js';
import { isRefusal } from '../errors.js';
import { ledger } from '../mass/matrix.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const run = runFor(document, given);
  const register = await readingsOf(document, run, given);
  const system = buildSystem(document, run);
  const closing = closeRun(system, register, { book: ledger() });

  console.log(`plant      ${heading(document, { periods: run.periods.length })}`);
  if (isRefusal(closing)) {
    console.log('');
    console.log(`refused    ${closing.reason}`);
    process.exitCode = 1;
  } else {
    const encoded = encodeMovements(document, system, closing);
    const breaches = emittedHolds(document, encoded);
    const path = flagText(given, 'out');
    if (path !== null) {
      const target = resolve(process.cwd(), path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, `${JSON.stringify(encoded, null, 2)}\n`, 'utf8');
      console.log('');
      console.log(`wrote      ${target}`);
    }
    console.log('');
    console.log(
      table(
        encoded.periods.map((period) => ({
          period: period.period,
          streams: period.streams.length,
          holdings: period.stocks.length,
          rounding: period.rounding.length,
          grams_rounded: period.rounding.reduce((acc, item) => acc + Math.abs(item.grams), 0),
        })),
        ['period', 'streams', 'holdings', 'rounding', 'grams_rounded'],
      ),
    );
    console.log('');
    console.log(`emitted    ${breaches.length} statements of the emitted document do not hold`);
    if (breaches.length > 0) process.exitCode = 1;
    if (path === null) {
      console.log('');
      const shown = encoded.periods[0].streams.slice(0, flagNumber(given, 'rows', 12));
      console.log(table(shown, ['stream', 'from', 'to', 'material', 'grams']));
    }
  }
} catch (error) {
  fail(error);
}
