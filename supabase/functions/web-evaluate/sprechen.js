// Goethe B2 and C1 Sprechen scoring rules (plain JavaScript, shared by the Edge
// Function and the Node tests). The graders (AI) return letters and short
// texts; caps, zero rules and every number are computed here.
import { LETTERS, worse, letterDistance, roundScore, PASS_MARK, predicate } from './schreiben.js';
import { orderedTurns, countWords, fluency, nonGermanShare } from '../_shared/sprechen.js';

export { roundScore, PASS_MARK, predicate };
export const RATINGS = ['angemessen', 'teilweise', 'fehlt'];
export const FUNKTIONEN = ['standpunkt', 'argumentieren', 'reagieren', 'zusammenfassen'];

// Points per letter (A full, B 3/4, C 1/2, D 1/4, E 0). Total 100.
// B2: T1 Vortrag 4 criteria × 8 = 32, Fragen/Antworten 12 (Teil 1 44);
//     T2 4 criteria × 10 = 40; Aussprache 16.
// C1 (Goethe-Zertifikat C1, format since 2024): T1 Vortrag 4 criteria × 10
//     = 40, Fragen/Antworten 12 (Teil 1 52); T2 Aufgabenerfüllung 8,
//     Interaktion 4, Wortschatz 10, Strukturen 10 = 32; Aussprache 16.
const scale = (a) => ({ A: a, B: a * 0.75, C: a * 0.5, D: a * 0.25, E: 0 });
export const POINTS = {
  vortrag: scale(8),
  fragen: scale(12),
  diskussion: scale(10),
  aussprache: scale(16),
};
export const T1_CRITERIA = ['erfuellung', 'kohaerenz', 'wortschatz', 'strukturen'];
export const T2_CRITERIA = ['erfuellung', 'interaktion', 'wortschatz', 'strukturen'];
export const MAX = { vortrag: 32, fragen: 12, diskussion: 40, aussprache: 16 };

/** Full points per criterion of a level (B2 when the level is unknown). */
export const WEIGHTS = {
  b2: {
    vortrag: { erfuellung: 8, kohaerenz: 8, wortschatz: 8, strukturen: 8 }, fragen: 12,
    diskussion: { erfuellung: 10, interaktion: 10, wortschatz: 10, strukturen: 10 }, aussprache: 16,
  },
  c1: {
    vortrag: { erfuellung: 10, kohaerenz: 10, wortschatz: 10, strukturen: 10 }, fragen: 12,
    diskussion: { erfuellung: 8, interaktion: 4, wortschatz: 10, strukturen: 10 }, aussprache: 16,
  },
};
export const weightsFor = (level) => WEIGHTS[String(level ?? 'b2').toLowerCase()] ?? WEIGHTS.b2;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** Maximum points per part of a level: B2 32/12/40/16, C1 40/12/32/16. */
export function maxFor(level) {
  const w = weightsFor(level);
  return { vortrag: sum(w.vortrag), fragen: w.fragen, diskussion: sum(w.diskussion), aussprache: w.aussprache };
}
const pts = (letter, full) => scale(full)[letter] ?? 0;

/** One letter worse (E stays E). */
export const down = (l) => LETTERS[Math.min(LETTERS.indexOf(l) + 1, 4)];

/**
 * Erfüllung cap from the ratings (Folien in Teil 1, language functions in
 * Teil 2): one "fehlt" -> at most B, two or more -> at most C, no
 * "angemessen" at all -> at most D.
 */
export function erfuellungCap(ratings) {
  const fehlt = ratings.filter((r) => r === 'fehlt').length;
  const ok = ratings.filter((r) => r === 'angemessen').length;
  let cap = 'A';
  if (fehlt === 1) cap = worse(cap, 'B');
  if (fehlt >= 2) cap = worse(cap, 'C');
  if (ok === 0) cap = worse(cap, 'D');
  return cap;
}

/** Code checks on the transcript before any grader. */
export function precheck(transcript) {
  const turns = orderedTurns(transcript).filter((t) => t.who === 'A');
  const v = turns.find((t) => t.stage === 't1_vortrag');
  const vortragWords = v ? (v.words ?? countWords(v.text)) : 0;
  const vortragSec = v?.sec ?? 0;
  const t1Answers = turns.filter((t) => ['t1_p_frage_a', 't1_pr_frage_a', 't1_a_frage'].includes(t.stage));
  const fragenWords = t1Answers.reduce((s, t) => s + (t.words ?? countWords(t.text)), 0);
  const t2Words = turns.filter((t) => t.teil === 2).reduce((s, t) => s + (t.words ?? countWords(t.text)), 0);
  return {
    vortragWords, vortragSec: Math.round(vortragSec), fragenWords, t2Words,
    vortragZero: vortragWords < 60 || vortragSec < 45,
    fragenZero: fragenWords === 0,
    t2Zero: t2Words < 40,
    // Mostly not German (more than half of the user's words, decided by code): that Teil scores 0.
    t1NotGerman: nonGermanShare(transcript, 1) > 0.5,
    t2NotGerman: nonGermanShare(transcript, 2) > 0.5,
    fluency: { teil1: fluency(transcript, 1), teil2: fluency(transcript, 2) },
  };
}

const E4 = (keys) => Object.fromEntries(keys.map((k) => [k, 'E']));

/**
 * Letters and points of one evaluation (one grader answer + code rules).
 * ai: the grader's JSON ({ teil1, teil2 }; a Teil may be missing when the
 * code already scored it 0). aussprache: the final Aussprache letter (the
 * same for every evaluation).
 */
export function evaluationResult(ai, pre, ausspracheLetter, level = 'b2') {
  const w = weightsFor(level);
  const t1 = ai?.teil1, t2 = ai?.teil2;
  // Teil 1, Vortrag
  let vortrag, vZero = null;
  if (pre.t1NotGerman) vZero = 'nicht_deutsch';
  else if (pre.vortragZero) vZero = 'vortrag_zu_kurz';
  else if (!t1) vZero = 'nicht_bewertet';
  if (vZero) vortrag = E4(T1_CRITERIA);
  else {
    let erf = worse(t1.erfuellung, erfuellungCap(t1.folien));
    const s = t1.struktur ?? {};
    const structured = s.einleitung === true && s.hauptteil === true && s.schluss === true;
    if (!structured) erf = down(erf);
    vortrag = { erfuellung: erf, kohaerenz: t1.kohaerenz, wortschatz: t1.wortschatz, strukturen: t1.strukturen };
  }
  // Teil 1, Fragen/Antworten
  let fZero = null;
  if (pre.t1NotGerman) fZero = 'nicht_deutsch';
  else if (pre.fragenZero) fZero = 'keine_antworten';
  else if (!t1) fZero = 'nicht_bewertet';
  const fragen = fZero ? 'E' : t1.fragenAntworten;
  // Teil 2
  let diskussion, dZero = null;
  if (pre.t2NotGerman) dZero = 'nicht_deutsch';
  else if (pre.t2Zero) dZero = 'zu_wenig_beitraege';
  else if (!t2) dZero = 'nicht_bewertet';
  if (dZero) diskussion = E4(T2_CRITERIA);
  else {
    const erf = worse(t2.erfuellung, erfuellungCap(FUNKTIONEN.map((f) => t2.funktionen[f])));
    diskussion = { erfuellung: erf, interaktion: t2.interaktion, wortschatz: t2.wortschatz, strukturen: t2.strukturen };
  }
  const points = {
    vortrag: T1_CRITERIA.reduce((s, c) => s + pts(vortrag[c], w.vortrag[c]), 0),
    fragen: pts(fragen, w.fragen),
    diskussion: T2_CRITERIA.reduce((s, c) => s + pts(diskussion[c], w.diskussion[c]), 0),
    aussprache: pts(ausspracheLetter, w.aussprache),
  };
  const total = points.vortrag + points.fragen + points.diskussion + points.aussprache;
  return {
    letters: { vortrag, fragen, diskussion, aussprache: ausspracheLetter },
    zero: { vortrag: vZero, fragen: fZero, diskussion: dZero },
    points, total, ai,
  };
}

const allLetters = (e) => [
  ...T1_CRITERIA.map((c) => e.letters.vortrag[c]), e.letters.fragen, ...T2_CRITERIA.map((c) => e.letters.diskussion[c]),
];

/** Third evaluation: pass/fail split with a failing average, or any criterion two letters apart. */
export function needsThird(a, b) {
  const avg = (a.total + b.total) / 2;
  if ((a.total >= PASS_MARK) !== (b.total >= PASS_MARK) && avg < PASS_MARK) return true;
  const la = allLetters(a), lb = allLetters(b);
  return la.some((l, i) => letterDistance(l, lb[i]) >= 2);
}

/** Score from two or three evaluations (third + closest; ties: the first). */
export function combine(evals) {
  const totals = evals.map((e) => e.total);
  let used = [0, 1];
  if (evals.length >= 3) used = [2, Math.abs(totals[0] - totals[2]) <= Math.abs(totals[1] - totals[2]) ? 0 : 1];
  const score = roundScore((totals[used[0]] + totals[used[1]]) / 2);
  let shown = used[0];
  for (const i of used) if (Math.abs(totals[i] - score) < Math.abs(totals[shown] - score)) shown = i;
  return { score, totals, used, shown };
}

// ---------------------------------------------------------------- schema

const isLetter = (v) => typeof v === 'string' && LETTERS.includes(v);
const isRating = (v) => typeof v === 'string' && RATINGS.includes(v);
const str = (v) => typeof v === 'string' && v.trim().length > 0;

/** Checks one grader answer. teile: which of 1, 2 were asked for. */
export function validateGrader(json, teile, folien = 3) {
  const errs = [];
  if (!json || typeof json !== 'object') return ['not an object'];
  const extra = Object.keys(json).filter((k) => !['teil1', 'teil2', 'tipps', 'ausspracheSchaetzung'].includes(k));
  if (extra.length) errs.push(`unexpected keys: ${extra.join(',')}`);
  if (teile.includes(1)) {
    const t = json.teil1;
    if (!t || typeof t !== 'object') errs.push('teil1 missing');
    else {
      if (!Array.isArray(t.folien) || t.folien.length !== folien || !t.folien.every(isRating)) errs.push(`teil1.folien must be ${folien} of angemessen|teilweise|fehlt`);
      if (!t.struktur || ['einleitung', 'hauptteil', 'schluss'].some((k) => typeof t.struktur[k] !== 'boolean')) errs.push('teil1.struktur needs einleitung/hauptteil/schluss true|false');
      for (const c of [...T1_CRITERIA, 'fragenAntworten']) if (!isLetter(t[c])) errs.push(`teil1.${c} must be A–E`);
      if (!t.begruendung || [...T1_CRITERIA, 'fragenAntworten'].some((c) => !str(t.begruendung[c]))) errs.push('teil1.begruendung needs a text for each criterion');
    }
  }
  if (teile.includes(2)) {
    const t = json.teil2;
    if (!t || typeof t !== 'object') errs.push('teil2 missing');
    else {
      if (!t.funktionen || FUNKTIONEN.some((f) => !isRating(t.funktionen[f]))) errs.push('teil2.funktionen needs standpunkt/argumentieren/reagieren/zusammenfassen');
      for (const c of T2_CRITERIA) if (!isLetter(t[c])) errs.push(`teil2.${c} must be A–E`);
      if (!t.begruendung || T2_CRITERIA.some((c) => !str(t.begruendung[c]))) errs.push('teil2.begruendung needs a text for each criterion');
    }
  }
  if (!Array.isArray(json.tipps) || json.tipps.length !== 3 || !json.tipps.every(str)) errs.push('tipps must be 3 texts');
  if (!isLetter(json.ausspracheSchaetzung)) errs.push('ausspracheSchaetzung must be A–E');
  if (JSON.stringify(json).match(/:\s*-?\d/)) errs.push('numbers are not allowed');
  return errs;
}

/** Aussprache answer of the audio model. */
export function validateAussprache(json) {
  const errs = [];
  for (const k of ['satzmelodie', 'wortakzent', 'laute', 'gesamt']) if (!isLetter(json?.[k])) errs.push(`${k} must be A–E`);
  if (!str(json?.begruendung)) errs.push('begruendung missing');
  return errs;
}

/** The middle letter of a list (estimates from several graders). */
export function medianLetter(list) {
  const idx = list.filter(isLetter).map((l) => LETTERS.indexOf(l)).sort((a, b) => a - b);
  if (!idx.length) return 'C';
  return LETTERS[idx[Math.ceil((idx.length - 1) / 2)]]; // even count: the worse middle letter
}
