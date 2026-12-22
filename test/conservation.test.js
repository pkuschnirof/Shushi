import test from 'node:test';
import assert from 'node:assert/strict';
import { gate, describeGate, statementResiduals, negatives } from '../src/verify/conservation.js';
import { closeByDeterminants, compare as compareDeterminants, kktOf, ORDER_LIMIT } from '../src/verify/cramer.js';
import { closeByProjection, compare as compareProjection, applies } from '../src/verify/projection.js';
import { closeRun } from '../src/system/solve.js';
import { buildSystem } from '../src/system/build.js';
import { runOf } from '../src/period/sequence.js';
import { accountOf, stockMovement } from '../src/attribute/account.js';
import { lossesIn, byNode, byClass, yieldOf, yields, lossStreams } from '../src/attribute/loss.js';
import { isRefusal } from '../src/errors.js';
import { ZERO, fromInt, equals, neg, toDecimal } from '../src/mass/rational.js';
import { ledger } from '../src/mass/matrix.js';
import { line, loop, registerOf } from './_fixture.js';

const readings = [
  ['s1', 'weighbridge', 'p1', 1000000],
  ['s2', 'weighbridge', 'p1', 1000000],
  ['s3', 'weighbridge', 'p1', 980000],
  ['s4', 'weighbridge', 'p1', 20000],
];

function closedLine() {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, readings, [['silo', 'resin', 'hopper-cell', 'p1', 40000000]]);
  const closing = closeRun(system, register);
  assert.ok(!isRefusal(closing));
  return { document, system, register, closing };
}

test('a closing passes the gate', () => {
  const { system, closing } = closedLine();
  const outcome = gate(system, closing.values);
  assert.ok(outcome.passes);
  assert.deepEqual(outcome.broken, []);
  assert.deepEqual(outcome.negative, []);
  assert.deepEqual(outcome.unaccounted, []);
  assert.match(describeGate(outcome), /statements hold/);
});

test('the gate reads the statements from the document rather than from the answer', () => {
  const { system, closing } = closedLine();
  const tampered = new Map(closing.values);
  tampered.set('stream:s3@p1', fromInt(900000));
  const outcome = gate(system, tampered);
  assert.ok(!outcome.passes);
  assert.ok(outcome.broken.length > 0);
  assert.match(describeGate(outcome), /statements broken/);
});

test('the gate refuses mass below zero', () => {
  const { system, closing } = closedLine();
  const tampered = new Map(closing.values);
  tampered.set('stock:silo/resin@p1', fromInt(-1));
  const found = negatives(system, tampered);
  assert.equal(found.length, 1);
  assert.equal(found[0].variable, 'stock:silo/resin@p1');
});

test('every statement of a closing leaves nothing over', () => {
  const { system, closing } = closedLine();
  for (const entry of statementResiduals(system, closing.values)) {
    assert.ok(equals(entry.residual, ZERO), entry.statement);
  }
});

test('the boundary of a period accounts for every gram', () => {
  const { document, system, closing } = closedLine();
  const account = accountOf(document, system, closing, 'p1');
  assert.ok(account.holds);
  assert.ok(equals(account.entered, fromInt(1000000)));
  assert.ok(equals(account.shipped, fromInt(980000)));
  assert.ok(equals(account.lost, fromInt(20000)));
  assert.ok(equals(account.held, ZERO));
  assert.ok(equals(account.balance, ZERO));
});

test('stock movement is the closing figure against the opening one', () => {
  const { document, system, closing } = closedLine();
  const movement = stockMovement(document, system, closing, 'p1');
  assert.equal(movement.length, 1);
  assert.ok(equals(movement[0].opening, fromInt(40000000)));
  assert.ok(equals(movement[0].movement, ZERO));
});

test('a loss is attributed to the node it left and the class it left as', () => {
  const { document, closing } = closedLine();
  assert.deepEqual(lossStreams(document).map((stream) => stream.id), ['s4']);
  const losses = lossesIn(document, closing, 'p1');
  assert.equal(losses.length, 1);
  assert.equal(losses[0].node, 'press');
  assert.equal(losses[0].class, 'residue');
  const nodes = byNode(document, closing, 'p1');
  assert.equal(nodes[0].node, 'press');
  assert.equal(nodes[0].share, '0.020000');
  assert.deepEqual(byClass(document, closing, 'p1').map((entry) => entry.class), ['residue']);
});

test('what a process kept of what it took is a ratio of masses and nothing else', () => {
  const { document, closing } = closedLine();
  const kept = yieldOf(document, closing, 'press', 'p1');
  assert.ok(equals(kept.taken, fromInt(1000000)));
  assert.ok(equals(kept.kept, fromInt(980000)));
  assert.ok(equals(kept.lost, fromInt(20000)));
  assert.equal(toDecimal(kept.ratio, 3), '0.980');
  assert.equal(yields(document, closing, 'p1').length, 1);
});

test('determinants and elimination answer the same closing', () => {
  const { system, register, closing } = closedLine();
  const outcome = compareDeterminants(system, register, closing, { limit: ORDER_LIMIT });
  assert.ok(outcome.taken, outcome.reason);
  assert.equal(outcome.disagreements.length, 0);
  assert.equal(outcome.compared, system.variables.count);
});

test('a system past the order the long route is taken at is refused rather than run', () => {
  const document = loop();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, [['s1', 'weighbridge', 'p1', 940000]]);
  const outcome = closeByDeterminants(system, register, { limit: 6 });
  assert.ok(isRefusal(outcome));
  assert.equal(outcome.reason, 'the system is past the order this route is taken at');
  assert.ok(outcome.facts.order > 6);
});

test('the square system the long route expands is symmetric in its statements', () => {
  const { system, register } = closedLine();
  const { square, width, rank } = kktOf(system, register, ledger());
  for (let row = 0; row < rank; row += 1) {
    for (let column = 0; column < width; column += 1) {
      assert.ok(equals(square.rows[width + row][column], square.rows[column][width + row]));
    }
  }
});

test('projection and elimination answer the same closing where every unknown is read', () => {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, readings, [['silo', 'resin', 'hopper-cell', 'p1', 40000000]]);
  assert.ok(applies(system, register));
  const closing = closeRun(system, register);
  const outcome = compareProjection(system, register, closing);
  assert.ok(outcome.taken, outcome.reason);
  assert.equal(outcome.disagreements.length, 0);
});

test('projection is refused where an unknown is unread', () => {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const register = registerOf(document, [['s1', 'weighbridge', 'p1', 1000000]], [
    ['silo', 'resin', 'hopper-cell', 'p1', 40000000],
  ]);
  assert.ok(!applies(system, register));
  const outcome = closeByProjection(system, register);
  assert.ok(isRefusal(outcome));
  assert.equal(outcome.facts.unreadCount, 3);
});

test('a document that contradicts itself is reported rather than solved', () => {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const broken = {
    ...system,
    constraints: {
      ...system.constraints,
      rows: [...system.constraints.rows, system.constraints.rows[0].map((value) => value)],
    },
    constants: [...system.constants, neg(system.constants[0])],
    equations: [...system.equations, { ...system.equations[0], tag: 'store:silo/resin@p1 again' }],
  };
  broken.constraints.height = broken.constraints.rows.length;
  const register = registerOf(document, readings);
  const closing = closeRun(broken, register);
  assert.ok(isRefusal(closing));
  assert.equal(closing.reason, 'the statements of the document cannot all hold');
});
