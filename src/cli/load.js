// What every command shares: the flags, the document it is run against, the readings it is run over,
// and the table the figures are printed in.
//
//   --plant=moulding      a document from plants/
//   --file=<path>         a document from anywhere
//   --seed=N --lines=N    a generated document
//   --readings=<path>     readings from a file
//   --from=p1 --periods=N the run
//   --coverage=N --wild=N how generated readings are made

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { UsageError } from '../errors.js';
import { loadDocument } from '../plant/document.js';
import { generatePlant } from '../generator/plant.js';
import { generateObservations, scaleFor } from '../generator/observations.js';
import { readObservations } from '../contract/observations.js';
import { createRegister } from '../measure/register.js';
import { runOf } from '../period/sequence.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');

export function flags(argv = process.argv.slice(2)) {
  const given = new Map();
  for (const item of argv) {
    if (!item.startsWith('--')) continue;
    const split = item.indexOf('=');
    if (split < 0) given.set(item.slice(2), 'true');
    else given.set(item.slice(2, split), item.slice(split + 1));
  }
  return given;
}

export function flagText(given, name, fallback = null) {
  return given.has(name) ? given.get(name) : fallback;
}

export function flagNumber(given, name, fallback) {
  if (!given.has(name)) return fallback;
  const value = Number(given.get(name));
  if (!Number.isFinite(value)) throw new UsageError(`--${name} is not a number: ${given.get(name)}`);
  return value;
}

export function flagOn(given, name) {
  return given.has(name) && given.get(name) !== 'false';
}

/** The document a command runs against: named, given as a path, or generated from a seed. */
export async function documentOf(given) {
  const file = flagText(given, 'file');
  if (file !== null) return loadDocument(resolve(process.cwd(), file));
  const plant = flagText(given, 'plant');
  if (plant !== null) return loadDocument(join(ROOT, 'plants', `${plant}.json`));
  if (given.has('seed') || given.has('lines')) {
    return generatePlant({
      seed: flagNumber(given, 'seed', 1),
      lines: flagNumber(given, 'lines', 2),
      periods: flagNumber(given, 'periods', 2) + 1,
    });
  }
  return loadDocument(join(ROOT, 'plants', 'moulding.json'));
}

export function runFor(document, given) {
  return runOf(document, {
    from: flagText(given, 'from') ?? undefined,
    count: flagNumber(given, 'periods', 1),
  });
}

/** The readings a command runs over: a file, or a set built from a seed. */
export async function readingsOf(document, run, given) {
  const path = flagText(given, 'readings');
  if (path !== null) return readObservations(document, resolve(process.cwd(), path));
  if (flagOn(given, 'empty')) return createRegister(document);
  const seed = flagNumber(given, 'seed', 1);
  const register = generateObservations(document, run, {
    seed,
    scale: flagNumber(given, 'scale', scaleFor(seed)),
    coverage: flagNumber(given, 'coverage', 1000000),
    wild: flagNumber(given, 'wild', 0),
  });
  if (register.reason !== undefined) {
    throw new UsageError(`${register.reason}: ${JSON.stringify(register.facts)}`);
  }
  return register;
}

/** The labels a profile puts on the kinds and classes of a document. */
export async function profileOf(given) {
  const name = flagText(given, 'profile');
  if (name === null) return null;
  const text = await readFile(join(ROOT, 'profiles', `${name}.json`), 'utf8');
  return JSON.parse(text);
}

/** Columns sized to their widest cell, numbers to the right and names to the left. */
export function table(rows, columns = null) {
  if (rows.length === 0) return '';
  const names = columns ?? Object.keys(rows[0]);
  const width = new Map(
    names.map((name) => [
      name,
      Math.max(name.length, ...rows.map((row) => String(row[name] ?? '').length)),
    ]),
  );
  const line = (cells) =>
    names
      .map((name, position) => {
        const text = String(cells[name] ?? '');
        const numeric = /^-?[\d.,]+$/.test(text);
        return position === 0 || numeric
          ? text.padStart(width.get(name))
          : text.padEnd(width.get(name));
      })
      .join('  ');
  return [line(Object.fromEntries(names.map((name) => [name, name]))), ...rows.map(line)].join('\n');
}

export function heading(document, extra = {}) {
  const parts = [
    `${document.nodes.length} nodes`,
    `${document.streams.length} streams`,
    `${document.materials.length} materials`,
    `${document.holdings.length} holdings`,
  ];
  for (const [name, value] of Object.entries(extra)) parts.push(`${value} ${name}`);
  return `${document.name}\n           ${parts.join(' · ')}`;
}

export function fail(error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
