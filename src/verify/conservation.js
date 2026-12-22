// The gate. Every figure the engine publishes passes it, whatever produced the figure: a closing,
// an import of a closing taken elsewhere, or a correction entered by hand.
//
// It is written against the statements of the document and knows nothing about how the answer was
// reached. Three things are checked, and they are not the same thing: that every statement of the
// document holds exactly on the answer; that the boundary identity holds for every period; and that
// no mass is negative, which the arithmetic permits and a plant does not.

import { ZERO, add, mul, sub, cmp, isZero } from '../mass/rational.js';
import { accounts } from '../attribute/account.js';
import { parseVariable } from '../system/variable.js';

/** Each statement of the document applied to the answer, and what it leaves over. */
export function statementResiduals(system, values) {
  const out = [];
  for (let row = 0; row < system.constraints.height; row += 1) {
    let acc = ZERO;
    for (let column = 0; column < system.constraints.width; column += 1) {
      const coefficient = system.constraints.rows[row][column];
      if (isZero(coefficient)) continue;
      acc = add(acc, mul(coefficient, values.get(system.variables.at(column)) ?? ZERO));
    }
    const residual = sub(acc, system.constants[row]);
    out.push(
      Object.freeze({ statement: system.equations[row].tag, kind: system.equations[row].kind, residual }),
    );
  }
  return Object.freeze(out);
}

/** The unknowns an answer holds below zero. */
export function negatives(system, values) {
  const out = [];
  for (const name of system.variables.names) {
    const value = values.get(name) ?? ZERO;
    if (cmp(value, ZERO) < 0) {
      out.push(Object.freeze({ variable: name, value, ...parseVariable(name) }));
    }
  }
  return Object.freeze(out);
}

/**
 * Put an answer through the gate. Returns what failed; an answer that passes returns three empty
 * lists, which is the only shape a published closing may have.
 */
export function gate(system, values) {
  const residuals = statementResiduals(system, values);
  const broken = residuals.filter((entry) => !isZero(entry.residual));
  const below = negatives(system, values);
  const ledgerOf = accounts(system.document, system, { values });
  const unaccounted = ledgerOf.filter((entry) => !entry.holds);
  return Object.freeze({
    statements: residuals.length,
    broken: Object.freeze(broken),
    negative: Object.freeze(below),
    unaccounted: Object.freeze(unaccounted),
    periods: Object.freeze(ledgerOf),
    passes: broken.length === 0 && below.length === 0 && unaccounted.length === 0,
  });
}

/** The one line a report prints about a gate outcome. */
export function describeGate(outcome) {
  if (outcome.passes) {
    return `${outcome.statements} statements hold, every period accounts, no mass below zero`;
  }
  const parts = [];
  if (outcome.broken.length > 0) parts.push(`${outcome.broken.length} statements broken`);
  if (outcome.unaccounted.length > 0) parts.push(`${outcome.unaccounted.length} periods unaccounted`);
  if (outcome.negative.length > 0) parts.push(`${outcome.negative.length} masses below zero`);
  return parts.join(', ');
}
