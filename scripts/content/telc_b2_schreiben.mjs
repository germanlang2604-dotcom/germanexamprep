// telc Deutsch B2 Schriftlicher Ausdruck: source JSON (telc_b2_examN_schreiben.json)
// -> content (both tasks shown to users; the candidate chooses A or B) +
// solutions (server only: what the graders expect per point, what counts as
// "Situierung verfehlt"), with the checks that must pass before anything is
// uploaded.
//
// 30 minutes, one letter of at least 150 words on task A or B (an ad, a
// situation, four points of which the candidate takes at least three or
// all four, depending on pointsRule). Scored on I Aufgabenbewältigung,
// II Kommunikative Gestaltung, III Formale Richtigkeit: A–D = 5/3/1/0, × 3 = 45.
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { TELC_B2_MAX, findForbidden, words } from './telc_b2_common.mjs';

export const TELC_SCHREIBEN_MINUTES = 30;
export const TELC_SCHREIBEN_LIMITS = { targetWords: 150, targetMode: 'min', minWords: 150, maxWords: 500, maxChars: 4000 };
export const TASK_KEYS = ['A', 'B'];
const FORBIDDEN = ['expectations', 'situierungVerfehlt', 'solutions', 'answer', 'answers', 'imageBrief'];

const task = (key, t) => ({
  key, type: t.type ?? '', intro: t.intro ?? '',
  ad: { title: t.ad?.title ?? '', slogan: t.ad?.slogan ?? '', body: t.ad?.body ?? '', price: t.ad?.price ?? '', email: t.ad?.email ?? '', web: t.ad?.web ?? '' },
  task: t.task ?? '', pointsRule: t.pointsRule ?? '', points: [...(t.points ?? [])], planning: t.planning ?? '',
  minWords: TELC_SCHREIBEN_LIMITS.minWords,
});

export function convertTelcSchreiben(src, { provider = 'telc', level = 'b2', mediaPath, commonPath }) {
  const a = src.aufgabeA ?? {}, b = src.aufgabeB ?? {};
  const content = {
    type: 'schreiben', provider, level, exam: src.exam, module: 'schreiben',
    durationSec: TELC_SCHREIBEN_MINUTES * 60, durationMinutes: TELC_SCHREIBEN_MINUTES,
    maxPoints: TELC_B2_MAX.schreiben,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    general: src.general ?? '',
    choice: true,
    tasks: [task('A', a), task('B', b)],
    // One text (key "1"), on the chosen task; limits as for every Schreiben part.
    parts: [{ teil: 1, kind: 'write_letter_choice', ...TELC_SCHREIBEN_LIMITS }],
  };
  const solutions = {
    expectations: { A: [...(a.expectations ?? [])], B: [...(b.expectations ?? [])] },
    situierungVerfehlt: { A: [...(a.situierungVerfehlt ?? [])], B: [...(b.situierungVerfehlt ?? [])] },
    types: { A: a.type ?? '', B: b.type ?? '' },
    maxPoints: TELC_B2_MAX.schreiben,
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcSchreiben(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src.aufgabeA || !src.aufgabeB) return ['aufgabeA and aufgabeB must both exist'];
  if (src.minutes != null && Number(src.minutes) !== TELC_SCHREIBEN_MINUTES) fail(`minutes must be ${TELC_SCHREIBEN_MINUTES}, got ${src.minutes}`);
  for (const k of TASK_KEYS) {
    const t = src[`aufgabe${k}`];
    const where = `Aufgabe ${k}`;
    for (const f of ['type', 'intro', 'task', 'pointsRule', 'planning']) if (!String(t[f] ?? '').trim()) fail(`${where}: ${f} missing`);
    if (!t.ad?.title?.trim() || !t.ad?.body?.trim()) fail(`${where}: ad title and body needed`);
    if (!String(t.ad?.email ?? '').trim() && !String(t.ad?.web ?? '').trim()) fail(`${where}: ad needs an e-mail or a web address`);
    if (!Array.isArray(t.points) || t.points.length !== 4) fail(`${where}: exactly 4 points needed`);
    for (const [i, p] of (t.points ?? []).entries()) if (!String(p ?? '').trim()) fail(`${where}: point ${i + 1} empty`);
    if (!Array.isArray(t.expectations) || t.expectations.length !== 4) fail(`${where}: exactly 4 expectations needed (one per point)`);
    for (const [i, e] of (t.expectations ?? []).entries()) if (!String(e ?? '').trim()) fail(`${where}: expectation ${i + 1} empty`);
    if (!Array.isArray(t.situierungVerfehlt) || !t.situierungVerfehlt.length) fail(`${where}: situierungVerfehlt needs at least one case`);
    if (t.minWords != null && Number(t.minWords) !== TELC_SCHREIBEN_LIMITS.minWords) fail(`${where}: minWords must be ${TELC_SCHREIBEN_LIMITS.minWords}`);
  }
  if (src.aufgabeA.type && src.aufgabeA.type === src.aufgabeB.type) fail('Aufgabe A and B should be two different letter types');
  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  const cj = JSON.stringify(content);
  for (const k of TASK_KEYS) {
    for (const e of src[`aufgabe${k}`].expectations ?? []) if (e && cj.includes(JSON.stringify(e).slice(1, -1))) fail(`content contains an expectation of Aufgabe ${k}`);
  }
  if (content.tasks.map((t) => t.key).join('') !== 'AB') fail('content must hold tasks A and B');
  if (Object.keys(solutions.expectations).join('') !== 'AB') fail('solutions must hold expectations for A and B');
  if (words(content.tasks.map((t) => t.task).join(' ')) < 5) fail('task text too short');
  return errors;
}

export const telcSchreibenKey = (s) => `A:${s.types.A} (${s.expectations.A.length}) B:${s.types.B} (${s.expectations.B.length})`;
