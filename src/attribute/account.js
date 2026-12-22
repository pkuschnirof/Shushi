// The account of a period at the boundary of the plant: what came in, what went out as product,
// what went out as loss, and how the stock moved. The four stand in one identity, and the identity
// is checked rather than assumed.

import { ZERO, fromInt, add, sub, isZero, cmp } from '../mass/rational.js';
import { streamVariable, stockVariable } from '../system/variable.js';
import { periodBefore } from '../period/window.js';

function massOf(closing, streamId, periodId) {
  return closing.values.get(streamVariable(streamId, periodId)) ?? ZERO;
}

function stockAt(document, closing, holding, periodId, opening) {
  const name = stockVariable(holding.node, holding.material, periodId);
  const held = closing.values.get(name);
  if (held !== undefined) return held;
  return opening.get(`${holding.node}/${holding.material}`) ?? ZERO;
}

/** What each holding opened and closed the period with, and the difference between them. */
export function stockMovement(document, system, closing, periodId) {
  const earlier = periodBefore(document, periodId);
  const inRun = earlier !== null && system.run.periods.some((period) => period.id === earlier.id);
  const out = [];
  for (const holding of document.holdings) {
    const closingMass = stockAt(document, closing, holding, periodId, new Map());
    const openingMass = inRun
      ? closing.values.get(stockVariable(holding.node, holding.material, earlier.id)) ?? ZERO
      : fromInt(system.opening.get(`${holding.node}/${holding.material}`) ?? 0);
    out.push(
      Object.freeze({
        node: holding.node,
        material: holding.material,
        opening: openingMass,
        closing: closingMass,
        movement: sub(closingMass, openingMass),
      }),
    );
  }
  return Object.freeze(out);
}

/**
 * The boundary of the plant over one period. `balance` is what the identity leaves over and is zero
 * on every answer the closing produces.
 */
export function accountOf(document, system, closing, periodId) {
  let entered = ZERO;
  let shipped = ZERO;
  let lost = ZERO;
  const entering = [];
  const leaving = [];
  for (const stream of document.streams) {
    const mass = massOf(closing, stream.id, periodId);
    if (document.node(stream.from).kind === 'source') {
      entered = add(entered, mass);
      if (!isZero(mass)) {
        entering.push(Object.freeze({ stream: stream.id, material: stream.material, mass }));
      }
    }
    const destination = document.node(stream.to);
    if (destination.kind === 'sink') {
      if (destination.loss === true) lost = add(lost, mass);
      else shipped = add(shipped, mass);
      if (!isZero(mass)) {
        leaving.push(
          Object.freeze({
            stream: stream.id,
            material: stream.material,
            mass,
            loss: destination.loss === true,
          }),
        );
      }
    }
  }
  const movement = stockMovement(document, system, closing, periodId);
  const held = movement.reduce((acc, entry) => add(acc, entry.movement), ZERO);
  const balance = sub(entered, add(add(shipped, lost), held));
  return Object.freeze({
    period: periodId,
    entered,
    shipped,
    lost,
    held,
    balance,
    holds: isZero(balance),
    entering: Object.freeze(entering.sort((a, b) => cmp(b.mass, a.mass))),
    leaving: Object.freeze(leaving.sort((a, b) => cmp(b.mass, a.mass))),
    movement,
  });
}

/** The account of every period of the run. */
export function accounts(document, system, closing) {
  return Object.freeze(
    system.run.periods.map((period) => accountOf(document, system, closing, period.id)),
  );
}
