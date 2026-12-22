// Telling an instrument apart from a loss.
//
// A closing that has to move a reading a long way is reporting one of two things, and they call for
// opposite actions: either that reading is wrong, or the mass really did leave and nothing on the
// floor saw it go. The two are separated by taking each suspect reading away and closing again. If
// the plant then settles inside the allowance every source declares, the reading was the odd one
// out. If no single reading can be taken away to make it settle, the mass left.

import { isRefusal } from '../errors.js';
import { abs, cmp, toDecimal } from '../mass/rational.js';
import { ledger } from '../mass/matrix.js';
import { standardisedFor, withinToleranceFor } from '../measure/source.js';
import { closeRun } from './solve.js';

/** Every reading of a closing, ordered by how far it had to move in units of its own deviation. */
export function ranked(system, closing) {
  const document = system.document;
  return Object.freeze(
    [...closing.adjustments]
      .map((entry) =>
        Object.freeze({
          ...entry,
          standardised: standardisedFor(
            document,
            entry.observation.source,
            entry.observation.grams,
            entry.adjustment,
          ),
          within: withinToleranceFor(
            document,
            entry.observation.source,
            entry.observation.grams,
            entry.adjustment,
          ),
        }),
      )
      .sort(
        (a, b) =>
          cmp(abs(b.standardised), abs(a.standardised)) ||
          a.variable.localeCompare(b.variable) ||
          a.observation.source.localeCompare(b.observation.source),
      ),
  );
}

/** Whether every reading of a closing sits inside the deviation its own source declares. */
export function settles(system, closing) {
  return ranked(system, closing).every((entry) => entry.within);
}

/**
 * Put the readings to the test, worst first, and return what each one turns out to be. A closing
 * every reading of which already sits inside the deviation of its source has nothing to localise and
 * none are tested. `depth` bounds how many are tested; the rest are reported untested, in the order
 * they would be reached.
 */
export function localise(system, register, closing, { depth = 5, book = ledger() } = {}) {
  const order = ranked(system, closing);
  const verdicts = [];
  let culprit = null;
  const already = settles(system, closing);
  for (let position = 0; position < order.length; position += 1) {
    const entry = order[position];
    if (already || position >= depth || culprit !== null) {
      verdicts.push(
        Object.freeze({
          variable: entry.variable,
          source: entry.observation.source,
          standardised: entry.standardised,
          verdict: 'untested',
        }),
      );
      continue;
    }
    const without = register.without(entry.observation);
    const again = closeRun(system, without, { book });
    if (isRefusal(again)) {
      verdicts.push(
        Object.freeze({
          variable: entry.variable,
          source: entry.observation.source,
          standardised: entry.standardised,
          verdict: 'only-reading',
          reason: again.reason,
        }),
      );
      continue;
    }
    const settled = settles(system, again);
    verdicts.push(
      Object.freeze({
        variable: entry.variable,
        source: entry.observation.source,
        standardised: entry.standardised,
        verdict: settled ? 'instrument' : 'carried',
      }),
    );
    if (settled) culprit = entry;
  }
  return Object.freeze({
    verdicts: Object.freeze(verdicts),
    culprit:
      culprit === null
        ? null
        : Object.freeze({
            variable: culprit.variable,
            source: culprit.observation.source,
            reading: culprit.observation.grams,
            standardised: toDecimal(culprit.standardised, 3),
          }),
    settled: settles(system, closing),
    tested: verdicts.filter((entry) => entry.verdict !== 'untested').length,
    book,
  });
}

/** The one line a closing report prints about where it stands. */
export function verdictOf(outcome) {
  if (outcome.settled) return 'every reading sits inside the deviation its source declares';
  if (outcome.culprit !== null) {
    return `${outcome.culprit.source} reading ${outcome.culprit.variable} is the one reading out of step`;
  }
  return 'no single reading accounts for the gap: the mass left the plant unseen';
}
