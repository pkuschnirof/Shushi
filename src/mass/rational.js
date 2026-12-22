// Exact rational arithmetic over BigInt. Every value is kept as a reduced fraction with a positive
// denominator, so two equal values have equal components and a figure encodes to one string.

import { UsageError } from '../errors.js';

function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function rational(numerator, denominator = 1n) {
  let n = BigInt(numerator);
  let d = BigInt(denominator);
  if (d === 0n) throw new UsageError('a rational with a zero denominator');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  if (n === 0n) return Object.freeze({ n: 0n, d: 1n });
  const g = gcd(n, d);
  return Object.freeze({ n: n / g, d: d / g });
}

export const ZERO = rational(0n);
export const ONE = rational(1n);

export function fromInt(value) {
  return rational(BigInt(value));
}

export function add(a, b) {
  return rational(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function sub(a, b) {
  return rational(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function mul(a, b) {
  return rational(a.n * b.n, a.d * b.d);
}

export function div(a, b) {
  if (b.n === 0n) throw new UsageError('division of a rational by zero');
  return rational(a.n * b.d, a.d * b.n);
}

export function neg(a) {
  return rational(-a.n, a.d);
}

export function abs(a) {
  return a.n < 0n ? neg(a) : a;
}

export function isZero(a) {
  return a.n === 0n;
}

export function sign(a) {
  if (a.n > 0n) return 1;
  return a.n < 0n ? -1 : 0;
}

export function cmp(a, b) {
  const left = a.n * b.d;
  const right = b.n * a.d;
  if (left > right) return 1;
  return left < right ? -1 : 0;
}

export function equals(a, b) {
  return a.n === b.n && a.d === b.d;
}

export function sum(values) {
  let acc = ZERO;
  for (const value of values) acc = add(acc, value);
  return acc;
}

/** Nearest integer, halves away from zero. The only place a rational becomes a gram count. */
export function roundToInt(a) {
  const twice = a.n * 2n;
  const q = a.n / a.d;
  const r = a.n % a.d;
  if (r === 0n) return q;
  const doubled = (r < 0n ? -r : r) * 2n;
  const away = doubled >= a.d ? 1n : 0n;
  const step = twice < 0n ? -away : away;
  return q + step;
}

/** Decimal with a fixed number of places, truncated toward zero. For reports only. */
export function toDecimal(a, places = 3) {
  const scale = 10n ** BigInt(places);
  const scaled = (a.n * scale) / a.d;
  const negative = scaled < 0n;
  const digits = (negative ? -scaled : scaled).toString().padStart(places + 1, '0');
  const whole = digits.slice(0, digits.length - places);
  const fraction = places === 0 ? '' : `.${digits.slice(digits.length - places)}`;
  return `${negative ? '-' : ''}${whole}${fraction}`;
}

export function encode(a) {
  return a.d === 1n ? a.n.toString() : `${a.n}/${a.d}`;
}

export function decode(text) {
  const slash = text.indexOf('/');
  if (slash < 0) return rational(BigInt(text));
  return rational(BigInt(text.slice(0, slash)), BigInt(text.slice(slash + 1)));
}
