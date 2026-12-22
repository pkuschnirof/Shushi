// Close a run and print what the plant moved.
//
//   node src/cli/close.js --plant=moulding --periods=1

import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagNumber } from './load.js';
import { buildSystem, describeSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { coverageOf } from '../measure/register.js';
import { reach } from '../system/residual.js';
import { gate, describeGate } from '../verify/conservation.js';
import { accounts } from '../attribute/account.js';
import { isRefusal } from '../errors.js';
import { asKilograms } from '../mass/quantity.js';
import { ledger } from '../mass/matrix.js';
import { streamVariable } from '../system/variable.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const run = runFor(document, given);
  const register = await readingsOf(document, run, given);
  const system = buildSystem(document, run);
  const book = ledger();

  console.log(`plant      ${heading(document, { periods: run.periods.length })}`);
  const spread = coverageOf(document, register, run);
  console.log('');
  console.log(
    `readings   ${spread.observations} over ${spread.streamsRead} of ${spread.streamSlots} stream periods and ${spread.stockRead} of ${spread.stockSlots} holdings, ${spread.doubleRead} read twice`,
  );
  const before = reach(system, register);
  console.log(
    `readings   ${before.checkable} of ${before.statements} statements stand on the readings alone, ${before.breached} of those are missed`,
  );

  const closing = closeRun(system, register, { book });
  if (isRefusal(closing)) {
    console.log('');
    console.log(`refused    ${closing.reason}`);
    for (const [name, value] of Object.entries(closing.facts)) {
      console.log(`           ${name}: ${Array.isArray(value) ? value.slice(0, 8).join(', ') : value}`);
    }
    process.exitCode = 1;
  } else {
    const shape = describeSystem(system);
    console.log('');
    console.log(
      `system     ${shape.unknowns} unknowns, ${closing.statements} independent statements of ${shape.statements}, ${closing.read} read`,
    );
    console.log(`gate       ${describeGate(gate(system, closing.values))}`);
    console.log('');
    for (const account of accounts(document, system, closing)) {
      console.log(`period ${account.period}`);
      console.log(
        table(
          [
            { figure: 'entered', kilograms: asKilograms(account.entered) },
            { figure: 'left as product', kilograms: asKilograms(account.shipped) },
            { figure: 'left as loss', kilograms: asKilograms(account.lost) },
            { figure: 'held in store', kilograms: asKilograms(account.held) },
          ],
          ['figure', 'kilograms'],
        ),
      );
      console.log('');
      const rows = document.streams.slice(0, flagNumber(given, 'rows', 14)).map((stream) => ({
        stream: stream.id,
        from: stream.from,
        to: stream.to,
        material: stream.material,
        kilograms: asKilograms(closing.values.get(streamVariable(stream.id, account.period))),
      }));
      console.log(table(rows, ['stream', 'from', 'to', 'material', 'kilograms']));
      console.log('');
    }
    console.log(`cost       ${book.terms} terms evaluated over ${book.eliminations} eliminations`);
  }
} catch (error) {
  fail(error);
}
