import test from 'node:test';
import assert from 'node:assert/strict';
import { runCase, runCorpus, describeCorpus } from '../src/verify/conformance.js';
import { generateObservations, thin, scaleFor } from '../src/generator/observations.js';
import { generatePlant, generatePlantRaw } from '../src/generator/plant.js';
import { sequence } from '../src/generator/random.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { determinacy } from '../src/system/observability.js';
import { ledger } from '../src/mass/matrix.js';
import { isRefusal } from '../src/errors.js';
import { closeRun } from '../src/system/solve.js';
import { line, loop, loopRaw } from './_fixture.js';
import { join } from 'node:path';
import { loadDocument } from '../src/plant/document.js';
import { ROOT } from '../src/cli/load.js';
import { buildDocument } from '../src/plant/document.js';
import { UsageError } from '../src/errors.js';

test('a seed names the same plant every time', () => {
  assert.deepEqual(generatePlantRaw({ seed: 5, lines: 2 }), generatePlantRaw({ seed: 5, lines: 2 }));
  assert.notDeepEqual(generatePlantRaw({ seed: 5, lines: 2 }), generatePlantRaw({ seed: 6, lines: 2 }));
});

test('a generated plant grows by the lines it is asked for', () => {
  const two = generatePlant({ seed: 1, lines: 2 });
  const four = generatePlant({ seed: 1, lines: 4 });
  assert.equal(four.streams.length - two.streams.length, 10);
  assert.equal(four.recipes.length - two.recipes.length, 2);
});

test('a seed names the same readings every time', () => {
  const document = loop();
  const run = runOf(document, { count: 1 });
  const first = generateObservations(document, run, { seed: 3, scale: 1000000 });
  const again = generateObservations(document, run, { seed: 3, scale: 1000000 });
  assert.equal(first.encode(), again.encode());
});

test('generated readings cover the whole run before they are thinned', () => {
  const document = loop();
  const run = runOf(document, { count: 2 });
  const register = generateObservations(document, run, { seed: 2, scale: 1000000 });
  assert.equal(register.count(), (document.streams.length + document.holdings.length) * 2);
});

test('thinning stops where the statements would stop reaching every unknown', () => {
  const document = loop();
  const run = runOf(document, { count: 1 });
  const full = generateObservations(document, run, { seed: 6, scale: 1000000 });
  const thinned = thin(document, run, full, { coverage: 100000, seed: 6 });
  assert.ok(thinned.count() < full.count());
  const system = buildSystem(document, run);
  const read = new Set();
  for (const name of system.variables.names) {
    if (thinned.of(name).length > 0) read.add(system.variables.positionOf(name));
  }
  assert.equal(determinacy(system, read, ledger()).undetermined.size, 0);
});

test('a case reports what each route said about it', () => {
  const outcome = runCase(line(), { seed: 1, periods: 1 });
  assert.ok(outcome.taken, outcome.reason);
  assert.ok(outcome.gate.passes);
  assert.ok(outcome.determinants.taken);
  assert.equal(outcome.determinants.disagreements.length, 0);
  assert.ok(outcome.projection.taken);
  assert.equal(outcome.projection.disagreements.length, 0);
  assert.equal(outcome.disagreements, 0);
  assert.ok(outcome.terms > 0);
});

test('a case past the order of the long route still takes the other one', () => {
  const outcome = runCase(loop(), { seed: 2, periods: 1, limit: 8 });
  assert.ok(outcome.taken, outcome.reason);
  assert.ok(!outcome.determinants.taken);
  assert.ok(outcome.projection.taken);
  assert.equal(outcome.projection.disagreements.length, 0);
});

test('a corpus over the shipped shapes finds no disagreement', () => {
  for (const document of [line(), loop(), generatePlant({ seed: 7, lines: 2 })]) {
    const summary = runCorpus(document, { cases: 4, periods: 1, limit: 9 });
    assert.equal(summary.disagreements.length, 0, describeCorpus(summary));
    assert.equal(summary.failedGate.length, 0, describeCorpus(summary));
    assert.equal(summary.taken, 4);
    assert.ok(summary.byProjection > 0);
  }
});

test('a corpus of partly read plants still closes and still passes the gate', () => {
  const summary = runCorpus(loop(), { cases: 4, periods: 1, coverage: 800000, limit: 9 });
  assert.equal(summary.taken, 4);
  assert.equal(summary.failedGate.length, 0, describeCorpus(summary));
  assert.equal(summary.byProjection, 0, 'a partly read plant is outside the regime of that route');
});

test('a reading moved far outside its tolerance does not break the statements', () => {
  const summary = runCorpus(line(), { cases: 4, periods: 1, wild: 1, limit: 9 });
  for (const entry of summary.results) {
    assert.ok(entry.taken, entry.reason);
    assert.equal(entry.gate.broken.length, 0);
  }
  assert.equal(summary.defective.length, 0);
});

test('readings nothing moved can still be jointly impossible', async () => {
  const document = await loadDocument(join(ROOT, 'plants', 'moulding.json'));
  const summary = runCorpus(document, { cases: 4, periods: 1, coverage: 800000, limit: 9 });
  assert.equal(summary.taken, 4);
  assert.equal(summary.defective.length, 0, describeCorpus(summary));
  assert.ok(summary.infeasible.length > 0, 'a stream that is a small difference goes below zero');
  for (const entry of summary.infeasible) {
    for (const reading of entry.gate.negative) {
      assert.ok(reading.variable.startsWith('stream:') || reading.variable.startsWith('stock:'));
    }
  }
});

test('readings that are jointly impossible are told apart from a defective answer', async () => {
  const document = await loadDocument(join(ROOT, 'plants', 'moulding.json'));
  const summary = runCorpus(document, { cases: 4, periods: 1, coverage: 800000, wild: 1, limit: 9 });
  assert.equal(summary.taken, 4);
  assert.equal(summary.defective.length, 0, 'no answer breaks a statement');
  assert.ok(summary.infeasible.length > 0, 'and at least one set of readings cannot hold');
  for (const entry of summary.infeasible) {
    assert.equal(entry.gate.broken.length, 0);
    assert.equal(entry.gate.unaccounted.length, 0);
    assert.ok(entry.gate.negative.length > 0);
  }
  assert.match(describeCorpus(summary), /jointly impossible/);
});

test('every case the gate turns away is one of the two kinds and not both', () => {
  const summary = runCorpus(loop(), { cases: 6, periods: 1, coverage: 800000, wild: 1, limit: 9 });
  assert.equal(
    summary.failedGate.length,
    summary.defective.length + summary.infeasible.length,
  );
});

test('the draw a seed makes is the same draw every time', () => {
  const first = sequence(11);
  const again = sequence(11);
  for (let step = 0; step < 20; step += 1) assert.equal(first.next(), again.next());
  assert.deepEqual(sequence(3).shuffled([1, 2, 3, 4, 5]), sequence(3).shuffled([1, 2, 3, 4, 5]));
});

test('a plant nothing leaves as product cannot have readings generated for it', () => {
  const raw = loopRaw();
  raw.streams = raw.streams.filter((stream) => stream.id !== 's4');
  raw.recipes[0].outputs = raw.recipes[0].outputs.filter((member) => member.material !== 'part');
  raw.recipes[0].outputs[0].parts = 980;
  raw.nodes = raw.nodes.filter((node) => node.id !== 'goods');
  const document = buildDocument(raw);
  const run = runOf(document, { count: 1 });
  assert.throws(() => generateObservations(document, run, { seed: 1, scale: 1000 }), UsageError);
});

test('taking readings away until the statements stop reaching is refused, not guessed', () => {
  const document = loop();
  const run = runOf(document, { count: 1 });
  const system = buildSystem(document, run);
  let register = thin(document, run, generateObservations(document, run, { seed: 5, scale: 1000000 }), {
    coverage: 1,
    seed: 5,
  });
  assert.ok(!isRefusal(closeRun(system, register)));
  while (register.count() > 0) {
    register = register.without(register.all()[0]);
    const closing = closeRun(system, register);
    if (isRefusal(closing)) {
      assert.equal(closing.reason, 'the run leaves unknowns the statements do not reach');
      assert.ok(closing.facts.loose.length > 0);
      return;
    }
  }
  assert.fail('a plant read by nothing still closed');
});

test('a generated plant of three lines closes', () => {
  const outcome = runCase(generatePlant({ seed: 12, lines: 3 }), { seed: 12, periods: 1, limit: 9 });
  assert.ok(outcome.taken, outcome.reason);
  assert.ok(outcome.gate.passes);
  assert.ok(!isRefusal(outcome));
});
