# The contracts

Two files cross the boundary of this engine. One carries readings in, one carries movements out.
Both are JSON, both name their format, and both are checked against the plant document before
anything reads them.

## In: readings

`shushi.observations.1`

```json
{
  "format": "shushi.observations.1",
  "plant": "moulding plant",
  "observations": [
    { "subject": "stream", "stream": "in-resin-a", "source": "weighbridge", "period": "p1", "grams": 18420000 },
    { "subject": "stock", "node": "silo-a", "material": "resin-a", "source": "silo-cell", "period": "p1", "grams": 179800000 }
  ]
}
```

A reading names what was read, who read it, the period it belongs to and the mass in grams.

- `subject: "stream"` is a reading of what a stream carried over the period.
- `subject: "stock"` is a reading of the stock a store closed the period with, which is what a count
  produces.

Nothing in the file says what the reading ought to be, and nothing orders the entries: two files
with the same readings in a different order build the same register and close to the same answer.

Several sources may read the same thing. That is the normal case and the file states each reading as
it was taken, with no attempt to pick between them.

```
node src/cli/close.js --plant=moulding --readings=readings.json --periods=1
```

## Out: movements

`shushi.movements.1`

```json
{
  "format": "shushi.movements.1",
  "plant": "moulding plant",
  "unit": "gram",
  "run": { "head": "p1", "tail": "p1", "periods": 1 },
  "periods": [
    {
      "period": "p1",
      "from": 0,
      "to": 1440,
      "streams": [
        { "stream": "silo-a-blender", "from": "silo-a", "to": "blender-a", "material": "resin-a", "grams": 8726023, "loss": false }
      ],
      "stocks": [
        { "node": "silo-a", "material": "resin-a", "opening": 180000000, "closing": 171273977, "movement": -8726023 }
      ],
      "rounding": [
        { "statement": "process:press-1@p1", "kind": "process", "node": "press-1", "material": null, "period": "p1", "grams": -1 }
      ]
    }
  ]
}
```

Each stream states what it carried and whether it carried it to a loss. Each holding states what it
opened and closed with and the movement between them. Whoever consumes this posts stock against it.

### Rounding

A closing is exact in rationals and a store is posted in grams, so the two cannot both be true of the
same figures. The movements are therefore the nearest gram to the closing, and each statement states
the amount by which its own figures then fail to balance.

That figure is small, it is signed, and it is the only place rounding is allowed to go. A consumer
that posts the movements and the rounding together holds the same mass the closing did; one that
posts the movements alone is out by a gram here and there, and knows by how much and where.

```
node src/cli/emit.js --plant=moulding --periods=1 --out=movements.json
node src/cli/verify.js --plant=moulding --periods=1
```

`verify` puts both the closing and the document it emits through their checks: the closing against
the statements of the plant, and the emitted document against its own figures alone.

## Generating a case

A plant and a set of readings can be written out from a seed, which is how a case is kept and run
again:

```
node src/cli/generate.js --seed=7 --lines=3 --periods=2 --out=.tmp
node src/cli/close.js --file=.tmp/plant-7-3.json --readings=.tmp/readings-7-3.json --periods=2
```
