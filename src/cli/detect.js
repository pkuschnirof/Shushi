// Which reading is out of step, and whether any single one accounts for the gap at all.
//
//   node src/cli/detect.js --plant=moulding --wild=2

import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagNumber } from './load.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { localise, verdictOf, ranked } from '../system/detect.js';
import { breaches } from '../system/residual.js';
import { isRefusal } from '../errors.js';
import { toDecimal } from '../mass/rational.js';
import { asKilograms } from '../mass/quantity.js';
import { fromInt } from '../mass/rational.js';
import { ledger } from '../mass/matrix.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const run = runFor(document, given);
  const register = await readingsOf(document, run, given);
  const system = buildSystem(document, run);
  const book = ledger();
  const closing = closeRun(system, register, { book });

  console.log(`plant      ${heading(document, { readings: register.count() })}`);
  if (isRefusal(closing)) {
    console.log('');
    console.log(`refused    ${closing.reason}`);
    process.exitCode = 1;
  } else {
    const missed = breaches(system, register);
    console.log('');
    console.log(`statements ${missed.length} missed by more than the allowance the document declares`);
    if (missed.length > 0) {
      console.log('');
      console.log(
        table(
          missed.slice(0, flagNumber(given, 'rows', 8)).map((entry) => ({
            statement: entry.statement,
            kilograms: asKilograms(entry.residual),
            relative: entry.relative,
            allowed: asKilograms(entry.bound),
          })),
          ['statement', 'kilograms', 'relative', 'allowed'],
        ),
      );
    }

    const outcome = localise(system, register, closing, { depth: flagNumber(given, 'depth', 5), book });
    console.log('');
    console.log(
      table(
        ranked(system, closing)
          .slice(0, flagNumber(given, 'rows', 8))
          .map((entry) => ({
            reading: entry.variable,
            source: entry.observation.source,
            read: asKilograms(fromInt(entry.observation.grams)),
            moved: asKilograms(entry.adjustment),
            deviations: toDecimal(entry.standardised, 2),
            verdict:
              outcome.verdicts.find(
                (item) => item.variable === entry.variable && item.source === entry.observation.source,
              )?.verdict ?? 'untested',
          })),
        ['reading', 'source', 'read', 'moved', 'deviations', 'verdict'],
      ),
    );
    console.log('');
    console.log(`verdict    ${verdictOf(outcome)}`);
    console.log(`           ${outcome.tested} readings put to the test`);
    console.log('');
    console.log(`cost       ${book.terms} terms evaluated over ${book.eliminations} eliminations`);
  }
} catch (error) {
  fail(error);
}
