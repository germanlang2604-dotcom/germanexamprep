// telc Deutsch B2 Sprachbausteine: source JSON (telc_b2_examN_sprachbausteine.json,
// with answers) -> content (sent to users, no answers) + solutions (server
// only), with the checks that must pass before anything is uploaded.
//
// Two Teile, items 21–40, in one 90-minute block with the Leseverstehen:
//   Teil 1 21–30  letter with gaps [21]…[30], three options (a–c) per gap
//   Teil 2 31–40  text with gaps [31]…[40]; a box of 15 words (a–o, in
//                 capitals, alphabetical), each word at most once, five unused
// No example is shown. Source and output never go into the repository.
import { MEDIA_BASE, gapParagraphs, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';
import {
  TELC_B2_BLOCK, TELC_B2_MAX, weightsOf, keyed, words, letters, findForbidden, itemsOf, checkRange,
  checkMarkers, range, hasExample,
} from './telc_b2_common.mjs';

export const TELC_SPRACH_PARTS = [
  { teil: 1, kind: 'gap_options', items: [21, 30] },
  { teil: 2, kind: 'gap_box', items: [31, 40] },
];
const FORBIDDEN = [...FORBIDDEN_CONTENT_KEYS, 'trap', 'lure', 'structure'];
const BOX = letters('a', 'o');

export function convertTelcSprachbausteine(src, { provider = 'telc', level = 'b2', mediaPath }) {
  const { teil1: t1, teil2: t2 } = src;
  const i1 = itemsOf(t1), i2 = itemsOf(t2);
  const content = {
    type: 'sprachbausteine', provider, level, exam: src.exam, module: 'sprachbausteine',
    durationMinutes: TELC_B2_BLOCK.minutes, block: { ...TELC_B2_BLOCK }, itemCount: 20,
    maxPoints: TELC_B2_MAX.sprachbausteine,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [
      {
        teil: 1, kind: 'gap_options', rubric: t1.rubric ?? '', title: t1.title ?? '',
        paragraphs: gapParagraphs(t1.text ?? ''),
        items: i1.map((i) => ({ id: i.id, options: keyed(i.options) })),
      },
      {
        teil: 2, kind: 'gap_box', rubric: t2.rubric ?? '', title: t2.title ?? '',
        paragraphs: gapParagraphs(t2.text ?? ''),
        box: keyed(t2.box),
        items: i2.map((i) => ({ id: i.id })),
      },
    ],
  };
  const all = [...i1.map((i) => ({ ...i, teil: 1 })), ...i2.map((i) => ({ ...i, teil: 2 }))];
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || ''])),
    structure: Object.fromEntries(all.map((i) => [i.id, i.structure || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    weights: weightsOf('sprachbausteine'),
    maxPoints: TELC_B2_MAX.sprachbausteine,
    wordCounts: {
      teil1: words(String(t1.text ?? '').replace(/\[\d+\]/g, '')),
      teil2: words(String(t2.text ?? '').replace(/\[\d+\]/g, '')),
    },
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcSprachbausteine(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const { teil1: t1, teil2: t2 } = src;
  if (!t1?.items || !t2?.items) return ['teil1 and teil2 with items must both exist'];
  const i1 = itemsOf(t1), i2 = itemsOf(t2);
  checkRange(fail, 'Teil 1', i1, 21, 30);
  checkRange(fail, 'Teil 2', i2, 31, 40);

  // Teil 1: a–c per gap; every gap once in the text.
  if (!t1.text?.trim()) fail('Teil 1: text missing');
  checkMarkers(fail, 'Teil 1', t1.text, range(21, 30));
  for (const i of i1) {
    if (Object.keys(i.options ?? {}).join('') !== 'abc') fail(`Teil 1 item ${i.id}: options must be a–c`);
    if (!['a', 'b', 'c'].includes(i.answer)) fail(`Teil 1 item ${i.id}: answer "${i.answer}" is not one of a–c`);
    for (const [k, v] of Object.entries(i.options ?? {})) if (!String(v ?? '').trim()) fail(`Teil 1 item ${i.id}: option ${k} empty`);
  }

  // Teil 2: box a–o in capitals and alphabetical; each word at most once; five unused.
  if (!t2.text?.trim()) fail('Teil 2: text missing');
  checkMarkers(fail, 'Teil 2', t2.text, range(31, 40));
  const box = t2.box ?? {};
  if (Object.keys(box).join('') !== BOX.join('')) fail(`Teil 2: box must hold the words a–o, got ${Object.keys(box).join('')}`);
  const vals = Object.values(box).map((v) => String(v ?? ''));
  for (const [k, v] of Object.entries(box)) {
    if (!String(v ?? '').trim()) fail(`Teil 2: box word ${k} empty`);
    else if (v !== v.toLocaleUpperCase('de-DE')) fail(`Teil 2: box word ${k} must be in capitals ("${v}")`);
  }
  const din = (w) => w.toLocaleUpperCase('de-DE').replace(/Ä/g, 'A').replace(/Ö/g, 'O').replace(/Ü/g, 'U').replace(/ß/g, 'SS');
  const sorted = [...vals].sort((a, b) => (din(a) < din(b) ? -1 : din(a) > din(b) ? 1 : 0));
  if (sorted.join('|') !== vals.join('|')) fail('Teil 2: box words must be in alphabetical order');
  if (new Set(vals).size !== vals.length) fail('Teil 2: a word appears twice in the box');
  for (const i of i2) if (!BOX.includes(i.answer)) fail(`Teil 2 item ${i.id}: answer "${i.answer}" is not one of a–o`);
  const a2 = i2.map((i) => i.answer);
  if (new Set(a2).size !== a2.length) fail('Teil 2: each word may be used only once');
  const unused = BOX.filter((k) => !a2.includes(k));
  if (unused.length !== 5) fail(`Teil 2: exactly 5 words must stay unused, got ${unused.length}`);
  if (Array.isArray(t2.unused) && [...t2.unused].sort().join('') !== unused.join('')) {
    fail(`Teil 2: unused ${[...t2.unused].sort().join('')} does not match the words no item uses (${unused.join('')})`);
  }

  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  const gaps = (n) => content.parts[n].paragraphs.flat().filter((s) => s.gap).map((s) => s.gap).join(',');
  if (gaps(0) !== range(21, 30).join(',')) fail(`Teil 1 content gaps must be 21–30 in order, got ${gaps(0)}`);
  if (gaps(1) !== range(31, 40).join(',')) fail(`Teil 2 content gaps must be 31–40 in order, got ${gaps(1)}`);
  if (Object.keys(solutions.answers).length !== 20) fail('solutions must have 20 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_B2_MAX.sprachbausteine) fail(`weights must add up to ${TELC_B2_MAX.sprachbausteine}, got ${sum}`);
  return errors;
}

export function telcSprachbausteineKey(solutions) {
  return TELC_SPRACH_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
