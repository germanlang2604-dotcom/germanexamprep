// telc Deutsch C1 Sprachbausteine: source JSON (telc_c1_examN_sprachbausteine.json,
// with answers) -> content (sent to users, no answers) + solutions (server
// only), with the checks that must pass before anything is uploaded.
//
// One text with gaps [25]…[46], four options (a–d) per gap, items 25–46, in
// one 90-minute block with the Leseverstehen. No example is shown. Source
// and output never go into the repository.
import { MEDIA_BASE, gapParagraphs, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';
import { keyed, words, findForbidden, itemsOf, checkRange, checkMarkers, range, hasExample } from './telc_b2_common.mjs';
import { TELC_C1_BLOCK, TELC_C1_MAX, c1WeightsOf, checkSpread, keysOf } from './telc_c1_common.mjs';

const FORBIDDEN = [...FORBIDDEN_CONTENT_KEYS, 'trap', 'lure', 'structure', 'category'];
export const SB_CATEGORIES = ['konnektor', 'praeposition-rektion', 'verbform', 'morphologie', 'lexik', 'feste-wendung', 'orthographie'];

export function convertTelcC1Sprachbausteine(src, { provider = 'telc', level = 'c1', mediaPath }) {
  const items = itemsOf(src);
  const content = {
    type: 'sprachbausteine', provider, level, exam: src.exam, module: 'sprachbausteine',
    durationMinutes: TELC_C1_BLOCK.minutes, block: { ...TELC_C1_BLOCK }, itemCount: 22,
    maxPoints: TELC_C1_MAX.sprachbausteine,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [{
      teil: 1, kind: 'gap_options', rubric: src.rubric ?? '', title: src.title ?? '',
      paragraphs: gapParagraphs(src.text ?? ''),
      items: items.map((i) => ({ id: i.id, options: keyed(i.options) })),
    }],
  };
  const solutions = {
    answers: Object.fromEntries(items.map((i) => [i.id, String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(items.map((i) => [i.id, i.evidence || ''])),
    structure: Object.fromEntries(items.map((i) => [i.id, i.structure || ''])),
    category: Object.fromEntries(items.map((i) => [i.id, i.category || ''])),
    teilOf: Object.fromEntries(items.map((i) => [i.id, 1])),
    weights: c1WeightsOf('sprachbausteine'),
    maxPoints: TELC_C1_MAX.sprachbausteine,
    wordCounts: { teil1: words(String(src.text ?? '').replace(/\[\d+\]/g, '')) },
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcC1Sprachbausteine(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src?.items) return ['items must exist (one text, gaps 25–46)'];
  if (src.teil1 || src.teil2) fail('telc C1 Sprachbausteine is one text: no teil1/teil2');
  if (!src.rubric?.trim()) fail('rubric missing');
  if (!src.title?.trim()) fail('title missing');
  const items = itemsOf(src);
  checkRange(fail, 'Sprachbausteine', items, 25, 46);
  checkMarkers(fail, 'Sprachbausteine', src.text, range(25, 46));
  for (const i of items) {
    if (keysOf(i.options) !== 'abcd') fail(`item ${i.id}: options must be a–d`);
    for (const [k, o] of Object.entries(i.options ?? {})) if (!String(o ?? '').trim()) fail(`item ${i.id}: option ${k} empty`);
    if (!['a', 'b', 'c', 'd'].includes(i.answer)) fail(`item ${i.id}: answer "${i.answer}" is not one of a–d`);
    if (!i.evidence) fail(`item ${i.id}: evidence missing`);
    else {
      if (!String(src.text ?? '').includes(i.evidence)) fail(`item ${i.id}: evidence not found word for word in the text`);
      if (!i.evidence.includes(`[${i.id}]`)) fail(`item ${i.id}: evidence must be the sentence with the gap [${i.id}]`);
    }
    if (i.category && !SB_CATEGORIES.includes(i.category)) fail(`item ${i.id}: category "${i.category}" is not one of ${SB_CATEGORIES.join(', ')}`);
  }
  checkSpread(fail, 'Sprachbausteine', items.map((i) => i.answer));

  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  if (Object.keys(solutions.answers).length !== 22) fail('solutions must have 22 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_C1_MAX.sprachbausteine) fail(`weights must add up to ${TELC_C1_MAX.sprachbausteine}, got ${sum}`);
  return errors;
}

export function telcC1SprachbausteineKey(solutions) {
  return range(25, 46).map((id) => solutions.answers[id]).join('');
}
