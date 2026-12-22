import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystem, describeSystem } from '../src/system/build.js';
import { variablesOf, parseVariable, streamVariable, stockVariable, describeVariable } from '../src/system/variable.js';
import { runOf } from '../src/period/sequence.js';
import { UsageError } from '../src/errors.js';
import { ZERO, fromInt, equals, neg, ONE } from '../src/mass/rational.js';
import { line, loop } from './_fixture.js';

function coefficient(system, tag, variable) {
  const row = system.equations.findIndex((equation) => equation.tag === tag);
  assert.ok(row >= 0, `no statement named ${tag}`);
  return system.constraints.rows[row][system.variables.positionOf(variable)];
}

function constant(system, tag) {
  const row = system.equations.findIndex((equation) => equation.tag === tag);
  return system.constants[row];
}

test('the unknowns are one per stream and one per holding, per period', () => {
  const document = loop();
  const variables = variablesOf(document, runOf(document, { count: 2 }));
  assert.equal(variables.count, (9 + 2) * 2);
  assert.equal(variables.at(0), 'stream:s1@p1');
  assert.ok(variables.has('stock:bin/regrind@p2'));
  assert.throws(() => variables.positionOf('stream:s1@p9'), UsageError);
});

test('a variable parses back into what it names', () => {
  assert.deepEqual(parseVariable(streamVariable('s1', 'p1')), {
    kind: 'stream',
    stream: 's1',
    node: null,
    material: null,
    period: 'p1',
  });
  assert.deepEqual(parseVariable(stockVariable('silo', 'resin', 'p2')), {
    kind: 'stock',
    stream: null,
    node: 'silo',
    material: 'resin',
    period: 'p2',
  });
  assert.throws(() => parseVariable('nonsense'), UsageError);
  assert.throws(() => parseVariable('colour:red@p1'), UsageError);
});

test('a store states one balance per material it holds', () => {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  assert.ok(equals(coefficient(system, 'store:silo/resin@p1', 'stream:s1@p1'), ONE));
  assert.ok(equals(coefficient(system, 'store:silo/resin@p1', 'stream:s2@p1'), neg(ONE)));
  assert.ok(equals(coefficient(system, 'store:silo/resin@p1', 'stock:silo/resin@p1'), neg(ONE)));
  assert.ok(equals(constant(system, 'store:silo/resin@p1'), fromInt(-40000000)));
});

test('the stock a period closes with is the stock the next period opens with', () => {
  const document = line();
  const system = buildSystem(document, runOf(document, { count: 2 }));
  assert.ok(equals(coefficient(system, 'store:silo/resin@p2', 'stock:silo/resin@p1'), ONE));
  assert.ok(equals(coefficient(system, 'store:silo/resin@p2', 'stock:silo/resin@p2'), neg(ONE)));
  assert.ok(equals(constant(system, 'store:silo/resin@p2'), ZERO));
});

test('a process states the balance of mass over every material at once', () => {
  const document = loop();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  for (const inbound of ['stream:s2@p1', 'stream:s3@p1']) {
    assert.ok(equals(coefficient(system, 'process:press@p1', inbound), ONE));
  }
  for (const outbound of ['stream:s4@p1', 'stream:s5@p1', 'stream:s6@p1']) {
    assert.ok(equals(coefficient(system, 'process:press@p1', outbound), neg(ONE)));
  }
  assert.ok(equals(constant(system, 'process:press@p1'), ZERO));
});

test('a locked member states its parts against the parts of its whole side', () => {
  const document = loop();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  const tag = 'proportion:press/in/resin@p1';
  assert.ok(equals(coefficient(system, tag, 'stream:s2@p1'), fromInt(1000 - 940)));
  assert.ok(equals(coefficient(system, tag, 'stream:s3@p1'), fromInt(-940)));
});

test('nothing is stated at a source or a sink', () => {
  const document = loop();
  const system = buildSystem(document, runOf(document, { count: 1 }));
  for (const equation of system.equations) {
    assert.ok(!['intake', 'goods', 'sale', 'skip'].includes(equation.node));
  }
});

test('the system reports what it is made of', () => {
  const document = loop();
  const shape = describeSystem(buildSystem(document, runOf(document, { count: 2 })));
  assert.equal(shape.unknowns, 22);
  assert.equal(shape.periods, 2);
  assert.equal(shape.store, 4);
  assert.equal(shape.process, 4);
  assert.equal(shape.proportion, 8);
  assert.equal(shape.statements, 16);
});

test('a label for a variable names what it stands for', () => {
  const document = loop();
  assert.equal(describeVariable(document, 'stream:s2@p1'), 'silo to press, resin');
  assert.equal(describeVariable(document, 'stock:bin/regrind@p1'), 'bin holding regrind');
});

test('every statement of a run is stated once per period', () => {
  const document = loop();
  const one = buildSystem(document, runOf(document, { count: 1 }));
  const two = buildSystem(document, runOf(document, { count: 2 }));
  assert.equal(two.equations.length, one.equations.length * 2);
});
