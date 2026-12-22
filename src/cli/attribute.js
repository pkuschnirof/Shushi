// What was lost, where it left and as what, and how much of what each process took in it kept.
//
//   node src/cli/attribute.js --plant=moulding --periods=1

import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagNumber } from './load.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { lossesIn, byNode, byClass, yields } from '../attribute/loss.js';
import { accountOf } from '../attribute/account.js';
import { isRefusal } from '../errors.js';
import { toDecimal } from '../mass/rational.js';
import { asKilograms } from '../mass/quantity.js';
import { ledger } from '../mass/matrix.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const run = runFor(document, given);
  const register = await readingsOf(document, run, given);
  const system = buildSystem(document, run);
  const book = ledger();
  const closing = closeRun(system, register, { book });

  console.log(`plant      ${heading(document, { periods: run.periods.length })}`);
  if (isRefusal(closing)) {
    console.log('');
    console.log(`refused    ${closing.reason}`);
    process.exitCode = 1;
  } else {
    const rows = flagNumber(given, 'rows', 10);
    for (const period of run.periods) {
      const account = accountOf(document, system, closing, period.id);
      console.log('');
      console.log(`period ${period.id}`);
      console.log(
        `           ${asKilograms(account.entered)} kg in, ${asKilograms(account.shipped)} kg out as product, ${asKilograms(account.lost)} kg out as loss`,
      );
      console.log('');
      console.log(
        table(
          byNode(document, closing, period.id)
            .slice(0, rows)
            .map((entry) => ({
              node: entry.node,
              lost: asKilograms(entry.mass),
              taken: asKilograms(entry.taken),
              share: entry.share,
              as: entry.materials.map((item) => item.material).join(' '),
            })),
          ['node', 'lost', 'taken', 'share', 'as'],
        ),
      );
      console.log('');
      console.log(
        table(
          byClass(document, closing, period.id).map((entry) => ({
            class: entry.class,
            lost: asKilograms(entry.mass),
          })),
          ['class', 'lost'],
        ),
      );
      console.log('');
      console.log(
        table(
          yields(document, closing, period.id)
            .slice(0, rows)
            .map((entry) => ({
              process: entry.node,
              taken: asKilograms(entry.taken),
              kept: asKilograms(entry.kept),
              lost: asKilograms(entry.lost),
              ratio: entry.ratio === null ? '' : toDecimal(entry.ratio, 6),
            })),
          ['process', 'taken', 'kept', 'lost', 'ratio'],
        ),
      );
      const detail = lossesIn(document, closing, period.id);
      console.log('');
      console.log(`           ${detail.length} loss streams carried mass in this period`);
    }
    console.log('');
    console.log(`cost       ${book.terms} terms evaluated over ${book.eliminations} eliminations`);
  }
} catch (error) {
  fail(error);
}
