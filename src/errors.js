// The two failure kinds. A UsageError is a statement the caller could not have meant; a Refusal is
// a well-formed question the engine declines to answer, carrying the facts that made it decline.

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

export class Refusal {
  constructor(reason, facts) {
    this.reason = reason;
    this.facts = facts ?? {};
  }
}

export function refuse(reason, facts) {
  return new Refusal(reason, facts);
}

export function isRefusal(value) {
  return value instanceof Refusal;
}

/** Unwrap a result, throwing on a refusal. For call sites that treat one as a defect. */
export function expect(value) {
  if (isRefusal(value)) {
    throw new UsageError(`${value.reason}: ${JSON.stringify(value.facts)}`);
  }
  return value;
}
