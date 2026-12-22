// Where the mass that did not become product went, and from which node it left.
//
// A loss is not a residue of the arithmetic. It is a stream, with an origin, a material and a
// destination the document declares to be a loss, and that is what makes a loss attributable: the
// figure a plant acts on is not how much was lost but which machine lost it and as what.

import { ZERO, add, div, cmp, isZero, toDecimal } from '../mass/rational.js';
import { streamVariable } from '../system/variable.js';

export function lossStreams(document) {
  return Object.freeze(
    document.streams.filter((stream) => document.node(stream.to).loss === true),
  );
}

function massOf(closing, streamId, periodId) {
  return closing.values.get(streamVariable(streamId, periodId)) ?? ZERO;
}

function inputMassOf(document, closing, nodeId, periodId) {
  let acc = ZERO;
  for (const stream of document.inflowsOf(nodeId)) {
    acc = add(acc, massOf(closing, stream.id, periodId));
  }
  return acc;
}

/** Every loss of a period: the node it left, the material it left as, and its class. */
export function lossesIn(document, closing, periodId) {
  const out = [];
  for (const stream of lossStreams(document)) {
    const mass = massOf(closing, stream.id, periodId);
    if (isZero(mass)) continue;
    out.push(
      Object.freeze({
        stream: stream.id,
        node: stream.from,
        kind: document.node(stream.from).kind,
        material: stream.material,
        class: document.material(stream.material).class,
        destination: stream.to,
        period: periodId,
        mass,
      }),
    );
  }
  return Object.freeze(out.sort((a, b) => cmp(b.mass, a.mass) || a.stream.localeCompare(b.stream)));
}

/** Losses of a period gathered by the node they left, with each node's share of what it took in. */
export function byNode(document, closing, periodId) {
  const gathered = new Map();
  for (const loss of lossesIn(document, closing, periodId)) {
    const held = gathered.get(loss.node);
    if (held === undefined) gathered.set(loss.node, { node: loss.node, mass: loss.mass, materials: [loss] });
    else {
      held.mass = add(held.mass, loss.mass);
      held.materials.push(loss);
    }
  }
  const out = [];
  for (const entry of gathered.values()) {
    const taken = inputMassOf(document, closing, entry.node, periodId);
    out.push(
      Object.freeze({
        node: entry.node,
        mass: entry.mass,
        taken,
        share: isZero(taken) ? '0.000000' : toDecimal(div(entry.mass, taken), 6),
        materials: Object.freeze(entry.materials),
      }),
    );
  }
  return Object.freeze(out.sort((a, b) => cmp(b.mass, a.mass) || a.node.localeCompare(b.node)));
}

/** Losses of a period gathered by the class of material they left as. */
export function byClass(document, closing, periodId) {
  const gathered = new Map();
  for (const loss of lossesIn(document, closing, periodId)) {
    gathered.set(loss.class, add(gathered.get(loss.class) ?? ZERO, loss.mass));
  }
  return Object.freeze(
    [...gathered.entries()]
      .map(([name, mass]) => Object.freeze({ class: name, mass }))
      .sort((a, b) => cmp(b.mass, a.mass) || a.class.localeCompare(b.class)),
  );
}

/**
 * What a process turned into something other than loss, against what it took in. The figure is a
 * ratio of masses and nothing else: no rate, no target, no comparison to another period.
 */
export function yieldOf(document, closing, nodeId, periodId) {
  const taken = inputMassOf(document, closing, nodeId, periodId);
  let kept = ZERO;
  let lost = ZERO;
  for (const stream of document.outflowsOf(nodeId)) {
    const mass = massOf(closing, stream.id, periodId);
    if (document.node(stream.to).loss === true) lost = add(lost, mass);
    else kept = add(kept, mass);
  }
  return Object.freeze({
    node: nodeId,
    period: periodId,
    taken,
    kept,
    lost,
    ratio: isZero(taken) ? null : div(kept, taken),
  });
}

/** Every process of the document, with what it kept of what it took, in document order. */
export function yields(document, closing, periodId) {
  return Object.freeze(
    document.nodes
      .filter((node) => node.kind === 'process')
      .map((node) => yieldOf(document, closing, node.id, periodId)),
  );
}
