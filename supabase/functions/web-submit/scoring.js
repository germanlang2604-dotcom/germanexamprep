// Scoring for web-submit. Plain JavaScript so Deno (the Edge Function) and
// Node (the tests) run the same code.

// Goethe B2 Lesen: raw points (0–30) -> points out of 100.
export const LESEN_TABLE = [0, 3, 7, 10, 13, 17, 20, 23, 27, 30, 33, 37, 40, 43, 47, 50,
  53, 57, 60, 63, 67, 70, 73, 77, 80, 83, 87, 90, 93, 97, 100];
export const PASS_MARK = 60;
export const GRACE_MINUTES = 2;

export function predicate(score) {
  if (score >= 90) return 'sehr gut';
  if (score >= 80) return 'gut';
  if (score >= 70) return 'befriedigend';
  if (score >= 60) return 'ausreichend';
  return 'nicht bestanden';
}

/** True when the attempt is past its time plus the grace period. */
export function isOverdue(startedAt, durationMinutes, now = new Date(), graceMinutes = GRACE_MINUTES) {
  const end = new Date(startedAt).getTime() + (durationMinutes + graceMinutes) * 60_000;
  return now.getTime() > end;
}

/**
 * Hören: answers of finished Teile (before the attempt's current Teil) are
 * taken from the saved attempt, never from the request.
 */
export function keepFinishedTeile(answers, saved, itemTeil, teil) {
  const out = { ...answers };
  for (const [id, t] of Object.entries(itemTeil ?? {})) {
    if (Number(t) < teil) {
      if (saved[id] === undefined) delete out[id];
      else out[id] = saved[id];
    }
  }
  return out;
}

/** Keeps only known item ids with a short string value. */
export function cleanAnswers(answers, itemIds) {
  const out = {};
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return out;
  for (const id of itemIds) {
    const v = answers[id];
    if (typeof v === 'string' && v.length > 0 && v.length <= 2) out[id] = v.toLowerCase();
  }
  return out;
}

/**
 * Scores a Lesen or Hören attempt (30 items, the same conversion table). The result holds the score and the number of
 * right answers per Teil only: never the right answers or the evidence
 * (as in the real exam, the result shows no solutions).
 * @param {{answers: object, solutions: {answers: object, teilOf: object}}} p
 */
export function scoreLesen({ answers, solutions }) {
  const ids = Object.keys(solutions.answers).sort((a, b) => Number(a) - Number(b));
  const given = cleanAnswers(answers, ids);
  const parts = new Map();
  let raw = 0;
  for (const id of ids) {
    const teil = Number(solutions.teilOf?.[id] ?? 0);
    const ok = given[id] === solutions.answers[id];
    const p = parts.get(teil) ?? { teil, correct: 0, total: 0 };
    p.total += 1;
    if (ok) { p.correct += 1; raw += 1; }
    parts.set(teil, p);
  }
  const max = ids.length;
  const score = max === 30 ? LESEN_TABLE[raw] : Math.round((raw / max) * 100);
  return {
    answers: given,
    raw,
    score,
    criteria: {
      parts: [...parts.values()].sort((a, b) => a.teil - b.teil),
      raw, maxRaw: max, passMark: PASS_MARK,
      passed: score >= PASS_MARK, predicate: predicate(score),
    },
  };
}
