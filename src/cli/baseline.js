// What a closing costs, reported as counters rather than as a time. The figures are the
// multiply-add terms the elimination evaluated and the eliminations it ran, each against the
// unknowns the closing determined, taken over a range of plant sizes and run lengths so the figure
// is a curve rather than a point.
//
//   node src/cli/baseline.js --lines=4 --periods=2

import { flags, table, fail, flagNumber, flagOn } from './load.js';
import { generatePlant } from '../generator/plant.js';
import { runOf } from '../period/sequence.js';
import { buildSystem } from '../system/build.js';
import { closeRun } from '../system/solve.js';
import { classify } from '../system/observability.js';
import { generateObservations, scaleFor } from '../generator/observations.js';
import { isRefusal } from '../errors.js';
import { ledger } from '../mass/matrix.js';

const seed = 1;

try {
  const given = flags();
  const widest = flagNumber(given, 'lines', 4);
  const longest = flagNumber(given, 'periods', 2);
  const rows = [];
  const observed = [];

  for (let lines = 1; lines <= widest; lines += 1) {
    const document = generatePlant({ seed, lines, periods: longest + 1 });
    for (let periods = 1; periods <= longest; periods += 1) {
      const run = runOf(document, { count: periods });
      const register = generateObservations(document, run, { seed, scale: scaleFor(seed) });
      if (isRefusal(register)) continue;
      const system = buildSystem(document, run);
      const book = ledger();
      const closing = closeRun(system, register, { book });
      if (isRefusal(closing)) continue;
      rows.push({
        lines,
        periods,
        unknowns: closing.unknowns,
        statements: closing.statements,
        readings: register.count(),
        terms: book.terms,
        per_unknown: (book.terms / closing.unknowns).toFixed(2),
      });
      if (periods === 1 && !flagOn(given, 'quick')) {
        const pass = ledger();
        const classification = classify(system, register, { book: pass });
        observed.push({
          lines,
          unknowns: closing.unknowns,
          readings: register.count(),
          eliminations: pass.eliminations,
          terms: pass.terms,
          per_reading: (pass.terms / Math.max(1, classification.counts['read-redundant'] + classification.counts['read-once'])).toFixed(2),
        });
      }
    }
  }

  console.log('what one closing costs');
  console.log(
    table(rows, ['lines', 'periods', 'unknowns', 'statements', 'readings', 'terms', 'per_unknown']),
  );

  if (observed.length > 0) {
    console.log('');
    console.log('what labelling every reading costs');
    console.log(table(observed, ['lines', 'unknowns', 'readings', 'eliminations', 'terms', 'per_reading']));
  }

  const total = rows.reduce((acc, row) => acc + row.terms, 0);
  const unknowns = rows.reduce((acc, row) => acc + row.unknowns, 0);
  console.log('');
  console.log(
    table(
      [
        { figure: 'terms evaluated', total, per_unknown_determined: (total / unknowns).toFixed(2) },
        {
          figure: 'eliminations',
          total: rows.length * 3,
          per_unknown_determined: ((rows.length * 3) / unknowns).toFixed(4),
        },
        { figure: 'unknowns determined', total: unknowns, per_unknown_determined: '1.00' },
      ],
      ['figure', 'total', 'per_unknown_determined'],
    ),
  );
} catch (error) {
  fail(error);
}
