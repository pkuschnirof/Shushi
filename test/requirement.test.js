import test from 'node:test';
import assert from 'node:assert/strict';
import { requirementFor, requirementStatements, boundaryOf } from '../src/forward/requirement.js';
import { unitRequirement, combinedRequirement, agree, intensityOf } from '../src/forward/expand.js';
import { isRefusal, UsageError } from '../src/errors.js';
import { ZERO, fromInt, equals, add, mul, div, toDecimal } from '../src/mass/rational.js';
import { line, loop, loopRaw } from './_fixture.js';
import { buildDocument } from '../src/plant/document.js';
import { productStreams } from '../src/plant/topology.js';

test('a requirement on a line answers what has to enter', () => {
  const document = line();
  const solved = requirementFor(document, { s3: 980000 });
  assert.ok(!isRefusal(solved));
  assert.ok(equals(solved.flows.get('s1'), fromInt(1000000)));
  assert.ok(equals(solved.flows.get('s4'), fromInt(20000)));
});

test('material fed back makes the answer a fixed point rather than an expansion', () => {
  const document = loop();
  const solved = requirementFor(document, { s4: 880000 });
  assert.ok(!isRefusal(solved));
  assert.ok(equals(solved.flows.get('s1'), fromInt(940000)), 'virgin resin');
  assert.ok(equals(solved.flows.get('s3'), fromInt(60000)), 'ground material into the press');
  assert.ok(equals(solved.flows.get('s7'), fromInt(98500)), 'ground material out of the grinder');
  assert.ok(equals(solved.flows.get('s9'), fromInt(38500)), 'the surplus that leaves as material');
});

test('what enters and what leaves a requirement balance to the gram', () => {
  const document = loop();
  const solved = requirementFor(document, { s4: 880000 });
  const edge = boundaryOf(document, solved);
  const entering = edge.entering.reduce((acc, entry) => add(acc, entry.mass), ZERO);
  const leaving = edge.leaving.reduce((acc, entry) => add(acc, entry.mass), ZERO);
  assert.ok(equals(entering, leaving));
});

test('the statements a requirement is solved against hold the stock still', () => {
  const built = requirementStatements(loop());
  const store = built.rows.find((row) => row.tag === 'store:silo/resin');
  assert.ok(store !== undefined);
  assert.ok(equals(store.constant, ZERO));
  assert.equal(built.width, 9);
});

test('a demand on no stream is refused', () => {
  assert.throws(() => requirementFor(loop(), { nothing: 1 }), UsageError);
  assert.throws(() => requirementFor(loop(), { s4: -1 }), UsageError);
});

test('a demand that does not pin every stream is refused, and says which', () => {
  const raw = loopRaw();
  raw.recipes[0].inputs[0].locked = false;
  const document = buildDocument(raw);
  const solved = requirementFor(document, { s4: 880000 });
  assert.ok(isRefusal(solved));
  assert.equal(solved.reason, 'the demand does not pin every stream');
  assert.ok(solved.facts.loose.length > 0);
});

test('a per-gram answer scales to the whole demand', () => {
  const document = loop();
  const unit = unitRequirement(document, 's4');
  assert.ok(!isRefusal(unit));
  const whole = requirementFor(document, { s4: 880000 });
  for (const stream of document.streams) {
    assert.ok(
      equals(mul(unit.perGram.get(stream.id), fromInt(880000)), whole.flows.get(stream.id)),
      stream.id,
    );
  }
});

test('the two routes to a requirement agree stream by stream', () => {
  for (const document of [line(), loop()]) {
    const target = productStreams(document)[0];
    const demand = { [target.id]: 1234567 };
    const both = agree(document, demand);
    assert.equal(both.disagreements.length, 0);
    assert.equal(both.compared, document.streams.length);
  }
});

test('combining the per-gram answers gives the same flows as solving the demand whole', () => {
  const document = loop();
  const demand = { s4: 500000 };
  const combined = combinedRequirement(document, demand);
  const whole = requirementFor(document, demand);
  for (const stream of document.streams) {
    assert.ok(equals(combined.flows.get(stream.id), whole.flows.get(stream.id)), stream.id);
  }
});

test('the figure a quotation is built on counts what comes back', () => {
  const document = loop();
  const intensity = intensityOf(document, 's4');
  assert.ok(!isRefusal(intensity));
  const resin = intensity.entering.find((entry) => entry.material === 'resin');
  assert.equal(toDecimal(resin.perGram, 6), '1.068181');
  assert.ok(equals(resin.perGram, div(fromInt(940), fromInt(880))));
});

test('a per-gram answer takes one product with the others standing at nothing', () => {
  const document = loop();
  const unit = unitRequirement(document, 's4');
  assert.ok(!isRefusal(unit));
  assert.ok(equals(unit.perGram.get('s4'), fromInt(1)));
});
