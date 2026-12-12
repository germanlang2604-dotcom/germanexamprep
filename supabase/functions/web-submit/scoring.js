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
 * Keeps only known item ids: a key (a/b/c, r/f; at most 2 characters,
 * lower case) or, for the ids in [freeIds], a short free text (at most
 * FREE_TEXT_MAX characters, as written).
 */
export function cleanAnswers(answers, itemIds, freeIds = new Set(), longIds = new Set()) {
  const out = {};
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return out;
  for (const id of itemIds) {
    const v = answers[id];
    if (typeof v !== 'string' || v.trim().length === 0) continue;
    if (freeIds.has(id)) {
      if (v.length <= (longIds.has(id) ? NOTES_MAX : FREE_TEXT_MAX)) out[id] = v;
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
/** telc C1 Hören Teil 3: notes may be a little longer. */
export const NOTES_MAX = 160;

/** Item ids whose solution is a telc C1 note (scored 2/1/0, see notes.js). */
export function notesIds(solutions) {
  return new Set(Object.entries(solutions?.answers ?? {}).filter(([, v]) => v && typeof v === 'object' && v.notes === true).map(([id]) => id));
}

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
export function scoreLesen({ answers, solutions, notePoints = {} }) {
  const ids = Object.keys(solutions.answers).sort((a, b) => Number(a) - Number(b));
  const free = freeTextIds(solutions);
  const notes = notesIds(solutions);
  const given = cleanAnswers(answers, ids, free, notes);
  // telc C1 notes: 0/1/2 points (notes.js); right when they get full points.
  const noteOk = (id) => Number(notePoints[id] ?? 0) >= 2;
  const parts = new Map();
  let raw = 0;
  for (const id of ids) {
    const teil = Number(solutions.teilOf?.[id] ?? 0);
    const sol = solutions.answers[id];
    const ok = notes.has(id) ? noteOk(id) : free.has(id) ? given[id] !== undefined && matchFreeText(given[id], sol) : given[id] === sol;
    const p = parts.get(teil) ?? { teil, correct: 0, total: 0 };
    p.total += 1;
    if (ok) { p.correct += 1; raw += 1; }
    parts.set(teil, p);
  }
  // telc: every item has its own points (solutions.weights); the module's
  // score is the sum of the points of the right answers, out of maxPoints.
  // There is no pass mark per module: telc passes the written exam as a
  // whole (telcB2Result).
  if (solutions.weights) {
    let points = 0;
    for (const p of parts.values()) p.points = 0;
    for (const id of ids) {
      const sol = solutions.answers[id];
      const w = Number(solutions.weights[id] ?? 0);
      const p = parts.get(Number(solutions.teilOf?.[id] ?? 0));
      p.maxPoints = (p.maxPoints ?? 0) + w;
      if (notes.has(id)) {
        // 2/1/0 points, as a share of the item's weight (weight 2: the points themselves).
        const got = (Math.max(0, Math.min(2, Number(notePoints[id] ?? 0))) / 2) * w;
        points += got; p.points += got;
        continue;
      }
      const ok = free.has(id) ? given[id] !== undefined && matchFreeText(given[id], sol) : given[id] === sol;
      if (ok) { points += w; p.points += w; }
    }
    const maxPoints = Number(solutions.maxPoints ?? Object.values(solutions.weights).reduce((a, b) => a + Number(b), 0));
    return {
      answers: given,
      raw,
      score: points,
      criteria: {
        parts: [...parts.values()].sort((a, b) => a.teil - b.teil),
        raw, maxRaw: ids.length, points, maxPoints, weighted: true,
      },
    };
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

// ------------------------------------------------------------ telc Deutsch B2
// Written exam: Leseverstehen 75 + Sprachbausteine 30 + Hörverstehen 75 +
// Schriftlicher Ausdruck 45 = 225, passed from 135 (60 %); oral exam 75,
// passed from 45 (60 %). Both parts must be passed. Grade from the total
// (300): 270–300 sehr gut, 240–269.5 gut, 210–239.5 befriedigend,
// 180–209.5 ausreichend.
export const TELC_B2 = {
  max: { lesen: 75, sprachbausteine: 30, hoeren: 75, schreiben: 45, sprechen: 75 },
  written: ['lesen', 'sprachbausteine', 'hoeren', 'schreiben'],
  writtenMax: 225, writtenPass: 135, oralMax: 75, oralPass: 45, totalMax: 300,
};

export function telcGrade(total) {
  if (total >= 270) return 'sehr gut';
  if (total >= 240) return 'gut';
  if (total >= 210) return 'befriedigend';
  if (total >= 180) return 'ausreichend';
  return 'nicht bestanden';
}

/**
 * The result of a whole telc B2 exam from the points of its modules
 * (null or missing = not taken: counted as 0, and the result is "complete"
 * only when every module has points).
 */
export function telcB2Result(points) {
  const p = (m) => Math.max(0, Math.min(TELC_B2.max[m], Number(points?.[m] ?? 0) || 0));
  const written = TELC_B2.written.reduce((n, m) => n + p(m), 0);
  const oral = p('sprechen');
  const total = written + oral;
  const writtenPassed = written >= TELC_B2.writtenPass;
  const oralPassed = oral >= TELC_B2.oralPass;
  const passed = writtenPassed && oralPassed && total >= 180;
  return {
    written, writtenMax: TELC_B2.writtenMax, writtenPassed,
    oral, oralMax: TELC_B2.oralMax, oralPassed,
    total, totalMax: TELC_B2.totalMax,
    passed, grade: passed ? telcGrade(total) : 'nicht bestanden',
    complete: Object.keys(TELC_B2.max).every((m) => points?.[m] != null),
  };
}

// ------------------------------------------------------------ telc Deutsch C1
// Written exam: Leseverstehen 48 + Sprachbausteine 22 + Hörverstehen 48 +
// Schriftlicher Ausdruck 48 = 166, passed from 99; oral exam 48, passed from
// 29. Total 214, passed from 128 with both parts passed. Grade from the
// total: 193–214 sehr gut, 172–192.5 gut, 151–171.5 befriedigend,
// 128–150.5 ausreichend.
export const TELC_C1 = {
  max: { lesen: 48, sprachbausteine: 22, hoeren: 48, schreiben: 48, sprechen: 48 },
  written: ['lesen', 'sprachbausteine', 'hoeren', 'schreiben'],
  writtenMax: 166, writtenPass: 99, oralMax: 48, oralPass: 29, totalMax: 214, totalPass: 128,
};

export function telcC1Grade(total) {
  if (total >= 193) return 'sehr gut';
  if (total >= 172) return 'gut';
  if (total >= 151) return 'befriedigend';
  if (total >= 128) return 'ausreichend';
  return 'nicht bestanden';
}

/** The result of a whole telc C1 exam from the points of its modules (as telcB2Result). */
export function telcC1Result(points) {
  const p = (m) => Math.max(0, Math.min(TELC_C1.max[m], Number(points?.[m] ?? 0) || 0));
  const written = TELC_C1.written.reduce((n, m) => n + p(m), 0);
  const oral = p('sprechen');
  const total = written + oral;
  const writtenPassed = written >= TELC_C1.writtenPass;
  const oralPassed = oral >= TELC_C1.oralPass;
  const passed = writtenPassed && oralPassed && total >= TELC_C1.totalPass;
  return {
    written, writtenMax: TELC_C1.writtenMax, writtenPassed,
    oral, oralMax: TELC_C1.oralMax, oralPassed,
    total, totalMax: TELC_C1.totalMax,
    passed, grade: passed ? telcC1Grade(total) : 'nicht bestanden',
    complete: Object.keys(TELC_C1.max).every((m) => points?.[m] != null),
  };
}
