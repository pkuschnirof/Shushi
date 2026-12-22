// What a closing hands on: the movements of a period as whole grams, and the rounding each node
// carries.
//
// A closing is exact in rationals and a store is posted in grams, so the two cannot both be true of
// the same figures. The movements are therefore stated as the nearest gram to the closing, and each
// node states the amount by which its own movements then fail to balance. That figure is small, it
// is signed, and it is the only place rounding is allowed to go: a consumer that posts the movements
// and the rounding together holds the same mass the closing did.

import { writeFile } from 'node:fs/promises';
import { ZERO, add, sub, mul, roundToInt, isZero, fromInt } from '../mass/rational.js';
import { streamVariable, stockVariable } from '../system/variable.js';
import { periodBefore } from '../period/window.js';

export const FORMAT = 'shushi.movements.1';

function gramsOf(closing, name) {
  return Number(roundToInt(closing.values.get(name) ?? ZERO));
}

const BALANCES = Object.freeze(['store', 'junction', 'process']);

/**
 * The rounding each balance of the system carries once its figures are whole grams. Only the
 * balances are stated: they are the statements a consumer posts against, and a proportion is a
 * statement about shares rather than about mass.
 */
export function roundingOf(system, closing) {
  const whole = new Map();
  for (const name of system.variables.names) {
    whole.set(name, fromInt(gramsOf(closing, name)));
  }
  const out = [];
  for (let row = 0; row < system.constraints.height; row += 1) {
    const statement = system.equations[row];
    if (!BALANCES.includes(statement.kind)) continue;
    let acc = ZERO;
    for (let column = 0; column < system.constraints.width; column += 1) {
      const coefficient = system.constraints.rows[row][column];
      if (isZero(coefficient)) continue;
      acc = add(acc, mul(coefficient, whole.get(system.variables.at(column))));
    }
    const residual = sub(acc, system.constants[row]);
    if (isZero(residual)) continue;
    out.push(
      Object.freeze({
        statement: statement.tag,
        kind: statement.kind,
        node: statement.node,
        material: statement.material,
        period: statement.period,
        grams: Number(roundToInt(residual)),
      }),
    );
  }
  return Object.freeze(out);
}

/** The movements of one period as whole grams. */
export function movementsIn(document, system, closing, periodId) {
  const streams = document.streams.map((stream) =>
    Object.freeze({
      stream: stream.id,
      from: stream.from,
      to: stream.to,
      material: stream.material,
      grams: gramsOf(closing, streamVariable(stream.id, periodId)),
      loss: document.node(stream.to).loss === true,
    }),
  );
  const earlier = periodBefore(document, periodId);
  const inRun = earlier !== null && system.run.periods.some((period) => period.id === earlier.id);
  const stocks = document.holdings.map((holding) => {
    const opening = inRun
      ? gramsOf(closing, stockVariable(holding.node, holding.material, earlier.id))
      : system.opening.get(`${holding.node}/${holding.material}`) ?? 0;
    const closingGrams = gramsOf(closing, stockVariable(holding.node, holding.material, periodId));
    return Object.freeze({
      node: holding.node,
      material: holding.material,
      opening,
      closing: closingGrams,
      movement: closingGrams - opening,
    });
  });
  return Object.freeze({ period: periodId, streams: Object.freeze(streams), stocks: Object.freeze(stocks) });
}

/** The document a closing emits for whatever posts stock on the other side of the contract. */
export function encodeMovements(document, system, closing) {
  const rounding = roundingOf(system, closing);
  return {
    format: FORMAT,
    plant: document.name,
    unit: 'gram',
    run: { head: system.run.head, tail: system.run.tail, periods: system.run.periods.length },
    periods: system.run.periods.map((period) => {
      const entry = movementsIn(document, system, closing, period.id);
      return {
        period: period.id,
        from: period.from,
        to: period.to,
        streams: entry.streams,
        stocks: entry.stocks,
        rounding: rounding.filter((item) => item.period === period.id),
      };
    }),
  };
}

export async function writeMovements(path, document, system, closing) {
  const encoded = encodeMovements(document, system, closing);
  await writeFile(path, `${JSON.stringify(encoded, null, 2)}\n`, 'utf8');
  return encoded;
}

/**
 * Check an emitted document against itself: every holding and every process of every period
 * balances once its rounding is counted. The check reads the emitted figures and nothing else.
 */
export function emittedHolds(document, encoded) {
  const breaches = [];
  const boundary = (nodeId) => ['source', 'sink'].includes(document.node(nodeId).kind);
  for (const period of encoded.periods) {
    const byHolding = new Map();
    const byProcess = new Map();
    for (const node of document.nodes) {
      if (node.kind === 'process') byProcess.set(node.id, 0);
    }
    const takeHolding = (nodeId, material, grams) => {
      const tag = `${nodeId}/${material}`;
      byHolding.set(tag, (byHolding.get(tag) ?? 0) + grams);
    };
    for (const stream of period.streams) {
      if (!boundary(stream.from)) {
        if (byProcess.has(stream.from)) byProcess.set(stream.from, byProcess.get(stream.from) - stream.grams);
        else takeHolding(stream.from, stream.material, -stream.grams);
      }
      if (!boundary(stream.to)) {
        if (byProcess.has(stream.to)) byProcess.set(stream.to, byProcess.get(stream.to) + stream.grams);
        else takeHolding(stream.to, stream.material, stream.grams);
      }
    }
    for (const stock of period.stocks) takeHolding(stock.node, stock.material, -stock.movement);
    for (const item of period.rounding) {
      if (item.kind === 'process') byProcess.set(item.node, byProcess.get(item.node) - item.grams);
      if (item.kind === 'store' || item.kind === 'junction') {
        takeHolding(item.node, item.material, -item.grams);
      }
    }
    for (const [tag, residual] of byHolding) {
      if (residual !== 0) breaches.push(Object.freeze({ at: tag, period: period.period, residual }));
    }
    for (const [nodeId, residual] of byProcess) {
      if (residual !== 0) breaches.push(Object.freeze({ at: nodeId, period: period.period, residual }));
    }
  }
  return Object.freeze(breaches);
}
