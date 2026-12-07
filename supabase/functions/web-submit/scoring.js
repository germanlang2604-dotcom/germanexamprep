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

/**
 * Keeps only known item ids: a key (a/b/c, r/f; at most 2 characters,
 * lower case) or, for the ids in [freeIds], a short free text (at most
 * FREE_TEXT_MAX characters, as written).
 */
export function cleanAnswers(answers, itemIds, freeIds = new Set()) {
  const out = {};
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return out;
  for (const id of itemIds) {
    const v = answers[id];
    if (typeof v !== 'string' || v.trim().length === 0) continue;
    if (freeIds.has(id)) {
      if (v.length <= FREE_TEXT_MAX) out[id] = v;
    } else if (v.length <= 2) {
      out[id] = v.toLowerCase();
    }
  }
  return out;
}

// ---------------------------------------------------------------- free text
// Short written answers (e.g. Goethe C1 Hören Teil 1 "Notizen", telc A2
// forms). Copied from the mobile app (almanca-sinav-app):
// - lib/models/exam_model_goethe_a1.dart: goetheA1Normalize,
//   goetheA1NormalizeZahl, GoetheA1FormularFeld.akzeptiert;
// - lib/providers/exam_provider.dart: _smartMatch (telc A1/A2 gaps).
// The solution of such an item is a list of accepted answers, or
// { accept: [...], match: 'goethe' | 'telc' } (default 'goethe').

export const FREE_TEXT_MAX = 100;

/** Item ids whose solution is a free text (list of accepted answers). */
export function freeTextIds(solutions) {
  return new Set(Object.entries(solutions?.answers ?? {}).filter(([, v]) => typeof v !== 'string').map(([id]) => id));
}

/** trim + lower case + single spaces + no punctuation at the end (goetheA1Normalize). */
export function normalizeAnswer(s) {
  return String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[\s.,;:!?]+$/u, '');
}

// Number words → digits (_goetheA1Zahlwort): "3" and "drei" are the same.
const ZAHLWORT = {
  null: '0', eins: '1', ein: '1', eine: '1', zwei: '2', drei: '3', vier: '4', funf: '5', 'fünf': '5', sechs: '6',
  sieben: '7', acht: '8', neun: '9', zehn: '10', elf: '11', zwolf: '12', 'zwölf': '12',
};

/** normalizeAnswer + every number word as digits (goetheA1NormalizeZahl). */
export function normalizeZahl(s) {
  const n = normalizeAnswer(s);
  if (!n) return n;
  return n.split(' ').map((w) => ZAHLWORT[w] ?? w).join(' ');
}

/** GoetheA1FormularFeld.akzeptiert: one of the accepted answers; an empty answer is always wrong. */
export function akzeptiert(given, accepted) {
  const g = normalizeZahl(given);
  if (!g) return false;
  return (accepted ?? []).some((a) => normalizeZahl(a) === g);
}

const PREFIXES = [
  'auf der ', 'auf dem ', 'in der ', 'in dem ', 'in die ', 'in den ',
  'vor der ', 'vor dem ', 'an der ', 'an dem ', 'nächste woche ',
  'am ', 'im ', 'in ', 'an ', 'auf ', 'vor ', 'zum ', 'zur ', 'ins ',
  'um ', 'bis ', 'ab ', 'einen ', 'eine ', 'ein ', 'der ', 'die ', 'das ',
];

/**
 * _smartMatch (telc A1/A2 gaps): case and spaces, digits without spaces
 * ("47 21 93" = "472193"), € = euro, leading prepositions/articles, and one
 * containing the other. Unlike the mobile app an empty answer is wrong (there
 * "" was contained in every answer).
 */
export function smartMatch(given, correct) {
  const g = String(given ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const c = String(correct ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!g || !c) return false;
  if (g === c) return true;
  if (g.replaceAll(' ', '') === c.replaceAll(' ', '')) return true;
  const gN = g.replaceAll('€', 'euro').replaceAll('  ', ' ');
  const cN = c.replaceAll('€', 'euro').replaceAll('  ', ' ');
  if (gN === cN) return true;
  if (gN.replaceAll(' ', '') === cN.replaceAll(' ', '')) return true;
  let gS = g;
  let cS = c;
  for (const p of PREFIXES) {
    if (gS.startsWith(p)) gS = gS.substring(p.length);
    if (cS.startsWith(p)) cS = cS.substring(p.length);
  }
  if (gS === cS) return true;
  if (gS.replaceAll(' ', '') === cS.replaceAll(' ', '')) return true;
  if (g.includes(c) || c.includes(g)) return true;
  if (gS && cS && (gS.includes(cS) || cS.includes(gS))) return true;
  return false;
}

/**
 * A free-text answer against its solution. 'goethe' (default): akzeptiert,
 * plus digits without spaces (phone numbers) and € = euro; 'telc': smartMatch
 * against each accepted answer.
 */
export function matchFreeText(given, solution) {
  const accepted = Array.isArray(solution) ? solution : (solution?.accept ?? []);
  const mode = Array.isArray(solution) ? 'goethe' : (solution?.match ?? 'goethe');
  if (mode === 'telc') return accepted.some((a) => smartMatch(given, a));
  if (akzeptiert(given, accepted)) return true;
  const squash = (x) => normalizeZahl(x).replaceAll('€', 'euro').replace(/\s+/g, '');
  const g = squash(given);
  return g.length > 0 && accepted.some((a) => squash(a) === g);
}

/**
 * Scores a Lesen or Hören attempt (30 items, the same conversion table). The result holds the score and the number of
 * right answers per Teil only: never the right answers or the evidence
 * (as in the real exam, the result shows no solutions).
 * @param {{answers: object, solutions: {answers: object, teilOf: object}}} p
 */
export function scoreLesen({ answers, solutions }) {
  const ids = Object.keys(solutions.answers).sort((a, b) => Number(a) - Number(b));
  const free = freeTextIds(solutions);
  const given = cleanAnswers(answers, ids, free);
  const parts = new Map();
  let raw = 0;
  for (const id of ids) {
    const teil = Number(solutions.teilOf?.[id] ?? 0);
    const sol = solutions.answers[id];
    const ok = free.has(id) ? given[id] !== undefined && matchFreeText(given[id], sol) : given[id] === sol;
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
