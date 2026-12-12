// telc Deutsch C1 Schriftlicher Ausdruck: source JSON (telc_c1_examN_schreiben.json)
// -> content (both themes shown to users; the candidate chooses Thema 1 or 2)
// + solutions (server only: what graders expect, what counts as "Thema
// verfehlt"), with the checks that must pass before anything is uploaded.
//
// 70 minutes, one argumentative text of about 350 words on Thema 1 or 2 (a
// situation, two quotes as first ideas). Scored on 1 Aufgabengerechtheit,
// 2 Korrektheit, 3 Repertoire, 4 Kommunikative Gestaltung: A–D = 12/8/4/0
// each, 48 in all; "Thema verfehlt" = D in all four.
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { findForbidden } from './telc_b2_common.mjs';
import { TELC_C1_MAX } from './telc_c1_common.mjs';

export const TELC_C1_SCHREIBEN_MINUTES = 70;
export const TELC_C1_SCHREIBEN_LIMITS = { targetWords: 350, targetMode: 'ca', minWords: 175, maxWords: 800, maxChars: 6400 };
export const THEMA_KEYS = ['1', '2'];
export const TELC_C1_SCHREIBEN_CRITERIA = ['Aufgabengerechtheit', 'Korrektheit', 'Repertoire', 'Kommunikative Gestaltung'];
export const TELC_C1_SCHREIBEN_SCALE = { A: 12, B: 8, C: 4, D: 0 };
const FORBIDDEN = ['expectations', 'themaVerfehlt', 'solutions', 'answer', 'answers', 'rating', 'imageBrief'];

const thema = (key, t) => ({
  key, textType: t.textType ?? '', situation: t.situation ?? '', task: t.task ?? '', quotes: [...(t.quotes ?? [])],
});

export function convertTelcC1Schreiben(src, { provider = 'telc', level = 'c1', mediaPath, commonPath }) {
  const t1 = src.thema1 ?? {}, t2 = src.thema2 ?? {};
  const content = {
    type: 'schreiben', provider, level, exam: src.exam, module: 'schreiben',
    durationSec: TELC_C1_SCHREIBEN_MINUTES * 60, durationMinutes: TELC_C1_SCHREIBEN_MINUTES,
    maxPoints: TELC_C1_MAX.schreiben,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    general: src.general ?? '',
    choice: true,
    themes: [thema('1', t1), thema('2', t2)],
    // One text (key "1"), on the chosen theme; limits as for every Schreiben part.
    parts: [{ teil: 1, kind: 'write_argument_choice', ...TELC_C1_SCHREIBEN_LIMITS }],
  };
  const solutions = {
    expectations: { 1: [...(t1.expectations ?? [])], 2: [...(t2.expectations ?? [])] },
    themaVerfehlt: { 1: [...(t1.themaVerfehlt ?? [])], 2: [...(t2.themaVerfehlt ?? [])] },
    textTypes: { 1: t1.textType ?? '', 2: t2.textType ?? '' },
    criteria: [...TELC_C1_SCHREIBEN_CRITERIA],
    scale: { ...TELC_C1_SCHREIBEN_SCALE },
    maxPoints: TELC_C1_MAX.schreiben,
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcC1Schreiben(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src.thema1 || !src.thema2) return ['thema1 and thema2 must both exist'];
  if (Number(src.minutes) !== TELC_C1_SCHREIBEN_MINUTES) fail(`minutes must be ${TELC_C1_SCHREIBEN_MINUTES}, got ${src.minutes}`);
  if (src.targetWords != null && Number(src.targetWords) !== TELC_C1_SCHREIBEN_LIMITS.targetWords) fail(`targetWords must be ${TELC_C1_SCHREIBEN_LIMITS.targetWords}`);
  if (!String(src.general ?? '').trim()) fail('general missing');
  for (const k of THEMA_KEYS) {
    const t = src[`thema${k}`];
    const where = `Thema ${k}`;
    for (const f of ['textType', 'situation', 'task']) if (!String(t[f] ?? '').trim()) fail(`${where}: ${f} missing`);
    if (!Array.isArray(t.quotes) || t.quotes.length !== 2) fail(`${where}: exactly 2 quotes needed`);
    for (const [i, q] of (t.quotes ?? []).entries()) if (!String(q ?? '').trim()) fail(`${where}: quote ${i + 1} empty`);
    if (!Array.isArray(t.expectations) || t.expectations.length < 3) fail(`${where}: at least 3 expectations needed`);
    for (const [i, e] of (t.expectations ?? []).entries()) if (!String(e ?? '').trim()) fail(`${where}: expectation ${i + 1} empty`);
    if (!Array.isArray(t.themaVerfehlt) || !t.themaVerfehlt.length) fail(`${where}: themaVerfehlt needs at least one case`);
  }
  if (src.thema1.task !== src.thema2.task) fail('Thema 1 and 2: task must be the same fixed sentence');
  if (src.thema1.situation && src.thema1.situation === src.thema2.situation) fail('Thema 1 and 2 must be two different situations');
  const r = src.rating;
  if (r) {
    if (JSON.stringify(r.criteria) !== JSON.stringify(TELC_C1_SCHREIBEN_CRITERIA)) fail(`rating.criteria must be ${TELC_C1_SCHREIBEN_CRITERIA.join(', ')}`);
    if (JSON.stringify(r.scale) !== JSON.stringify(TELC_C1_SCHREIBEN_SCALE)) fail('rating.scale must be A 12, B 8, C 4, D 0');
    if (Number(r.max) !== TELC_C1_MAX.schreiben) fail(`rating.max must be ${TELC_C1_MAX.schreiben}`);
  }
  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  const cj = JSON.stringify(content);
  for (const k of THEMA_KEYS) {
    for (const e of src[`thema${k}`].expectations ?? []) if (e && cj.includes(JSON.stringify(e).slice(1, -1))) fail(`content contains an expectation of Thema ${k}`);
  }
  if (content.themes.map((t) => t.key).join('') !== '12') fail('content must hold Thema 1 and 2');
  return errors;
}

export const telcC1SchreibenKey = (s) => `1:${s.textTypes[1]} (${s.expectations[1].length}) 2:${s.textTypes[2]} (${s.expectations[2].length})`;
