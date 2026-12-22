// A document and a run of periods, turned into the statements that must hold: the balance of every
// store holding and every junction material, the balance of mass at every process, and the
// proportion every locked recipe member keeps against its side.
//
// Boundary nodes state nothing. A source is where material enters the plant and a sink is where it
// leaves, so neither constrains what crosses it; what constrains them is the node on the other end
// of every stream they touch.

import { fromInt, ZERO, ONE, add, neg } from '../mass/rational.js';
import { matrix } from '../mass/matrix.js';
import { variablesOf, streamVariable, stockVariable } from './variable.js';
import { lockedProportions } from '../plant/recipe.js';
import { openingStock } from '../period/sequence.js';
import { periodBefore } from '../period/window.js';

function emptyRow(width) {
  return Array.from({ length: width }, () => ZERO);
}

function addTerm(row, position, value) {
  row[position] = add(row[position], value);
}

function storeEquations(document, run, variables, opening, width) {
  const rows = [];
  for (const period of run.periods) {
    const earlier = periodBefore(document, period.id);
    const carried = earlier !== null && run.periods.some((other) => other.id === earlier.id);
    for (const holding of document.holdings) {
      const row = emptyRow(width);
      let constant = ZERO;
      for (const stream of document.inflowsOf(holding.node)) {
        if (stream.material !== holding.material) continue;
        addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), ONE);
      }
      for (const stream of document.outflowsOf(holding.node)) {
        if (stream.material !== holding.material) continue;
        addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), neg(ONE));
      }
      addTerm(
        row,
        variables.positionOf(stockVariable(holding.node, holding.material, period.id)),
        neg(ONE),
      );
      if (carried) {
        addTerm(
          row,
          variables.positionOf(stockVariable(holding.node, holding.material, earlier.id)),
          ONE,
        );
      } else {
        constant = neg(fromInt(opening.get(`${holding.node}/${holding.material}`)));
      }
      rows.push({
        tag: `store:${holding.node}/${holding.material}@${period.id}`,
        kind: 'store',
        node: holding.node,
        material: holding.material,
        period: period.id,
        row,
        constant,
      });
    }
  }
  return rows;
}

function junctionEquations(document, run, variables, width) {
  const rows = [];
  const junctions = document.nodes.filter((node) => node.kind === 'junction');
  for (const period of run.periods) {
    for (const node of junctions) {
      const materials = new Set(
        [...document.inflowsOf(node.id), ...document.outflowsOf(node.id)].map(
          (stream) => stream.material,
        ),
      );
      for (const material of [...materials].sort()) {
        const row = emptyRow(width);
        for (const stream of document.inflowsOf(node.id)) {
          if (stream.material !== material) continue;
          addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), ONE);
        }
        for (const stream of document.outflowsOf(node.id)) {
          if (stream.material !== material) continue;
          addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), neg(ONE));
        }
        rows.push({
          tag: `junction:${node.id}/${material}@${period.id}`,
          kind: 'junction',
          node: node.id,
          material,
          period: period.id,
          row,
          constant: ZERO,
        });
      }
    }
  }
  return rows;
}

function processEquations(document, run, variables, width) {
  const rows = [];
  const machines = document.nodes.filter((node) => node.kind === 'process');
  for (const period of run.periods) {
    for (const node of machines) {
      const row = emptyRow(width);
      for (const stream of document.inflowsOf(node.id)) {
        addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), ONE);
      }
      for (const stream of document.outflowsOf(node.id)) {
        addTerm(row, variables.positionOf(streamVariable(stream.id, period.id)), neg(ONE));
      }
      rows.push({
        tag: `process:${node.id}@${period.id}`,
        kind: 'process',
        node: node.id,
        material: null,
        period: period.id,
        row,
        constant: ZERO,
      });
    }
  }
  return rows;
}

function proportionEquations(document, run, variables, width) {
  const rows = [];
  const machines = document.nodes.filter((node) => node.kind === 'process');
  for (const period of run.periods) {
    for (const node of machines) {
      for (const statement of lockedProportions(document, node.id)) {
        const row = emptyRow(width);
        for (const streamId of statement.streams) {
          addTerm(
            row,
            variables.positionOf(streamVariable(streamId, period.id)),
            fromInt(statement.sideParts),
          );
        }
        for (const streamId of statement.sideStreams) {
          addTerm(
            row,
            variables.positionOf(streamVariable(streamId, period.id)),
            neg(fromInt(statement.parts)),
          );
        }
        rows.push({
          tag: `proportion:${node.id}/${statement.side}/${statement.material}@${period.id}`,
          kind: 'proportion',
          node: node.id,
          material: statement.material,
          period: period.id,
          row,
          constant: ZERO,
        });
      }
    }
  }
  return rows;
}

/**
 * The system a closing is solved against: the unknowns, the statements over them as a matrix, and
 * the constant each statement stands against.
 */
export function buildSystem(document, run, { opening = {} } = {}) {
  const variables = variablesOf(document, run);
  const width = variables.count;
  const stated = openingStock(document, run, opening);
  const equations = [
    ...storeEquations(document, run, variables, stated, width),
    ...junctionEquations(document, run, variables, width),
    ...processEquations(document, run, variables, width),
    ...proportionEquations(document, run, variables, width),
  ];
  return Object.freeze({
    document,
    run,
    variables,
    equations: Object.freeze(
      equations.map((equation) =>
        Object.freeze({
          tag: equation.tag,
          kind: equation.kind,
          node: equation.node,
          material: equation.material,
          period: equation.period,
        }),
      ),
    ),
    constraints: matrix(equations.map((equation) => equation.row)),
    constants: Object.freeze(equations.map((equation) => equation.constant)),
    opening: stated,
  });
}

/** The figures a report puts at the head of a closing. */
export function describeSystem(system) {
  const byKind = {};
  for (const equation of system.equations) {
    byKind[equation.kind] = (byKind[equation.kind] ?? 0) + 1;
  }
  return Object.freeze({
    unknowns: system.variables.count,
    statements: system.equations.length,
    periods: system.run.periods.length,
    ...byKind,
  });
}
