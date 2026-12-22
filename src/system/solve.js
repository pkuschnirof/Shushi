// The closing. Every statement of the system holds exactly, and among the answers that satisfy
// them the one returned is the one whose observations move least, each weighted by the reciprocal
// of the variance its source declares.
//
// The answer is a vector of exact rationals. Nothing is rounded here: a figure becomes a count of
// grams at the contract that emits it, and not before.

import { refuse } from '../errors.js';
import { ZERO, fromInt, add, sub, mul, isZero } from '../mass/rational.js';
import { matrix, zeros, reduce, solve as solveSquare, ledger } from '../mass/matrix.js';
import { weightFor } from '../measure/source.js';
import { variableOf } from '../measure/observation.js';
import { determinacy } from './observability.js';

/** The weight each unknown carries and the figure it is drawn toward, from the observations of it. */
export function weighting(system, register) {
  const document = system.document;
  const weights = new Map();
  const targets = new Map();
  for (const name of system.variables.names) {
    const observations = register.of(name);
    if (observations.length === 0) continue;
    let weight = ZERO;
    let pull = ZERO;
    for (const observation of observations) {
      const own = weightFor(document, observation.source, observation.grams);
      weight = add(weight, own);
      pull = add(pull, mul(own, fromInt(observation.grams)));
    }
    weights.set(system.variables.positionOf(name), weight);
    targets.set(system.variables.positionOf(name), pull);
  }
  return { weights, targets };
}

/**
 * Reduce the statements to an independent set. A statement that follows from the others is dropped;
 * one that contradicts them is a defect in the document, and is returned as such.
 */
export function independentStatements(system, book) {
  const width = system.constraints.width;
  const augmented = matrix(
    system.constraints.rows.map((row, index) => [...row, system.constants[index]]),
  );
  const { pivots } = reduce(augmented, book);
  const contradictions = [];
  for (let row = 0; row < augmented.height; row += 1) {
    const body = augmented.rows[row].slice(0, width);
    if (body.every(isZero) && !isZero(augmented.rows[row][width])) contradictions.push(row);
  }
  const kept = pivots.filter((column) => column < width).length;
  const rows = augmented.rows.slice(0, kept).map((row) => row.slice(0, width));
  const constants = augmented.rows.slice(0, kept).map((row) => row[width]);
  return {
    matrix: matrix(rows),
    constants,
    rank: kept,
    dropped: system.constraints.height - kept,
    contradictions,
  };
}

/**
 * Close the run. Returns the value of every unknown, the adjustment made to every observation, and
 * what the elimination cost; or a refusal naming the unknowns the statements do not reach.
 */
export function closeRun(system, register, { book = ledger() } = {}) {
  const independent = independentStatements(system, book);
  if (independent.contradictions.length > 0) {
    return refuse('the statements of the document cannot all hold', {
      statements: independent.contradictions.map((row) => system.equations[row].tag),
    });
  }
  const { weights, targets } = weighting(system, register);
  const read = new Set(weights.keys());
  const reach = determinacy(system, read, book);
  if (reach.undetermined.size > 0) {
    return refuse('the run leaves unknowns the statements do not reach', {
      loose: [...reach.undetermined]
        .sort((a, b) => a - b)
        .map((position) => system.variables.at(position)),
      read: read.size,
      unknowns: system.variables.count,
    });
  }

  const width = system.variables.count;
  const rank = independent.rank;
  const order = width + rank;
  const kkt = zeros(order, order);
  for (let index = 0; index < width; index += 1) {
    kkt.rows[index][index] = weights.get(index) ?? ZERO;
  }
  for (let row = 0; row < rank; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const value = independent.matrix.rows[row][column];
      if (isZero(value)) continue;
      kkt.rows[width + row][column] = value;
      kkt.rows[column][width + row] = value;
    }
  }
  const right = [];
  for (let index = 0; index < width; index += 1) right.push(targets.get(index) ?? ZERO);
  for (let row = 0; row < rank; row += 1) right.push(independent.constants[row]);

  const answer = solveSquare(kkt, right, book);
  if (answer === null) {
    return refuse('the closing has no single answer', {
      unknowns: width,
      statements: rank,
      read: read.size,
    });
  }

  const values = new Map();
  for (let index = 0; index < width; index += 1) {
    values.set(system.variables.at(index), answer[index]);
  }
  const multipliers = answer.slice(width);
  const adjustments = register.all().map((observation) => {
    const name = variableOf(observation);
    const reconciled = values.get(name) ?? ZERO;
    return Object.freeze({
      observation,
      variable: name,
      reconciled,
      adjustment: sub(reconciled, fromInt(observation.grams)),
    });
  });

  return Object.freeze({
    values,
    adjustments: Object.freeze(adjustments),
    multipliers: Object.freeze(multipliers),
    statements: rank,
    dropped: independent.dropped,
    unknowns: width,
    read: read.size,
    book,
  });
}

/** The value of one unknown in a closing, zero when the run does not carry it. */
export function valueOf(closing, name) {
  return closing.values.get(name) ?? ZERO;
}

/** Whether the statements hold on an answer, checked by applying them again from the document. */
export function statementsHold(system, closing) {
  for (let row = 0; row < system.constraints.height; row += 1) {
    let acc = ZERO;
    for (let column = 0; column < system.constraints.width; column += 1) {
      const coefficient = system.constraints.rows[row][column];
      if (isZero(coefficient)) continue;
      acc = add(acc, mul(coefficient, closing.values.get(system.variables.at(column)) ?? ZERO));
    }
    if (!isZero(sub(acc, system.constants[row]))) return false;
  }
  return true;
}
