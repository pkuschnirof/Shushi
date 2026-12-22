import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  registerFrom,
  encodeObservations,
  readObservations,
  writeObservations,
  FORMAT as READINGS_FORMAT,
} from '../src/contract/observations.js';
import {
  encodeMovements,
  movementsIn,
  roundingOf,
  emittedHolds,
  writeMovements,
  FORMAT as MOVEMENTS_FORMAT,
} from '../src/contract/movements.js';
import { closeRun } from '../src/system/solve.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { isRefusal, UsageError } from '../src/errors.js';
import { line, loop, registerOf } from './_fixture.js';
import { generatePlant } from '../src/generator/plant.js';
import { generateObservations, scaleFor } from '../src/generator/observations.js';

const readings = [
  ['s1', 'weighbridge', 'p1', 1000000],
  ['s2', 'weighbridge', 'p1', 1000000],
  ['s3', 'weighbridge', 'p1', 980000],
  ['s4', 'weighbridge', 'p1', 20000],
];

function closedLine(document = line()) {
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, readings, [['silo', 'resin', 'hopper-cell', 'p1', 40000000]]);
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  return { document, system, register, closing };
}

test('readings round-trip through the contract that carries them', () => {
  const { document, register } = closedLine();
  const encoded = encodeObservations(document, register);
  assert.equal(encoded.format, READINGS_FORMAT);
  assert.equal(encoded.observations.length, register.count());
  const back = registerFrom(document, encoded);
  assert.equal(back.encode(), register.encode());
});

test('readings in a format the engine does not read are refused', () => {
  const { document, register } = closedLine();
  const encoded = encodeObservations(document, register);
  assert.throws(() => registerFrom(document, { ...encoded, format: 'something.else' }), UsageError);
  assert.throws(() => registerFrom(document, { format: READINGS_FORMAT }), UsageError);
});

test('a reading of something the document does not state is refused at the contract', () => {
  const { document, register } = closedLine();
  const encoded = encodeObservations(document, register);
  const first = encoded.observations.findIndex((entry) => entry.subject === 'stream');
  encoded.observations[first].stream = 'nowhere';
  assert.throws(() => registerFrom(document, encoded), UsageError);
});

test('readings written to a file are read back the same', async () => {
  const { document, register } = closedLine();
  const folder = await mkdtemp(join(tmpdir(), 'shushi-'));
  try {
    const path = join(folder, 'readings.json');
    await writeObservations(path, document, register);
    const back = await readObservations(document, path);
    assert.equal(back.encode(), register.encode());
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('a file that is not parsable as readings is refused by name', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'shushi-'));
  try {
    const path = join(folder, 'broken.json');
    await writeFile(path, '{ this is not json', 'utf8');
    await assert.rejects(() => readObservations(line(), path), (error) => {
      assert.equal(error.name, 'UsageError');
      assert.ok(error.message.includes('broken.json'));
      return true;
    });
    await assert.rejects(() => readObservations(line(), join(folder, 'missing.json')));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('the movements of a closing are whole grams', () => {
  const { document, system, closing } = closedLine();
  const movements = movementsIn(document, system, closing, 'p1');
  for (const stream of movements.streams) assert.ok(Number.isSafeInteger(stream.grams));
  for (const stock of movements.stocks) {
    assert.ok(Number.isSafeInteger(stock.opening));
    assert.ok(Number.isSafeInteger(stock.closing));
    assert.equal(stock.movement, stock.closing - stock.opening);
  }
});

test('an emitted document states the rounding each statement carries', () => {
  const document = generatePlant({ seed: 9, lines: 2 });
  const run = runOf(document, { count: 1 });
  const register = generateObservations(document, run, { seed: 9, scale: scaleFor(9) });
  const system = buildSystem(document, run);
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  const encoded = encodeMovements(document, system, closing);
  assert.equal(encoded.format, MOVEMENTS_FORMAT);
  assert.equal(encoded.unit, 'gram');
  assert.equal(encoded.periods.length, 1);
  const rounding = roundingOf(system, closing);
  for (const item of rounding) assert.ok(Number.isSafeInteger(item.grams));
  assert.deepEqual(emittedHolds(document, encoded), []);
});

test('an emitted document holds on its own figures alone, material fed back and all', () => {
  const document = loop();
  const run = runOf(document, { count: 2 });
  const register = generateObservations(document, run, { seed: 4, scale: scaleFor(4) });
  const system = buildSystem(document, run);
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  const encoded = encodeMovements(document, system, closing);
  assert.equal(encoded.periods.length, 2);
  assert.deepEqual(emittedHolds(document, encoded), []);
});

test('an emitted document whose figures are moved no longer holds', () => {
  const { document, system, closing } = closedLine();
  const encoded = JSON.parse(JSON.stringify(encodeMovements(document, system, closing)));
  encoded.periods[0].streams[1].grams += 500;
  const breaches = emittedHolds(document, encoded);
  assert.ok(breaches.length > 0);
  assert.ok(breaches.some((entry) => entry.residual !== 0));
});

test('movements written to a file carry the same figures', async () => {
  const { document, system, closing } = closedLine();
  const folder = await mkdtemp(join(tmpdir(), 'shushi-'));
  try {
    const path = join(folder, 'movements.json');
    const written = await writeMovements(path, document, system, closing);
    const back = JSON.parse(await readFile(path, 'utf8'));
    assert.deepEqual(back, JSON.parse(JSON.stringify(written)));
    assert.deepEqual(emittedHolds(document, back), []);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
