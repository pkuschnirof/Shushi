// The routes against each other over a corpus of cases. A disagreement prints the seed that made it.
//
// Readings can be jointly impossible: each one sits inside the tolerance of its source and the answer
// that satisfies conservation still puts a mass below zero. A stream that is the small difference of
// two large quantities is where that shows first, and ordinary measurement noise is enough. That is a
// statement about the readings and is printed as one. An answer that breaks a statement or leaves a
// period unaccounted is a defect in the engine, and fails the command.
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
  if (summary.defective.length > 0) {
    console.log('');
    for (const entry of summary.defective) {
      console.log(
        `seed ${entry.seed} produced a defective answer: ${entry.gate.broken.length} statements broken, ${entry.gate.unaccounted.length} periods unaccounted`,
      );
    }
    process.exitCode = 1;
  }
  if (summary.infeasible.length > 0) {
    console.log('');
    for (const entry of summary.infeasible) {
      const below = entry.gate.negative
        .slice(0, 4)
        .map((item) => item.variable)
        .join(', ');
      console.log(`seed ${entry.seed} carries readings that are jointly impossible: ${below} below zero`);
    }
  }
} catch (error) {
  fail(error);
}
