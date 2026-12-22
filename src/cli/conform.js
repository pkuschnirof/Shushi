// The routes against each other over a corpus of cases. A disagreement prints the seed that made it.
//
//   node src/cli/conform.js --plant=moulding --cases=20 --coverage=1000000

import { flags, documentOf, table, heading, fail, flagNumber } from './load.js';
import { runCorpus, describeCorpus } from '../verify/conformance.js';
import { ORDER_LIMIT } from '../verify/cramer.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const summary = runCorpus(document, {
    cases: flagNumber(given, 'cases', 20),
    from: flagNumber(given, 'from-seed', 1),
    periods: flagNumber(given, 'periods', 1),
    coverage: flagNumber(given, 'coverage', 1000000),
    wild: flagNumber(given, 'wild', 0),
    limit: flagNumber(given, 'limit', ORDER_LIMIT),
  });

  console.log(`plant      ${heading(document)}`);
  console.log('');
  console.log(`corpus     ${describeCorpus(summary)}`);
  console.log('');
  console.log(
    table(
      summary.results.slice(0, flagNumber(given, 'rows', 10)).map((entry) =>
        entry.taken
          ? {
              seed: entry.seed,
              unknowns: entry.unknowns,
              statements: entry.statements,
              readings: entry.readings,
              terms: entry.terms,
              determinants: entry.determinants.taken ? 'compared' : 'past the order',
              projection: entry.projection.taken ? 'compared' : 'not fully read',
              gate: entry.gate.passes ? 'passed' : 'failed',
            }
          : {
              seed: entry.seed,
              unknowns: '',
              statements: '',
              readings: '',
              terms: '',
              determinants: '',
              projection: '',
              gate: entry.reason,
            },
      ),
      ['seed', 'unknowns', 'statements', 'readings', 'terms', 'determinants', 'projection', 'gate'],
    ),
  );

  if (summary.disagreements.length > 0) {
    console.log('');
    for (const entry of summary.disagreements) {
      console.log(`seed ${entry.seed} disagrees`);
      const shown = [
        ...(entry.determinants.taken ? entry.determinants.disagreements : []),
        ...(entry.projection.taken ? entry.projection.disagreements : []),
      ];
      for (const item of shown.slice(0, 6)) console.log(`           ${item.variable}`);
    }
    process.exitCode = 1;
  }
  if (summary.failedGate.length > 0) {
    console.log('');
    for (const entry of summary.failedGate) {
      console.log(
        `seed ${entry.seed} failed the gate: ${entry.gate.broken.length} statements broken, ${entry.gate.negative.length} masses below zero, ${entry.gate.unaccounted.length} periods unaccounted`,
      );
    }
    process.exitCode = 1;
  }
} catch (error) {
  fail(error);
}
