# The balance

## What is being solved

A run of periods has one unknown per stream per period, and one per store holding per period: the
stock that holding closes the period with. A plant of twenty-five streams and five holdings closed
over two periods therefore has sixty unknowns.

Against those unknowns the document makes four kinds of statement.

**A store balances per material it holds.** What it opened with, plus what arrived, less what left,
is what it closes with.

```
opening + inflows - outflows - closing = 0
```

Across a run the opening is the previous period's closing, which is itself an unknown: a run of
periods is one system rather than a sequence of independent ones.

**A junction balances per material that passes through it.** Nothing is held and nothing is
transformed, so in equals out, material by material.

**A process balances mass over every material at once.** A press takes polymer and additive in and
puts mouldings, runners and purge out; those are different materials and the same mass.

**A locked recipe member keeps its proportion.** A member whose share of its side is metered states

```
sideParts * member - memberParts * side = 0
```

and nothing else does. A member that is not locked is read rather than set.

## What a closing is

A closing is the answer that satisfies every statement exactly and, among all such answers, moves
the readings least — each reading weighted by the reciprocal of the variance its source declares.
That is one linear system and one elimination:

```
[ W   At ] [ x ]   [ W m ]
[ A   0  ] [ l ] = [  b  ]
```

`W` holds the weights, `A` the statements, `m` what the sources say and `b` what the statements
stand against. A reading from a source at 2000 parts per million carries a hundred times the weight
of one at 20000, and that is the whole of why one reading moves further than another.

An unknown read by two sources that disagree is drawn to the mean of the two by their weights. An
unknown read by nobody is carried by the statements alone. The statements are first reduced to an
independent set: one that follows from the others is dropped, and one that contradicts them is a
defect in the document and is reported as such.

Every figure in a closing is an exact rational. Nothing is rounded: a figure becomes a count of
grams at the contract that emits it, and not before.

## What the statements reach

An unknown nobody read is **deduced** when no movement of it satisfies the statements with every
read unknown standing still, and **loose** when it is not. A run with a loose unknown is refused,
with the unknowns named: there is no answer to give and no sense in giving one.

A reading is **redundant** when its own unknown stays deduced with that reading taken away. Only a
redundant reading can be adjusted against anything: a reading nothing else reaches is the only
statement about its unknown there is, and a closing has nothing to weigh it against.

Deciding which readings are redundant takes one elimination per reading. `npm run observe` reports
the labels and the share; `--quick` reports the labels without that pass.

## An instrument or a loss

A closing that moves a reading a long way is reporting one of two things, and they call for
opposite actions.

The readings are ordered by how far each moved in units of its own deviation. Each in turn is taken
away and the run closed again. If the plant then settles — every remaining reading inside the
deviation its own source declares — that reading was the one out of step, and the instrument is what
to look at. If no single reading can be taken away to make it settle, the mass left the plant and
nothing on the floor saw it go.

A reading whose removal leaves an unknown loose cannot be put to the test at all, and is reported
that way rather than guessed at.

## The other direction

The same statements read the other way round answer what has to move for a stated quantity to leave.
Stock is held still, a demand is stated on what a process sends out of the plant, and the rest
follows.

With material fed back this is not an expansion of a tree. A press fed partly on its own ground
offcut consumes virgin material as a function of how much it consumes; the requirement is the
solution of the system, not a walk over it. On the shipped moulding document a gram of crate draws
**1.014537 g** of virgin polymer A and **0.023057 g** of additive, and loses **0.027711 g** — and
every one of those figures counts what comes back.

Because the statements are linear, the answer for a demand is the sum of the answers for each gram
of it. One product taken for a gram with the others standing at nothing is a plant the statements
still pin, and recombining those answers in the proportions of the demand gives the same flows as
solving the demand whole, by a different set of eliminations. `npm run require` compares the two.

## The gate

Every figure the engine publishes passes one checker, whatever produced it. It is written against
the statements of the document and knows nothing about how an answer was reached. It checks that
every statement holds exactly, that the boundary of each period accounts — what entered equals what
left as product, plus what left as loss, plus the movement of stock — and that no mass is below
zero, which the arithmetic permits and a plant does not.

## The figures

The primary figures are counters, not timings: **terms evaluated per unknown determined**, and
**eliminations per closing**. A counter is independent of the hardware and does not hide what a
timing rounds away. `npm run baseline` reports them across a range of plant sizes and run lengths:

```
lines  periods  unknowns  statements  readings  terms  per_unknown
    1        1        12           9        12   1551       129.25
    2        1        17          13        17   3891       228.88
    3        1        22          17        22   7677       348.95
    4        1        27          21        27  13213       489.37
    1        2        24          18        24   8748       364.50
    2        2        34          26        34  23067       678.44
    3        2        44          34        44  47247      1073.80
    4        2        54          42        54  83720      1550.37
```
