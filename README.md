# Shushi

A material balance engine. Plants, nodes, streams, recipes and measurement sources are declarative
data; the engine is the same whatever the plant makes, and the trade lives in a profile.

What comes out of a plant is not what went in. Some of it is product, some of it is loss, some of it
is still in a silo — and some of it goes round again, because the offcut of a press is ground and
fed back into the press that made it. A closing takes readings that are redundant and inconsistent,
satisfies conservation exactly, and reports every gram against the node it left.

```
npm test                                           195 tests, no dependencies
npm run close -- --plant=moulding --periods=1      the balance of a period
npm run observe -- --plant=moulding                what the readings reach, and what they do not
npm run detect -- --plant=moulding --wild=2        which reading is out of step, or whether mass left
npm run attribute -- --plant=moulding              where the loss went and what each machine kept
npm run require -- --plant=moulding --each=2000000 what has to move for a demand to be met
npm run verify -- --plant=moulding --periods=2     the gate, over the closing and over what it emits
npm run conform -- --plant=moulding --cases=20     the routes against each other over a corpus
npm run baseline -- --lines=4 --periods=2          what a closing costs, as counters
npm run emit -- --plant=moulding --out=moves.json  the movements, as whole grams
```

## The fact the whole codebase follows from

**What goes in is not what comes out, and the material comes back.**

The ground offcut of press 1 is twenty per cent of the charge of press 1. The flow graph therefore
has cycles, and "how much virgin polymer does a crate take" stops being an expansion of a tree and
becomes the solution of a system. That is why the engine is built on an elimination rather than on a
walk, and why the same statements, read the other way round, answer both what moved and what has to
move.

Mass is an integer count of grams and the elimination runs in exact rationals over BigInt. Nothing
is rounded until the contract that emits it, which is what makes two answers to the same question
comparable as bytes rather than within a tolerance.

## What is in it

**Exact rational arithmetic and dense elimination.** Reduced fractions over BigInt; row reduction
that reports its pivots, its rank and the terms it evaluated; a square solve, a solve of any shape,
and a determinant by expansion. Every routine counts what it cost.

**A plant as a document.** Materials, measurement sources, nodes of five kinds, streams, recipes,
periods and opening stock, checked by name and position before anything reads them. A document the
schema accepts is one the rest of the engine reads without guarding.

**The shape of the flow graph.** Strongly connected components by an iterative walk, the streams that
carry material back inside a cycle, and an order in which a node follows everything that feeds it
with its cycles collapsed.

**Readings as they were taken.** A reading names what was read, the source that read it, the period
and the mass. Two sources may read the same thing and disagree; the register keeps both, and that is
the normal case rather than the exception.

**Four kinds of statement.** A store balances per material it holds, across the run, so the stock one
period closes with is the stock the next opens with. A junction balances per material. A process
balances mass over every material at once. A locked recipe member keeps its proportion against its
whole side — and an unlocked one does not, because a recipe is nominal and a hopper is not a feeder.

**Observability.** Which unknowns the statements pin down with nothing read, which readings the
statements would reach anyway, and which unknowns nothing reaches at all. A run with an unknown
nothing reaches is refused with those unknowns named.

**The closing.** Every statement holds exactly, and among the answers that do, the one whose readings
move least, each weighted by the reciprocal of the variance its source declares.

**An instrument told apart from a loss.** The readings are ordered by how far each moved in units of
its own deviation, and each in turn is taken away and the run closed again. If the plant then settles,
that reading was the one out of step. If no single reading can be taken away to make it settle, the
mass left and nothing saw it go.

**Attribution.** Loss by the node it left, by the class of material it left as, and against what that
node took in; and for each process, what it kept of what it took.

**The requirement.** The same statements read the other way round: a demand on what a process sends
out of the plant, stock held still, and the flows that follow. With material fed back the answer is a
fixed point, and the per-gram figure is what a quotation is built on.

**One gate.** A separate checker, written against the statements in the document and knowing nothing
about how an answer was reached, validates any closing from any origin: every statement exact, every
period accounted at the boundary, no mass below zero.

**A second route to every answer.** `verify/cramer.js` solves by determinants, expanding along a row,
sharing nothing with the elimination. `verify/projection.js` solves in closed form, inverting a matrix
of the order of the statements. `npm run conform` takes whichever the case is in the regime for and
compares on the exact values. Neither was written by reading the other, which is the point: a
disagreement is a defect in one of them.

**Two file contracts.** Readings in, movements out. The movements are whole grams and each statement
states the rounding its own figures carry, so a consumer that posts both holds the same mass the
closing did.

## The figures it reports

The primary figures are **counters, not timings**. `terms evaluated per unknown determined` and
`eliminations per closing` are independent of the hardware, and a counter does not hide what a
timing rounds away.

```
$ npm run baseline -- --lines=4 --periods=2

what one closing costs
lines  periods  unknowns  statements  readings  terms  per_unknown
    1        1        12           9        12   1551       129.25
    1        2        24          18        24   8748       364.50
    2        1        17          13        17   3891       228.88
    2        2        34          26        34  23067       678.44
    3        1        22          17        22   7677       348.95
    3        2        44          34        44  47247      1073.80
    4        1        27          21        27  13213       489.37
    4        2        54          42        54  83720      1550.37

             figure  total   per_unknown_determined
    terms evaluated  189114                  808.18
       eliminations      24                  0.1026
unknowns determined     234                    1.00
```

```
$ npm run attribute -- --plant=moulding --periods=1

35929.600 kg in, 35178.479 kg out as product, 751.397 kg out as loss

     node  lost     taken      share     as
  press-1  321.607  16080.381  0.020000  purge
  press-2  231.590  23159.017  0.010000  purge
blender-b  116.376  23275.394  0.005000  fines
blender-a   48.386  16128.767  0.003000  fines

  process  taken      kept       lost     ratio
blender-a  16128.767  16080.381   48.386  0.997000
blender-b  23275.394  23159.017  116.376  0.995000
  press-1  16080.381  15758.773  321.607  0.980000
  press-2  23159.017  22927.427  231.590  0.990000
```

## Reading the code

| | |
| --- | --- |
| `src/mass/rational.js` | the exact arithmetic everything else is written in |
| `src/mass/matrix.js` | elimination, the solves, and the determinant |
| `src/plant/schema.js` | what a document may state, and the check each statement passes |
| `src/plant/topology.js` | components, cycles and the streams that carry material back |
| `src/plant/recipe.js` | a recipe read against the streams of the node that runs it |
| `src/system/build.js` | document and run into the statements that must hold |
| `src/system/observability.js` | what the statements reach, and which readings they would reach anyway |
| `src/system/solve.js` | the closing |
| `src/system/detect.js` | an instrument told apart from a loss |
| `src/forward/requirement.js` | the statements read the other way round |
| `src/verify/conservation.js` | the gate every published figure passes |
| `src/verify/cramer.js` | the long route, taken deliberately the long way |
| `src/verify/projection.js` | the closed-form route, where every unknown is read |
| `src/engine.js` | document, readings and run in one object |

`docs/PLANT.md` is the document schema, `docs/BALANCE.md` the statements and what a closing is,
`docs/CONTRACTS.md` the two files that cross the boundary, and `docs/DECISIONS.md` the decisions and
what was given up for each.

## Plants

`plants/moulding.json` is a moulding plant: two presses on two blends, each with its own granulator
and regrind bin, sharing one additive store, with surplus ground material leaving as material rather
than as product. `plants/extrusion.json` is a film line whose edge trim is ground and fed back to the
extruder. `plants/blending.json` is a dry blending plant: three bins into a mixer, a pelletiser and a
sifter, with oversize returned to the mixer.

Not one line of the engine differs between them. The document differs, and `profiles/*.json` carries
the words each trade puts on the engine's kinds, classes and figures.

## Licence

Apache-2.0. Copyright 2026 Pablo Kuschniroff.
