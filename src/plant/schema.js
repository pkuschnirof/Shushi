// The statements a plant document may make, and the check each one passes before the document is
// accepted. A document accepted here is one the rest of the engine reads without guarding: every
// reference resolves and every figure is of the kind it claims.

import { UsageError } from '../errors.js';

export const NODE_KINDS = Object.freeze(['source', 'store', 'junction', 'process', 'sink']);
export const PASSIVE_KINDS = Object.freeze(['store', 'junction']);
export const BOUNDARY_KINDS = Object.freeze(['source', 'sink']);

function requireObject(value, where) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new UsageError(`${where} is not an object`);
  }
  return value;
}

function requireArray(value, where) {
  if (!Array.isArray(value)) throw new UsageError(`${where} is not a list`);
  return value;
}

function requireTag(value, where) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new UsageError(`${where} is not a name`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(value)) {
    throw new UsageError(`${where} is not a name of the accepted shape: ${value}`);
  }
  return value;
}

function requireInteger(value, where, { min = Number.MIN_SAFE_INTEGER } = {}) {
  if (!Number.isSafeInteger(value)) throw new UsageError(`${where} is not an integer: ${value}`);
  if (value < min) throw new UsageError(`${where} is below ${min}: ${value}`);
  return value;
}

function requireUnique(tags, where) {
  const seen = new Set();
  for (const tag of tags) {
    if (seen.has(tag)) throw new UsageError(`${where} states ${tag} twice`);
    seen.add(tag);
  }
  return tags;
}

function checkMaterials(raw) {
  const materials = requireArray(raw, 'materials').map((entry, index) => {
    const where = `materials[${index}]`;
    requireObject(entry, where);
    return Object.freeze({
      id: requireTag(entry.id, `${where}.id`),
      class: requireTag(entry.class ?? 'unclassed', `${where}.class`),
      label: typeof entry.label === 'string' ? entry.label : entry.id,
    });
  });
  requireUnique(materials.map((m) => m.id), 'materials');
  if (materials.length === 0) throw new UsageError('a document with no materials');
  return Object.freeze(materials);
}

function checkSources(raw) {
  const sources = requireArray(raw, 'sources').map((entry, index) => {
    const where = `sources[${index}]`;
    requireObject(entry, where);
    return Object.freeze({
      id: requireTag(entry.id, `${where}.id`),
      toleranceRelative: requireInteger(entry.toleranceRelative, `${where}.toleranceRelative`, {
        min: 1,
      }),
      label: typeof entry.label === 'string' ? entry.label : entry.id,
    });
  });
  requireUnique(sources.map((s) => s.id), 'sources');
  if (sources.length === 0) throw new UsageError('a document with no measurement sources');
  return Object.freeze(sources);
}

function checkRecipes(raw, materialIds) {
  const recipes = requireArray(raw, 'recipes').map((entry, index) => {
    const where = `recipes[${index}]`;
    requireObject(entry, where);
    const side = (list, label) =>
      Object.freeze(
        requireArray(list, `${where}.${label}`).map((member, position) => {
          const spot = `${where}.${label}[${position}]`;
          requireObject(member, spot);
          const material = requireTag(member.material, `${spot}.material`);
          if (!materialIds.has(material)) {
            throw new UsageError(`${spot}.material names no material: ${material}`);
          }
          return Object.freeze({
            material,
            parts: requireInteger(member.parts, `${spot}.parts`, { min: 1 }),
            locked: member.locked === true,
          });
        }),
      );
    const inputs = side(entry.inputs, 'inputs');
    const outputs = side(entry.outputs, 'outputs');
    if (inputs.length === 0) throw new UsageError(`${where} takes nothing in`);
    if (outputs.length === 0) throw new UsageError(`${where} puts nothing out`);
    const inParts = inputs.reduce((acc, member) => acc + member.parts, 0);
    const outParts = outputs.reduce((acc, member) => acc + member.parts, 0);
    if (inParts !== outParts) {
      throw new UsageError(`${where} states ${inParts} parts in and ${outParts} parts out`);
    }
    return Object.freeze({
      id: requireTag(entry.id, `${where}.id`),
      inputs,
      outputs,
      parts: inParts,
    });
  });
  requireUnique(recipes.map((r) => r.id), 'recipes');
  return Object.freeze(recipes);
}

function checkNodes(raw, materialIds, recipeIds) {
  const nodes = requireArray(raw, 'nodes').map((entry, index) => {
    const where = `nodes[${index}]`;
    requireObject(entry, where);
    const kind = requireTag(entry.kind, `${where}.kind`);
    if (!NODE_KINDS.includes(kind)) {
      throw new UsageError(`${where}.kind is not a node kind: ${kind}`);
    }
    const holds = Object.freeze(
      requireArray(entry.holds ?? [], `${where}.holds`).map((material, position) => {
        const tag = requireTag(material, `${where}.holds[${position}]`);
        if (!materialIds.has(tag)) throw new UsageError(`${where}.holds names no material: ${tag}`);
        return tag;
      }),
    );
    if (kind === 'store' && holds.length === 0) {
      throw new UsageError(`${where} is a store that holds nothing`);
    }
    if (kind !== 'store' && holds.length > 0) {
      throw new UsageError(`${where} is not a store and states what it holds`);
    }
    const recipe = entry.recipe === undefined ? null : requireTag(entry.recipe, `${where}.recipe`);
    if (kind === 'process' && recipe === null) {
      throw new UsageError(`${where} is a process with no recipe`);
    }
    if (kind !== 'process' && recipe !== null) {
      throw new UsageError(`${where} is not a process and states a recipe`);
    }
    if (recipe !== null && !recipeIds.has(recipe)) {
      throw new UsageError(`${where}.recipe names no recipe: ${recipe}`);
    }
    return Object.freeze({
      id: requireTag(entry.id, `${where}.id`),
      kind,
      holds,
      recipe,
      loss: entry.loss === true,
      label: typeof entry.label === 'string' ? entry.label : entry.id,
    });
  });
  requireUnique(nodes.map((n) => n.id), 'nodes');
  for (const node of nodes) {
    if (node.loss && node.kind !== 'sink') {
      throw new UsageError(`${node.id} is marked as loss and is not a sink`);
    }
  }
  return Object.freeze(nodes);
}

function checkStreams(raw, nodeById, materialIds) {
  const streams = requireArray(raw, 'streams').map((entry, index) => {
    const where = `streams[${index}]`;
    requireObject(entry, where);
    const from = requireTag(entry.from, `${where}.from`);
    const to = requireTag(entry.to, `${where}.to`);
    if (!nodeById.has(from)) throw new UsageError(`${where}.from names no node: ${from}`);
    if (!nodeById.has(to)) throw new UsageError(`${where}.to names no node: ${to}`);
    if (from === to) throw new UsageError(`${where} leaves and arrives at ${from}`);
    const material = requireTag(entry.material, `${where}.material`);
    if (!materialIds.has(material)) {
      throw new UsageError(`${where}.material names no material: ${material}`);
    }
    const origin = nodeById.get(from);
    const destination = nodeById.get(to);
    if (origin.kind === 'sink') throw new UsageError(`${where} leaves the sink ${from}`);
    if (destination.kind === 'source') throw new UsageError(`${where} arrives at the source ${to}`);
    if (origin.kind === 'store' && !origin.holds.includes(material)) {
      throw new UsageError(`${where} draws ${material} from a store that does not hold it`);
    }
    if (destination.kind === 'store' && !destination.holds.includes(material)) {
      throw new UsageError(`${where} puts ${material} into a store that does not hold it`);
    }
    return Object.freeze({
      id: requireTag(entry.id, `${where}.id`),
      from,
      to,
      material,
      label: typeof entry.label === 'string' ? entry.label : entry.id,
    });
  });
  requireUnique(streams.map((s) => s.id), 'streams');
  return Object.freeze(streams);
}

function checkPeriods(raw) {
  const periods = requireArray(raw, 'periods').map((entry, index) => {
    const where = `periods[${index}]`;
    requireObject(entry, where);
    const from = requireInteger(entry.from, `${where}.from`, { min: 0 });
    const to = requireInteger(entry.to, `${where}.to`, { min: 0 });
    if (to <= from) throw new UsageError(`${where} ends at or before it starts`);
    return Object.freeze({ id: requireTag(entry.id, `${where}.id`), from, to });
  });
  requireUnique(periods.map((p) => p.id), 'periods');
  if (periods.length === 0) throw new UsageError('a document with no periods');
  for (let index = 1; index < periods.length; index += 1) {
    if (periods[index].from < periods[index - 1].to) {
      throw new UsageError(`periods[${index}] starts before periods[${index - 1}] ends`);
    }
  }
  return Object.freeze(periods);
}

function checkOpenings(raw, nodeById) {
  const openings = requireArray(raw ?? [], 'openings').map((entry, index) => {
    const where = `openings[${index}]`;
    requireObject(entry, where);
    const node = requireTag(entry.node, `${where}.node`);
    const held = nodeById.get(node);
    if (held === undefined) throw new UsageError(`${where}.node names no node: ${node}`);
    if (held.kind !== 'store') throw new UsageError(`${where}.node is not a store: ${node}`);
    const material = requireTag(entry.material, `${where}.material`);
    if (!held.holds.includes(material)) {
      throw new UsageError(`${where} opens ${node} with a material it does not hold: ${material}`);
    }
    return Object.freeze({
      node,
      material,
      grams: requireInteger(entry.grams, `${where}.grams`, { min: 0 }),
    });
  });
  requireUnique(openings.map((o) => `${o.node}/${o.material}`), 'openings');
  return Object.freeze(openings);
}

/** Check a parsed document and return it frozen, or throw at the first statement that fails. */
export function checkDocument(raw) {
  requireObject(raw, 'the document');
  const materials = checkMaterials(raw.materials);
  const materialIds = new Set(materials.map((m) => m.id));
  const sources = checkSources(raw.sources);
  const recipes = checkRecipes(raw.recipes ?? [], materialIds);
  const recipeIds = new Set(recipes.map((r) => r.id));
  const nodes = checkNodes(raw.nodes, materialIds, recipeIds);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const streams = checkStreams(raw.streams, nodeById, materialIds);
  const periods = checkPeriods(raw.periods);
  const openings = checkOpenings(raw.openings, nodeById);
  return Object.freeze({
    name: typeof raw.name === 'string' && raw.name.length > 0 ? raw.name : 'plant',
    unit: 'gram',
    allowanceRelative: requireInteger(raw.allowanceRelative ?? 2000, 'allowanceRelative', {
      min: 1,
    }),
    materials,
    sources,
    recipes,
    nodes,
    streams,
    periods,
    openings,
  });
}
