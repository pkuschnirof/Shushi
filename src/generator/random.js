// A small deterministic generator. Every figure the corpus and the generated documents are built
// from comes from here, so a seed names a plant and a set of readings exactly.

export function sequence(seed) {
  let state = (BigInt(seed) * 2654435761n + 1013904223n) & 0xffffffffn;
  const step = () => {
    state = (state * 1103515245n + 12345n) & 0x7fffffffn;
    return Number(state);
  };
  return {
    next: step,
    /** An integer in [low, high]. */
    between: (low, high) => low + (step() % (high - low + 1)),
    /** A figure in parts per million of one, for scaling a quantity. */
    partsPerMillion: (low, high) => low + (step() % (high - low + 1)),
    pick: (list) => list[step() % list.length],
    /** True once in `oneIn` draws. */
    chance: (oneIn) => step() % oneIn === 0,
    shuffled: (list) => {
      const out = [...list];
      for (let index = out.length - 1; index > 0; index -= 1) {
        const other = step() % (index + 1);
        const held = out[index];
        out[index] = out[other];
        out[other] = held;
      }
      return out;
    },
  };
}
