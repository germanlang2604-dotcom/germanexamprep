// Goethe B2 and C1 Schreiben: source JSON -> content (tasks shown to users) +
// solutions (server only: expectations per Inhaltspunkt for the graders),
// with the checks that must pass before anything is uploaded. No pictures.
// C1 (format since 2024): Teil 1 forum post with a title and a question
// (ca. 230 words), Teil 2 message, also "halbformell" (ca. 120 words).
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { limitsFor } from '../../supabase/functions/_shared/schreiben_limits.js';

export const SCHREIBEN_SECONDS = 75 * 60;

// Word targets, the 50 % rule and the safety caps per level and Teil come
// from supabase/functions/_shared/schreiben_limits.js.
export const SCHREIBEN_PARTS = [
  { teil: 1, kind: 'write_forum', suggestedMin: 50,
    hints: 'Denken Sie an eine Einleitung und einen Schluss.' },
  { teil: 2, kind: 'write_message', suggestedMin: 25,
    hints: 'Überlegen Sie sich eine passende Reihenfolge der Inhaltspunkte. Vergessen Sie nicht Anrede und Gruß.' },
];

export const FORBIDDEN_SCHREIBEN_KEYS = ['expectations', 'imageBrief', 'solutions', 'answer', 'answers'];

export function convertSchreiben(src, { provider = 'goethe', level = 'b2', mediaPath, commonPath }) {
  const [p1, p2] = SCHREIBEN_PARTS;
  const t1 = src.teil1, t2 = src.teil2;
  const part = (p, t, rest) => {
    const l = limitsFor(level, p.teil);
    return {
      teil: p.teil, kind: p.kind, situation: t.situation, points: [...t.points], hints: p.hints,
      ...(t.title ? { title: t.title } : {}), ...(t.question ? { question: t.question } : {}),
      targetWords: l.targetWords, targetMode: l.targetMode, minWords: l.minWords,
      maxWords: l.maxWords, maxChars: l.maxChars, suggestedMin: p.suggestedMin, ...rest,
    };
  };
  const content = {
    type: 'schreiben', provider, level, exam: src.exam, module: 'schreiben',
    durationSec: SCHREIBEN_SECONDS, durationMinutes: SCHREIBEN_SECONDS / 60,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    parts: [
      part(p1, t1, {}),
      part(p2, t2, { recipient: t2.recipient, register: t2.register }),
    ],
  };
  const solutions = {
    expectations: { 1: [...t1.expectations], 2: [...t2.expectations] },
    media: [],
  };
  return { content, solutions };
}

function findForbidden(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => findForbidden(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      [...(FORBIDDEN_SCHREIBEN_KEYS.includes(k) ? [`${path}.${k}`] : []), ...findForbidden(v, `${path}.${k}`)]);
  }
  return [];
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateSchreiben(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src.teil1 || !src.teil2) return ['teil1 and teil2 must exist'];
  for (const [n, t] of [[1, src.teil1], [2, src.teil2]]) {
    if (!t.situation?.trim()) fail(`Teil ${n}: situation missing`);
    if (!Array.isArray(t.points) || t.points.length !== 4) fail(`Teil ${n}: exactly 4 points (Inhaltspunkte) needed`);
    if (!Array.isArray(t.expectations) || t.expectations.length !== 4) fail(`Teil ${n}: exactly 4 expectations needed (one per point)`);
    for (const [i, p] of (t.points ?? []).entries()) if (!p?.trim()) fail(`Teil ${n}: point ${i + 1} empty`);
    for (const [i, e] of (t.expectations ?? []).entries()) if (!e?.trim()) fail(`Teil ${n}: expectation ${i + 1} empty`);
  }
  if (!src.teil2.recipient?.trim()) fail('Teil 2: recipient missing');
  const registers = content.level === 'c1' ? ['formell', 'halbformell', 'informell'] : ['formell', 'informell'];
  if (!registers.includes(src.teil2.register)) fail(`Teil 2: register must be ${registers.join(' or ')}, got ${src.teil2.register}`);
  for (const [n, t] of [[1, src.teil1], [2, src.teil2]]) {
    const l = limitsFor(content.level, n);
    if (t.targetWords && Number(t.targetWords) !== l.targetWords) fail(`Teil ${n}: targetWords ${t.targetWords} differs from the ${content.level} table (${l.targetWords})`);
  }
  for (const p of findForbidden(content)) fail(`content contains forbidden key ${p}`);
  const cj = JSON.stringify(content);
  for (const e of [...src.teil1.expectations ?? [], ...src.teil2.expectations ?? []]) if (cj.includes(e)) fail('content contains an expectation');
  if (Object.keys(solutions.expectations).length !== 2) fail('solutions must hold expectations for both Teile');
  return errors;
}

/** A short fingerprint line for the upload log (no answers in Schreiben). */
export function schreibenKey(solutions) {
  return `T1:${solutions.expectations[1].length} T2:${solutions.expectations[2].length}`;
}
