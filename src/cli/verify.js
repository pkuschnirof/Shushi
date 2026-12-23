// The gate over a closing, and over the document the closing emits. Nothing here reads how the
// answer was reached: the statements are taken from the document and applied again.
//
// A statement broken or a period unaccounted is a defect and fails the command. A mass below zero is
// a statement about the readings: they are jointly impossible, and it is reported as that.
//
//   node src/cli/verify.js --plant=moulding --periods=2

import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagNumber } from './load.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { gate, describeGate } from '../verify/conservation.js';
import { encodeMovements, emittedHolds, roundingOf } from '../contract/movements.js';
import { isRefusal } from '../errors.js';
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
    const outcome = gate(system, closing.values);
    console.log('');
    console.log(`gate       ${describeGate(outcome)}`);
    console.log('');
    console.log(
      table(
        outcome.periods.map((entry) => ({
          period: entry.period,
          entered: asKilograms(entry.entered),
          product: asKilograms(entry.shipped),
          loss: asKilograms(entry.lost),
          held: asKilograms(entry.held),
          accounts: entry.holds ? 'yes' : 'no',
        })),
        ['period', 'entered', 'product', 'loss', 'held', 'accounts'],
      ),
    );

    const rows = flagNumber(given, 'rows', 8);
    for (const entry of outcome.broken.slice(0, rows)) {
      console.log(`           broken ${entry.statement} by ${asKilograms(entry.residual)} kg`);
    }
    for (const entry of outcome.unaccounted.slice(0, rows)) {
      console.log(`           unaccounted ${entry.period} by ${asKilograms(entry.balance)} kg`);
    }
    for (const entry of outcome.negative.slice(0, rows)) {
      console.log(`           below zero ${entry.variable} at ${asKilograms(entry.value)} kg`);
    }
    if (outcome.broken.length > 0 || outcome.unaccounted.length > 0) {
      process.exitCode = 1;
    }

    const emitted = encodeMovements(document, system, closing);
    const breaches = emittedHolds(document, emitted);
    const rounding = roundingOf(system, closing);
    console.log('');
    console.log(
      `emitted    ${emitted.periods.length} periods of whole grams, ${rounding.length} statements carrying rounding, ${breaches.length} that do not hold`,
    );
    if (breaches.length > 0) {
      for (const entry of breaches.slice(0, 8)) {
        console.log(`           ${entry.at} in ${entry.period} is out by ${entry.residual} grams`);
      }
      process.exitCode = 1;
    }
    console.log('');
    console.log(`cost       ${book.terms} terms evaluated over ${book.eliminations} eliminations`);
  }
} catch (error) {
  fail(error);
}
