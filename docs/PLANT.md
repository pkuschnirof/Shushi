# The plant document

A plant is one JSON document. It states the materials that move, the sources that read them, the
nodes material passes through, the streams between those nodes, the recipes the processes run, the
periods a closing is taken over, and the stock each store opens with.

Every name is lower case, starts with a letter or digit, and carries only letters, digits and
hyphens. Every name is unique within its list. Every reference resolves, and a document whose
references do not resolve is refused by name and position before anything reads it.

## materials

```json
{ "id": "resin-a", "class": "polymer", "label": "virgin polymer A" }
```

| field | |
| --- | --- |
| `id` | the name streams and recipes refer to |
| `class` | what kind of thing it is; losses are reported by class |
| `label` | what a report prints; defaults to the id |

## sources

A source is whatever takes a reading: a weighbridge, a load cell, a belt scale, a count on the
floor. It states one figure.

```json
{ "id": "weighbridge", "toleranceRelative": 2000, "label": "weighbridge" }
```

`toleranceRelative` is in parts per million of the reading. A source at 2000 reads a tonne to within
two kilograms. Everything a closing does with a reading follows from this figure: the deviation it
attributes to a reading of a given size, and the weight that reading carries against the others.

## nodes

```json
{ "id": "press-1", "kind": "process", "recipe": "mould-crate", "label": "press 1" }
```

| kind | what it is | what it states |
| --- | --- | --- |
| `source` | where material enters the plant | nothing |
| `store` | a silo, bin or warehouse | `holds`: the materials it keeps, one balance each |
| `junction` | a header or manifold | one balance per material that passes through it |
| `process` | a machine or stage | `recipe`: what it turns into what |
| `sink` | where material leaves | `loss: true` where what leaves is a loss |

A source and a sink are boundaries: material crossing them is constrained by the node at the other
end of the stream, not by them.

## streams

```json
{ "id": "silo-a-blender", "from": "silo-a", "to": "blender-a", "material": "resin-a" }
```

A stream carries one material from one node to another. A store may only be at either end of a
stream whose material it holds. Nothing leaves a sink and nothing arrives at a source.

## recipes

```json
{
  "id": "blend-a",
  "inputs": [
    { "material": "resin-a", "parts": 880, "locked": true },
    { "material": "regrind-a", "parts": 100 },
    { "material": "masterbatch", "parts": 20, "locked": true }
  ],
  "outputs": [
    { "material": "feed-a", "parts": 997 },
    { "material": "fines", "parts": 3, "locked": true }
  ]
}
```

The two sides state the same number of parts, which is what makes the recipe a statement about mass
rather than about anything else.

A member whose share of its side is metered is `locked`, and a locked member states that its mass
stands to the mass of its whole side as its parts stand to the parts of that side. A member that is
not locked makes no statement beyond the balance of mass at the node: the plant reads it rather than
setting it.

The streams a member stands for are the streams of that material at that node. Two streams of the
same material are one member, and the member stands for their sum.

## periods

```json
{ "id": "p1", "from": 0, "to": 1440 }
```

Half-open windows of whole minutes from the origin of the document, in order, not overlapping. A
closing is taken over a run of consecutive periods, and the stock a period closes with is the stock
the next one opens with.

## openings

```json
{ "node": "silo-a", "material": "resin-a", "grams": 180000000 }
```

The stock each holding carries into the first period the document states. A run that starts
anywhere else is given the stock it opens with by whoever asks for it, because the periods before it
were closed elsewhere.

## allowanceRelative

One figure for the document, in parts per million. A statement the readings miss by more than this
share of the mass that statement moves is a breach, and breaches are what `detect` works on.

## The shipped documents

| | |
| --- | --- |
| `plants/moulding.json` | two presses on two blends, each with its own granulator and regrind bin, sharing one additive store |
| `plants/extrusion.json` | one extruder and winder, edge trim ground and fed back to the extruder |
| `plants/blending.json` | three bins into a mixer, pelletiser and sifter, oversize returned to the mixer |

Not one line of the engine differs between them. `profiles/*.json` carries the words each trade puts
on the engine's kinds, classes and figures.
