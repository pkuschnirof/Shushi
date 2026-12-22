// What the readings fail to satisfy before anything is reconciled. A statement every one of whose
// unknowns was read stands or falls on the readings alone, and the amount by which it fails is the
// first figure a plant looks at: it is the mass the floor cannot account for.

import { ZERO, fromInt, add, sub, mul, div, abs, cmp, isZero, toDecimal } from '../mass/rational.js';
import { weightFor } from '../measure/source.js';
import { PPM } from '../mass/quantity.js';

/** What the sources say an unknown is, taken together: the mean of the readings by their weights. */
export function readValue(document, register, name) {
  const observations = register.of(name);
  if (observations.length === 0) return null;
  let weight = ZERO;
  let pull = ZERO;
  for (const observation of observations) {
    const own = weightFor(document, observation.source, observation.grams);
    weight = add(weight, own);
    pull = add(pull, mul(own, fromInt(observation.grams)));
  }
  return div(pull, weight);
}

/**
 * Each statement of the system against the readings: the amount it misses by, the mass it moves,
 * and whether the miss is inside the allowance the document declares.
 */
export function imbalances(system, register) {
  const document = system.document;
  const allowance = div(fromInt(document.allowanceRelative), fromInt(PPM));
  const out = [];
  for (let row = 0; row < system.constraints.height; row += 1) {
    const statement = system.equations[row];
    let residual = sub(ZERO, system.constants[row]);
    let traffic = ZERO;
    let complete = true;
    for (let column = 0; column < system.constraints.width; column += 1) {
      const coefficient = system.constraints.rows[row][column];
      if (isZero(coefficient)) continue;
      const value = readValue(document, register, system.variables.at(column));
      if (value === null) {
        complete = false;
        break;
      }
      const term = mul(coefficient, value);
      residual = add(residual, term);
      traffic = add(traffic, abs(term));
    }
    if (!complete) {
      out.push(
        Object.freeze({ statement: statement.tag, kind: statement.kind, complete: false }),
      );
      continue;
    }
    const bound = mul(traffic, allowance);
    out.push(
      Object.freeze({
        statement: statement.tag,
        kind: statement.kind,
        node: statement.node,
        material: statement.material,
        period: statement.period,
        complete: true,
        residual,
        traffic,
        bound,
        within: cmp(abs(residual), bound) <= 0,
        relative: isZero(traffic) ? '0' : toDecimal(div(abs(residual), traffic), 6),
      }),
    );
  }
  return Object.freeze(out);
}

/** The statements the readings miss by more than the allowance, worst first. */
export function breaches(system, register) {
  return Object.freeze(
    imbalances(system, register)
      .filter((entry) => entry.complete && !entry.within)
      .sort((a, b) => cmp(abs(b.residual), abs(a.residual)) || a.statement.localeCompare(b.statement)),
  );
}

/** How much of the system the readings reach at all. */
export function reach(system, register) {
  const entries = imbalances(system, register);
  const complete = entries.filter((entry) => entry.complete);
  return Object.freeze({
    statements: entries.length,
    checkable: complete.length,
    within: complete.filter((entry) => entry.within).length,
    breached: complete.filter((entry) => !entry.within).length,
  });
}
