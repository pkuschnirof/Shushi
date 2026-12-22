// The readings, as they arrive. One file, one plant, any number of periods: each entry names what
// was read, the source that read it, the period it belongs to and the mass in grams. Nothing in the
// file says what the reading ought to be, and nothing orders the entries.

import { readFile, writeFile } from 'node:fs/promises';
import { UsageError } from '../errors.js';
import { createRegister } from '../measure/register.js';
import { streamObservation, stockObservation } from '../measure/observation.js';

export const FORMAT = 'shushi.observations.1';

function entryOf(document, raw, where) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new UsageError(`${where} is not an object`);
  }
  const subject = raw.subject ?? (raw.stream !== undefined ? 'stream' : 'stock');
  if (subject === 'stream') {
    return streamObservation({
      stream: raw.stream,
      source: raw.source,
      period: raw.period,
      grams: raw.grams,
      at: raw.at ?? null,
    });
  }
  if (subject === 'stock') {
    return stockObservation({
      node: raw.node,
      material: raw.material,
      source: raw.source,
      period: raw.period,
      grams: raw.grams,
      at: raw.at ?? null,
    });
  }
  throw new UsageError(`${where} is of no subject the engine reads: ${subject}`);
}

/** Build a register from a parsed observations file. */
export function registerFrom(document, raw) {
  if (raw === null || typeof raw !== 'object') throw new UsageError('the readings are not an object');
  if (raw.format !== undefined && raw.format !== FORMAT) {
    throw new UsageError(`readings in a format the engine does not read: ${raw.format}`);
  }
  if (!Array.isArray(raw.observations)) throw new UsageError('the readings state no observations');
  const register = createRegister(document);
  raw.observations.forEach((entry, index) => {
    register.add(entryOf(document, entry, `observations[${index}]`), `observations[${index}]`);
  });
  return register;
}

export async function readObservations(document, path) {
  const text = await readFile(path, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new UsageError(`${path} is not parsable as readings: ${cause.message}`);
  }
  return registerFrom(document, parsed);
}

/** The file a register writes out, in the canonical order of the readings. */
export function encodeObservations(document, register) {
  return {
    format: FORMAT,
    plant: document.name,
    observations: register.all().map((observation) =>
      observation.subject === 'stream'
        ? {
            subject: 'stream',
            stream: observation.stream,
            source: observation.source,
            period: observation.period,
            grams: observation.grams,
          }
        : {
            subject: 'stock',
            node: observation.node,
            material: observation.material,
            source: observation.source,
            period: observation.period,
            grams: observation.grams,
          },
    ),
  };
}

export async function writeObservations(path, document, register) {
  await writeFile(path, `${JSON.stringify(encodeObservations(document, register), null, 2)}\n`, 'utf8');
  return register.count();
}
