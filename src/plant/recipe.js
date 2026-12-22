// A recipe read against the streams of the process that runs it. A member of a recipe names a
// material; the streams carrying that material in or out of the node are what the member stands
// for, and a member declared locked is one whose share of its side is metered rather than observed.

import { UsageError } from '../errors.js';

function groupByMaterial(streams) {
  const grouped = new Map();
  for (const stream of streams) {
    const held = grouped.get(stream.material);
    if (held === undefined) grouped.set(stream.material, [stream.id]);
    else held.push(stream.id);
  }
  return grouped;
}

function side(document, node, members, streams, label) {
  const grouped = groupByMaterial(streams);
  const parts = members.reduce((acc, member) => acc + member.parts, 0);
  const entries = members.map((member) => {
    const carriers = grouped.get(member.material) ?? [];
    if (carriers.length === 0) {
      throw new UsageError(
        `${node.id} runs ${node.recipe}, which states ${member.material} ${label}, and no stream carries it`,
      );
    }
    return Object.freeze({
      material: member.material,
      parts: member.parts,
      locked: member.locked,
      streams: Object.freeze([...carriers].sort()),
    });
  });
  const named = new Set(members.map((member) => member.material));
  for (const material of grouped.keys()) {
    if (!named.has(material)) {
      throw new UsageError(
        `${node.id} has a stream of ${material} ${label} and ${node.recipe} does not state it`,
      );
    }
  }
  return Object.freeze({ parts, members: Object.freeze(entries) });
}

/**
 * The two sides of a process, each as the materials the recipe states, the parts it gives them and
 * the streams that carry them. Throws when document and recipe disagree about what moves.
 */
export function sidesOf(document, nodeId) {
  const node = document.node(nodeId);
  if (node.kind !== 'process') throw new UsageError(`${nodeId} is not a process`);
  const recipe = document.recipe(node.recipe);
  return Object.freeze({
    recipe: recipe.id,
    inputs: side(document, node, recipe.inputs, document.inflowsOf(nodeId), 'in'),
    outputs: side(document, node, recipe.outputs, document.outflowsOf(nodeId), 'out'),
  });
}

/**
 * The proportion statements a process makes: for each locked member, its parts against the parts of
 * its whole side. A side with no locked member makes no statement beyond conservation of mass.
 */
export function lockedProportions(document, nodeId) {
  const sides = sidesOf(document, nodeId);
  const out = [];
  for (const [label, group] of [
    ['in', sides.inputs],
    ['out', sides.outputs],
  ]) {
    for (const member of group.members) {
      if (!member.locked) continue;
      out.push(
        Object.freeze({
          side: label,
          material: member.material,
          parts: member.parts,
          sideParts: group.parts,
          streams: member.streams,
          sideStreams: Object.freeze(group.members.flatMap((other) => other.streams).sort()),
        }),
      );
    }
  }
  return Object.freeze(out);
}

/** The share of a side, as a reduced pair, that a material takes under a recipe. */
export function shareOf(document, recipeId, label, material) {
  const recipe = document.recipe(recipeId);
  const members = label === 'in' ? recipe.inputs : recipe.outputs;
  const member = members.find((candidate) => candidate.material === material);
  if (member === undefined) {
    throw new UsageError(`${recipeId} states no ${material} ${label}`);
  }
  return Object.freeze({ parts: member.parts, of: recipe.parts });
}

/** Every process in the document, with the sides it declares. */
export function processes(document) {
  return Object.freeze(
    document.nodes
      .filter((node) => node.kind === 'process')
      .map((node) => Object.freeze({ node: node.id, ...sidesOf(document, node.id) })),
  );
}
