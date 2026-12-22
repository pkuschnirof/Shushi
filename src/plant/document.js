// A plant document, checked and indexed. Everything the engine asks of a document it asks here:
// the node a stream leaves, the streams a node sees, the materials a store holds, the recipe a
// process runs.

import { readFile } from 'node:fs/promises';
import { UsageError } from '../errors.js';
import { checkDocument, PASSIVE_KINDS, BOUNDARY_KINDS } from './schema.js';

export function buildDocument(raw) {
  const document = checkDocument(raw);
  const nodeById = new Map(document.nodes.map((node) => [node.id, node]));
  const streamById = new Map(document.streams.map((stream) => [stream.id, stream]));
  const materialById = new Map(document.materials.map((material) => [material.id, material]));
  const sourceById = new Map(document.sources.map((source) => [source.id, source]));
  const recipeById = new Map(document.recipes.map((recipe) => [recipe.id, recipe]));
  const periodById = new Map(document.periods.map((period) => [period.id, period]));

  const inflows = new Map(document.nodes.map((node) => [node.id, []]));
  const outflows = new Map(document.nodes.map((node) => [node.id, []]));
  for (const stream of document.streams) {
    outflows.get(stream.from).push(stream);
    inflows.get(stream.to).push(stream);
  }

  const openingByHolding = new Map(
    document.openings.map((opening) => [`${opening.node}/${opening.material}`, opening.grams]),
  );

  const holdings = [];
  for (const node of document.nodes) {
    for (const material of node.holds) holdings.push(Object.freeze({ node: node.id, material }));
  }

  return Object.freeze({
    ...document,
    holdings: Object.freeze(holdings),
    node: (id) => {
      const found = nodeById.get(id);
      if (found === undefined) throw new UsageError(`no node named ${id}`);
      return found;
    },
    stream: (id) => {
      const found = streamById.get(id);
      if (found === undefined) throw new UsageError(`no stream named ${id}`);
      return found;
    },
    material: (id) => {
      const found = materialById.get(id);
      if (found === undefined) throw new UsageError(`no material named ${id}`);
      return found;
    },
    source: (id) => {
      const found = sourceById.get(id);
      if (found === undefined) throw new UsageError(`no measurement source named ${id}`);
      return found;
    },
    recipe: (id) => {
      const found = recipeById.get(id);
      if (found === undefined) throw new UsageError(`no recipe named ${id}`);
      return found;
    },
    period: (id) => {
      const found = periodById.get(id);
      if (found === undefined) throw new UsageError(`no period named ${id}`);
      return found;
    },
    hasNode: (id) => nodeById.has(id),
    hasStream: (id) => streamById.has(id),
    hasPeriod: (id) => periodById.has(id),
    hasSource: (id) => sourceById.has(id),
    inflowsOf: (id) => Object.freeze(inflows.get(id) ?? []),
    outflowsOf: (id) => Object.freeze(outflows.get(id) ?? []),
    openingOf: (node, material) => openingByHolding.get(`${node}/${material}`) ?? 0,
    isPassive: (id) => PASSIVE_KINDS.includes(nodeById.get(id).kind),
    isBoundary: (id) => BOUNDARY_KINDS.includes(nodeById.get(id).kind),
    lossNodes: () => Object.freeze(document.nodes.filter((node) => node.loss).map((node) => node.id)),
  });
}

export async function loadDocument(path) {
  const text = await readFile(path, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new UsageError(`${path} is not parsable as a document: ${cause.message}`);
  }
  return buildDocument(parsed);
}

/** The figures a report puts at the head of a page. */
export function describe(document) {
  const counts = { source: 0, store: 0, junction: 0, process: 0, sink: 0 };
  for (const node of document.nodes) counts[node.kind] += 1;
  return Object.freeze({
    name: document.name,
    nodes: document.nodes.length,
    streams: document.streams.length,
    materials: document.materials.length,
    recipes: document.recipes.length,
    holdings: document.holdings.length,
    periods: document.periods.length,
    sources: document.sources.length,
    allowanceRelative: document.allowanceRelative,
    ...counts,
  });
}
