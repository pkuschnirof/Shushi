// What the readings reach. Each unknown of the run is labelled by what determines it, and the share
// of the readings the statements would reach without them is reported.
//
//   node src/cli/observe.js --plant=moulding --periods=1

import { flags, documentOf, readingsOf, runFor, table, heading, fail, flagNumber, flagOn } from './load.js';
import { buildSystem, describeSystem } from '../system/build.js';
import { classify, redundancyOf } from '../system/observability.js';
import { describeVariable } from '../system/variable.js';
import { cycles, recycleStreams } from '../plant/topology.js';
import { describeSources } from '../measure/source.js';

try {
  const given = flags();
  const document = await documentOf(given);
  const run = runFor(document, given);
  const register = await readingsOf(document, run, given);
  const system = buildSystem(document, run);
  const shape = describeSystem(system);

  console.log(`plant      ${heading(document, { periods: run.periods.length })}`);
  console.log('');
  const circuits = cycles(document);
  console.log(
    `circuits   ${circuits.length} groups of nodes feed each other, over ${recycleStreams(document).length} streams`,
  );
  for (const group of circuits) console.log(`           ${group.join(' · ')}`);
  console.log('');
  console.log(
    `statements ${shape.statements} over ${shape.unknowns} unknowns: ${Object.entries(shape)
      .filter(([name]) => ['store', 'junction', 'process', 'proportion'].includes(name))
      .map(([name, count]) => `${count} ${name}`)
      .join(', ')}`,
  );
  console.log('');
  console.log(table(describeSources(document), ['id', 'label', 'toleranceRelative', 'deviationAt']));

  const classification = classify(system, register, { redundancy: !flagOn(given, 'quick') });
  const share = redundancyOf(classification);
  console.log('');
  console.log(
    table(
      Object.entries(classification.counts)
        .filter(([, count]) => count > 0)
        .map(([label, count]) => ({ label, unknowns: count })),
      ['label', 'unknowns'],
    ),
  );
  console.log('');
  console.log(
    flagOn(given, 'quick')
      ? `redundancy not labelled: --quick skips the pass that takes one elimination per reading`
      : `redundancy ${share.redundant} of ${share.read} readings, share ${share.share}`,
  );
  if (classification.loose.length > 0) {
    console.log('');
    console.log('the statements do not reach');
    for (const name of classification.loose.slice(0, flagNumber(given, 'rows', 12))) {
      console.log(`           ${name}  ${describeVariable(document, name)}`);
    }
  }
  console.log('');
  console.log(
    `cost       ${classification.book.terms} terms evaluated over ${classification.book.eliminations} eliminations`,
  );
} catch (error) {
  fail(error);
}
