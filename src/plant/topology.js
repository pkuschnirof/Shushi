// The shape of the flow graph: which nodes feed which, which groups of nodes feed each other, and
// which streams carry material back into a group it already left.

export function adjacency(document) {
  const out = new Map(document.nodes.map((node) => [node.id, []]));
  for (const stream of document.streams) out.get(stream.from).push(stream.to);
  return out;
}

/**
 * Strongly connected components by an iterative walk, returned in the order their roots were
 * closed. A component of more than one node, or a node with a stream to itself, is a cycle.
 */
export function components(document) {
  const next = adjacency(document);
  const index = new Map();
  const low = new Map();
  const onStack = new Map();
  const stack = [];
  const found = [];
  let counter = 0;

  for (const root of document.nodes) {
    if (index.has(root.id)) continue;
    const work = [{ node: root.id, position: 0 }];
    while (work.length > 0) {
      const frame = work[work.length - 1];
      if (frame.position === 0) {
        index.set(frame.node, counter);
        low.set(frame.node, counter);
        counter += 1;
        stack.push(frame.node);
        onStack.set(frame.node, true);
      }
      const neighbours = next.get(frame.node);
      if (frame.position < neighbours.length) {
        const neighbour = neighbours[frame.position];
        frame.position += 1;
        if (!index.has(neighbour)) {
          work.push({ node: neighbour, position: 0 });
        } else if (onStack.get(neighbour) === true) {
          low.set(frame.node, Math.min(low.get(frame.node), index.get(neighbour)));
        }
        continue;
      }
      if (low.get(frame.node) === index.get(frame.node)) {
        const group = [];
        for (;;) {
          const member = stack.pop();
          onStack.set(member, false);
          group.push(member);
          if (member === frame.node) break;
        }
        found.push(Object.freeze(group.sort()));
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent !== undefined) {
        low.set(parent.node, Math.min(low.get(parent.node), low.get(frame.node)));
      }
    }
  }
  return Object.freeze(found);
}

/** The components that are cycles, longest first and then by name. */
export function cycles(document) {
  const selfFeeding = new Set(
    document.streams.filter((stream) => stream.from === stream.to).map((stream) => stream.from),
  );
  const found = components(document).filter(
    (group) => group.length > 1 || selfFeeding.has(group[0]),
  );
  return Object.freeze(
    [...found].sort((a, b) => b.length - a.length || a[0].localeCompare(b[0])),
  );
}

/** The streams that carry material back inside a cycle. */
export function recycleStreams(document) {
  const membership = new Map();
  for (const group of cycles(document)) {
    for (const member of group) membership.set(member, group[0]);
  }
  return Object.freeze(
    document.streams.filter(
      (stream) =>
        membership.has(stream.from) &&
        membership.get(stream.from) === membership.get(stream.to),
    ),
  );
}

/** Nodes in an order where a node follows every node that feeds it, cycles collapsed. */
export function flowOrder(document) {
  const group = new Map();
  const groups = components(document);
  groups.forEach((members, position) => {
    for (const member of members) group.set(member, position);
  });
  const incoming = new Map(groups.map((_, position) => [position, 0]));
  const edges = new Map(groups.map((_, position) => [position, new Set()]));
  for (const stream of document.streams) {
    const from = group.get(stream.from);
    const to = group.get(stream.to);
    if (from === to) continue;
    if (!edges.get(from).has(to)) {
      edges.get(from).add(to);
      incoming.set(to, incoming.get(to) + 1);
    }
  }
  const ready = [...incoming.entries()]
    .filter(([, count]) => count === 0)
    .map(([position]) => position)
    .sort((a, b) => a - b);
  const order = [];
  while (ready.length > 0) {
    const position = ready.shift();
    order.push(...groups[position]);
    for (const neighbour of [...edges.get(position)].sort((a, b) => a - b)) {
      incoming.set(neighbour, incoming.get(neighbour) - 1);
      if (incoming.get(neighbour) === 0) ready.push(neighbour);
    }
    ready.sort((a, b) => a - b);
  }
  return Object.freeze(order);
}

/**
 * The streams a demand is stated on: what a process sends to a sink that is not a loss. What a
 * store sends out of the plant is a surplus rather than a demand, and follows from the rest.
 */
export function productStreams(document) {
  return Object.freeze(
    document.streams.filter((stream) => {
      const destination = document.node(stream.to);
      return (
        destination.kind === 'sink' &&
        destination.loss !== true &&
        document.node(stream.from).kind === 'process'
      );
    }),
  );
}
