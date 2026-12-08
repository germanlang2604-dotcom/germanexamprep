// Goethe B2 Schreiben scoring rules (plain JavaScript, shared by the Edge
// Function and the Node tests). The graders (AI) only return letters and
// short texts; every number is computed here.

// ---------------------------------------------------------------- words

import { capText, limitsFor } from '../_shared/schreiben_limits.js';

/**
 * Official word count: words are separated by white space; numbers and
 * abbreviations count as one word each ("2026", "z. B." = 2, "usw." = 1).
 * Tokens without any letter or digit (a lone "–" or "…") are not words.
 */
export function countWords(text) {
  if (!text) return 0;
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

const norm = (t) => t.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const wordsOf = (text) => (text || '').split(/\s+/).map(norm).filter((w) => w.length > 0);

/**
 * Words of [text] that belong to a sequence of at least [n] words copied
 * from the task (situation and Inhaltspunkte). They do not count towards
 * the length of the text.
 */
export function copiedWords(text, taskText, n = 6) {
  const t = wordsOf(text);
  const task = wordsOf(taskText);
  if (t.length < n || task.length < n) return 0;
  const grams = new Set();
  for (let i = 0; i + n <= task.length; i++) grams.add(task.slice(i, i + n).join(' '));
  const marked = new Array(t.length).fill(false);
  for (let i = 0; i + n <= t.length; i++) {
    if (grams.has(t.slice(i, i + n).join(' '))) for (let k = i; k < i + n; k++) marked[k] = true;
  }
  return marked.filter(Boolean).length;
}

/** The first [max] words (what the graders read). */
export function truncateWords(text, max) {
  const tokens = (text || '').trim().split(/\s+/);
  let words = 0;
  const out = [];
  for (const tok of tokens) {
    if (/[\p{L}\p{N}]/u.test(tok)) {
      if (words === max) break;
      words++;
    }
    out.push(tok);
  }
  return { text: out.join(' '), truncated: words === max && countWords(text) > max };
}

// ---------------------------------------------------------------- letters

export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const POINT_VALUE = { angemessen: 2, teilweise: 1, fehlt: 0 };
export const LANGUAGE = ['deutsch', 'überwiegend nicht deutsch', 'unsinnig'];
export const CRITERIA = ['erfuellung', 'kohaerenz', 'wortschatz', 'strukturen'];

/** Inhaltspunkte -> letter: 8 A, 6–7 B, 4–5 C, 1–3 D, 0 E. */
export function erfuellungFromPoints(ratings) {
  const sum = ratings.reduce((s, r) => s + (POINT_VALUE[r] ?? 0), 0);
  if (sum >= 8) return 'A';
  if (sum >= 6) return 'B';
  if (sum >= 4) return 'C';
  if (sum >= 1) return 'D';
  return 'E';
}

export const worse = (a, b) => (LETTERS.indexOf(a) >= LETTERS.indexOf(b) ? a : b);
export const letterDistance = (a, b) => Math.abs(LETTERS.indexOf(a) - LETTERS.indexOf(b));

// T1 (60): Erfüllung and Kohärenz A14 B10.5 C7 D3.5 E0; Wortschatz and
// Strukturen A16 B12 C8 D4 E0. T2 (40): all four A10 B7.5 C5 D2.5 E0.
export const POINTS = {
  1: {
    erfuellung: { A: 14, B: 10.5, C: 7, D: 3.5, E: 0 },
    kohaerenz: { A: 14, B: 10.5, C: 7, D: 3.5, E: 0 },
    wortschatz: { A: 16, B: 12, C: 8, D: 4, E: 0 },
    strukturen: { A: 16, B: 12, C: 8, D: 4, E: 0 },
  },
  2: Object.fromEntries(CRITERIA.map((c) => [c, { A: 10, B: 7.5, C: 5, D: 2.5, E: 0 }])),
};
export const TEIL_MAX = { 1: 60, 2: 40 };

/**
 * Final letters of one Teil from one grader: Erfüllung from the four
 * Inhaltspunkte, then the worse of that and the register letter. Off-topic,
 * mostly non-German or nonsense text: Erfüllung E and the Teil scores 0.
 */
export function teilResult(teil, ai) {
  const fromPoints = erfuellungFromPoints(ai.inhaltspunkte.map((p) => p.bewertung));
  const zero = ai.themaVerfehlt === true ? 'thema_verfehlt'
    : ai.sprache === 'überwiegend nicht deutsch' ? 'nicht_deutsch'
      : ai.sprache === 'unsinnig' ? 'unsinnig' : null;
  const letters = zero
    ? { erfuellung: 'E', kohaerenz: 'E', wortschatz: 'E', strukturen: 'E' }
    : { erfuellung: worse(fromPoints, ai.register), kohaerenz: ai.kohaerenz, wortschatz: ai.wortschatz, strukturen: ai.strukturen };
  const points = Object.fromEntries(CRITERIA.map((c) => [c, POINTS[teil][c][letters[c]]]));
  const total = CRITERIA.reduce((s, c) => s + points[c], 0);
  return { teil, letters, points, total, zero, erfuellungFromPoints: fromPoints, register: ai.register };
}

/** A Teil that the code scores 0 without asking a grader. */
export function zeroTeil(teil, reason) {
  const letters = { erfuellung: 'E', kohaerenz: 'E', wortschatz: 'E', strukturen: 'E' };
  return { teil, letters, points: { erfuellung: 0, kohaerenz: 0, wortschatz: 0, strukturen: 0 }, total: 0, zero: reason };
}

/** Points of one complete evaluation (both Teile), out of 100. */
export const evaluationTotal = (teile) => teile.reduce((s, t) => s + t.total, 0);

/** 0.5 and above rounds up, below rounds down. */
export const roundScore = (x) => Math.floor(x + 0.5);

/**
 * A third evaluation is needed when one evaluation passes (≥ 60) and the
 * other does not while their average fails, or when any criterion differs
 * by two letters or more.
 */
export function needsThird(a, b) {
  const sa = evaluationTotal(a), sb = evaluationTotal(b);
  const avg = (sa + sb) / 2;
  if ((sa >= 60) !== (sb >= 60) && avg < 60) return true;
  for (const ta of a) {
    const tb = b.find((t) => t.teil === ta.teil);
    if (!tb) continue;
    for (const c of CRITERIA) if (letterDistance(ta.letters[c], tb.letters[c]) >= 2) return true;
  }
  return false;
}

/**
 * Module score from two (or three) evaluations. With a third one: the third
 * and the one of the first two closest to it are averaged. Returns the
 * score and the index of the evaluation closest to it (its texts are shown).
 */
export function combine(evals) {
  const totals = evals.map(evaluationTotal);
  let score;
  if (evals.length >= 3) {
    const t3 = totals[2];
    const closer = Math.abs(totals[0] - t3) <= Math.abs(totals[1] - t3) ? 0 : 1;
    score = roundScore((t3 + totals[closer]) / 2);
  } else {
    score = roundScore((totals[0] + totals[1]) / 2);
  }
  let shown = 0;
  // On a tie the later evaluation (the third, if any) is shown.
  totals.forEach((t, i) => { if (Math.abs(t - score) <= Math.abs(totals[shown] - score)) shown = i; });
  return { score, totals, shown };
}

// ---------------------------------------------------------------- schema

const isLetter = (v, set) => typeof v === 'string' && set.includes(v);
const str = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Checks one grader answer: { teile: { "1": {...}, "2": {...} } } for the
 * Teile that were sent. Returns a list of problems (empty: valid). Numbers
 * are not accepted anywhere: points are computed by the code.
 */
export function validateGrader(json, teile) {
  const errs = [];
  if (!json || typeof json !== 'object' || !json.teile || typeof json.teile !== 'object') return ['missing "teile" object'];
  const extra = Object.keys(json).filter((k) => k !== 'teile');
  if (extra.length) errs.push(`unexpected keys: ${extra.join(',')}`);
  for (const teil of teile) {
    const t = json.teile[String(teil)];
    const at = `Teil ${teil}`;
    if (!t || typeof t !== 'object') { errs.push(`${at}: missing`); continue; }
    const allowed = ['inhaltspunkte', 'register', 'themaVerfehlt', 'sprache', 'kohaerenz', 'wortschatz', 'strukturen', 'begruendung', 'korrekturen'];
    const unknown = Object.keys(t).filter((k) => !allowed.includes(k));
    if (unknown.length) errs.push(`${at}: unexpected keys ${unknown.join(',')}`);
    if (!Array.isArray(t.inhaltspunkte) || t.inhaltspunkte.length !== 4) errs.push(`${at}: inhaltspunkte must list 4 points`);
    else t.inhaltspunkte.forEach((p, i) => {
      if (!p || !Object.prototype.hasOwnProperty.call(POINT_VALUE, p.bewertung)) errs.push(`${at}: point ${i + 1} bewertung invalid`);
      if (typeof p?.zitat !== 'string') errs.push(`${at}: point ${i + 1} zitat missing`);
    });
    if (!isLetter(t.register, ['A', 'B', 'C', 'D'])) errs.push(`${at}: register must be A–D`);
    if (typeof t.themaVerfehlt !== 'boolean') errs.push(`${at}: themaVerfehlt must be true/false`);
    if (!isLetter(t.sprache, LANGUAGE)) errs.push(`${at}: sprache invalid`);
    for (const c of ['kohaerenz', 'wortschatz', 'strukturen']) if (!isLetter(t[c], LETTERS)) errs.push(`${at}: ${c} must be A–E`);
    if (!t.begruendung || CRITERIA.some((c) => !str(t.begruendung[c]))) errs.push(`${at}: begruendung needs a text for each criterion`);
    if (!Array.isArray(t.korrekturen) || t.korrekturen.length > 3
      || t.korrekturen.some((k) => !str(k?.original) || typeof k?.korrigiert !== 'string')) {
      errs.push(`${at}: korrekturen must list up to 3 {original, korrigiert}`);
    }
  }
  if (JSON.stringify(json).match(/:\s*-?\d/)) errs.push('numbers are not allowed');
  return errs;
}

// ---------------------------------------------------------------- checks

/** Task text a candidate might copy from: situation and Inhaltspunkte. */
export const taskText = (part) => [part.situation, ...(part.points ?? [])].join(' ');

/**
 * Code checks before any grader: the safety cap of the Teil (words and
 * characters, _shared/schreiben_limits.js; the server never sends more to a
 * grader, whatever the client did), counted words (copies from the task
 * removed), the 50 % rule against the official target, and the text the
 * graders read.
 */
export function precheck(part, text, level = 'b2') {
  const l = limitsFor(level, part.teil, part);
  const capped = capText(text, l);
  const words = countWords(capped.text);
  const copied = copiedWords(capped.text, taskText(part));
  const counted = Math.max(0, words - copied);
  const minWords = Number(part.minWords) > 0 ? Number(part.minWords) : l.minWords;
  const cut = truncateWords(capped.text, l.maxWords);
  const underHalf = counted < minWords;
  return { teil: part.teil, words, copied, counted, minWords, underHalf, graded: cut.text,
    truncated: capped.cut || cut.truncated, limit: l.maxWords };
}

export const PASS_MARK = 60;
export function predicate(score) {
  if (score >= 90) return 'sehr gut';
  if (score >= 80) return 'gut';
  if (score >= 70) return 'befriedigend';
  if (score >= 60) return 'ausreichend';
  return 'nicht bestanden';
}
