# Decisions

Each entry is a decision, the alternative, and what was given up. Written on the day the decision was
taken; nothing here is dated earlier than the code it describes.

## 2026-12-22 — Mass is an integer count of grams

Every reading, every opening stock and every emitted figure is a whole number of grams. A gram is
small enough for a plant that weighs in tonnes and large enough that no reading needs a fraction of
one.

The alternative was a decimal quantity with a declared scale. It was given up because the scale then
has to travel with every figure and be agreed between the document, the readings and whatever posts
the movements, and a mismatch there is silent.

**Given up:** anything measured in units other than mass. A plant that counts pieces states the mass
of a piece in its recipes and the engine never sees the count.

## 2026-12-22 — The answer is exact rational and is rounded only at the contract

The elimination runs in rationals over BigInt. Two answers to the same question are therefore equal
as bytes, and a closing can be compared to another route gram for gram rather than within a
tolerance.

The alternative was double precision. It was given up for one reason: the engine's whole purpose is
to decide whether a disagreement between a reading and a conservation law is real, and in floating
point a disagreement of a few parts per billion is indistinguishable from the arithmetic.

**Given up:** constant-cost arithmetic. An exact elimination carries numerators and denominators that
grow as it goes, and `npm run baseline` reports what that comes to as terms evaluated per unknown
determined.

## 2026-12-22 — Rounding is stated, not absorbed

The movements contract emits whole grams and states, per statement, the amount by which its own
figures then fail to balance.

The alternative was absorbing the rounding into a chosen stream at each node — its loss stream, or
its largest outflow. It was given up because the choice then has to be made somewhere, the remainder
moves to whichever stream was chosen, and a plant reading the movements has no way to tell a gram of
rounding from a gram of material. Stating it keeps the emitted document exactly consistent and keeps
the rounding visible.

**Given up:** a consumer that ignores the rounding entries is out by a gram or two per statement.

## 2026-12-22 — A loss is a declared stream, not a residue of the arithmetic

Material that leaves without becoming product leaves along a stream, to a node the document declares
to be a loss.

The alternative was a free variable at each node that absorbs whatever does not balance. It was given
up because it makes every system satisfiable and every closing meaningless: with a slack term at each
node there is nothing a reading can contradict, no breach to detect and nothing to attribute. Making
the loss a stream is what lets the engine say which machine lost it and as what.

**Given up:** a plant that has not thought about where its loss goes cannot be written down. It has
to declare the skip before it can close.

## 2026-12-22 — Conservation is on mass at a process and on material at a store

A process transforms, so only the total holds across it. A store and a junction do not transform, so
each material holds across them separately.

The alternative was conserving every material everywhere, which is false at any machine, or
conserving only mass everywhere, which loses the composition at a store and lets ground material
balance against virgin.

## 2026-12-22 — A recipe member is either metered or read, and says which

A locked member states its proportion against its whole side. An unlocked member states nothing
beyond the balance of mass.

The alternative was imposing every proportion the recipe names. It was given up because a recipe is
a nominal statement and a plant does not hold it: imposing the nominal blend turns every real
deviation into a contradiction and the closing refuses a plant that is working perfectly well. The
distinction is physical — a gravimetric feeder meters its share and a hopper does not — and the
document states which is which.

**Given up:** a document that locks nothing has only mass balances to go on, and needs more readings
before the statements reach every unknown.

## 2026-12-22 — A run of periods is one system

The stock a period closes with is the stock the next one opens with, and both are unknowns of the
same elimination.

The alternative was closing periods one at a time and carrying the answer forward. It was given up
because a reading taken in the second period then cannot inform the first, and in a plant where the
count happens weekly and the readings happen daily that is most of the information there is.

**Given up:** the cost of a closing grows with the length of the run as well as with the size of the
plant.

## 2026-12-22 — A reading's weight comes from one declared figure

A source declares a relative tolerance in parts per million, and the deviation it attributes to a
reading is that share of the reading. The weight is the reciprocal of the square of that deviation.

A reading near zero would otherwise have a deviation near zero and infinite weight, so the deviation
is taken against at least a kilogram.

The alternative was a declared absolute deviation per source. It was given up because an instrument's
error is proportional to what it is reading over most of its range, and a single relative figure is
what a calibration certificate actually states.

## 2026-12-22 — The engine refuses rather than answers where the statements do not reach

A run with an unknown no reading reaches and no statement determines is refused, with those unknowns
named.

The alternative was answering with the least-norm solution, which exists and is unique. It was given
up because it is an answer about a quantity nothing in the plant observed, and it would be posted to
stock as though it were measured.

## 2026-12-22 — Two routes to a closing, each in its own regime

`verify/cramer.js` solves by determinants, expanding along a row, sharing nothing with the
elimination. `verify/projection.js` solves in closed form, inverting a matrix of the order of the
statements rather than of the unknowns.

Neither replaces the elimination. Determinants cost a factorial in the order of the system and are
taken on small plants and cut-downs of large ones; the projection needs every unknown to carry a
weight and is taken where the plant is read in full, which is a real regime and the one a newly
instrumented line is in. `npm run conform` takes whichever applies and compares on the exact values.

**Given up:** a plant large enough to be past the order of the expansion and read sparsely enough to
leave an unknown weightless is held by the gate rather than by a second route.

## 2026-12-22 — The order of a document decides the order of everything

Unknowns are built in document order, statements in document order, readings in a canonical order
that does not depend on the order they arrived in. Two registers holding the same readings encode to
the same string and close to the same answer.

The alternative was leaving the order to whatever the caller did. It was given up because the
elimination's pivot choice follows the row order, and an answer that depends on the order readings
arrived in is not reproducible from the document.
