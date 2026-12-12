// telc Deutsch C1 Leseverstehen: source JSON (telc_c1_examN_lesen.json, with
// answers) -> content (sent to users, no answers) + solutions (server only),
// with the checks that must pass before anything is uploaded.
//
// Three Teile, items 1–24, in one 90-minute block with the Sprachbausteine
// (a 20-minute pause follows the block):
//   Teil 1  1–6    text reconstruction: eight sentences (a–h, alphabetical by
//                  first word) for six gaps; each sentence at most once
//   Teil 2  7–12   questions for paragraphs a–e; a paragraph may answer
//                  several questions (each paragraph used at least once)
//   Teil 3 13–23   richtig (+) / falsch (-) / nicht im Text (x) for a text
//                  of numbered paragraphs whose heading is hidden, and
//          24     the heading of that text (a–c)
// No example is shown. Source and output never go into the repository.
import { MEDIA_BASE, gapParagraphs, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';
import { keyed, words, letters, findForbidden, itemsOf, checkRange, checkMarkers, hasExample } from './telc_b2_common.mjs';
import { TELC_C1_BLOCK, TELC_C1_MAX, TELC_C1_SOURCE_PAUSE, c1WeightsOf, checkSpread, keysOf } from './telc_c1_common.mjs';

export const TELC_C1_LESEN_PARTS = [
  { teil: 1, kind: 'gap_sentences', items: [1, 6] },
  { teil: 2, kind: 'match_paragraphs', items: [7, 12] },
  { teil: 3, kind: 'judge_text', items: [13, 24] },
];
export const JUDGE_KEYS = ['+', '-', 'x'];
const JUDGE_LABELS = { '+': 'richtig', '-': 'falsch', x: 'nicht im Text' };
const FORBIDDEN = [...FORBIDDEN_CONTENT_KEYS, 'trap', 'lure', 'cohesion', 'distractorTraps', 'paragraph'];
const SENTENCES = letters('a', 'h');
const PARAGRAPHS = letters('a', 'e');
const firstWord = (s) => String(s ?? '').trim().split(/\s+/)[0].replace(/^[„"»(]/, '');

export function convertTelcC1Lesen(src, { provider = 'telc', level = 'c1', mediaPath }) {
  const { teil1: t1, teil2: t2, teil3: t3 } = src;
  const i1 = itemsOf(t1), i2 = itemsOf(t2), i3 = itemsOf(t3);
  const macro = t3?.macro ?? {};
  const content = {
    type: 'lesen', provider, level, exam: src.exam, module: 'lesen',
    durationMinutes: TELC_C1_BLOCK.minutes, block: { ...TELC_C1_BLOCK }, itemCount: 24,
    maxPoints: TELC_C1_MAX.lesen,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [
      {
        teil: 1, kind: 'gap_sentences', rubric: t1.rubric ?? '', lead: t1.situation ?? '', title: t1.title ?? '',
        paragraphs: gapParagraphs(t1.text ?? ''),
        sentences: keyed(t1.sentences),
        items: i1.map((i) => ({ id: i.id })),
      },
      {
        teil: 2, kind: 'match_paragraphs', rubric: t2.rubric ?? '', stemPrefix: t2.stemPrefix ?? '', title: t2.title ?? '',
        paragraphs: keyed(t2.paragraphs),
        items: i2.map((i) => ({ id: i.id, question: i.question })),
      },
      {
        teil: 3, kind: 'judge_text', rubric: t3.rubric ?? '', itemsHeading: t3.itemsHeading ?? '',
        titlePlaceholder: t3.titlePlaceholder ?? '',
        paragraphs: (t3.paragraphs ?? []).map((p) => ({ n: Number(p.n), text: p.text })),
        options: JUDGE_KEYS.map((key) => ({ key, text: t3.optionLabels?.[key] ?? JUDGE_LABELS[key] })),
        items: i3.map((i) => ({ id: i.id, statement: i.statement })),
        macro: { id: String(macro.id ?? '24'), rubric: macro.rubric ?? '', options: keyed(macro.options) },
      },
    ],
  };
  const all = [
    ...i1.map((i) => ({ ...i, teil: 1 })), ...i2.map((i) => ({ ...i, teil: 2 })), ...i3.map((i) => ({ ...i, teil: 3 })),
    { ...macro, id: String(macro.id ?? '24'), teil: 3 },
  ];
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || (typeof i.lure === 'string' ? i.lure : i.lure?.text) || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    weights: c1WeightsOf('lesen'),
    maxPoints: TELC_C1_MAX.lesen,
    wordCounts: {
      teil1: words(String(t1.text ?? '').replace(/\[\d+\]/g, '')),
      teil2: Object.values(t2.paragraphs ?? {}).reduce((n, p) => n + words(p), 0),
      teil3: (t3.paragraphs ?? []).reduce((n, p) => n + words(p.text), 0),
    },
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcC1Lesen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const { teil1: t1, teil2: t2, teil3: t3 } = src;
  if (!t1?.items || !t2?.items || !t3?.items) return ['teil1, teil2 and teil3 with items must all exist'];
  if (src.teil4) fail('telc C1 Leseverstehen has three Teile (the heading 24 is teil3.macro): teil4 is not expected');
  const tm = src.timing;
  if (!tm || Number(tm.blockMinutes) !== TELC_C1_BLOCK.minutes || JSON.stringify(tm.block) !== JSON.stringify(TELC_C1_BLOCK.modules)
    || Number(tm.pauseAfterMinutes) !== TELC_C1_SOURCE_PAUSE) {
    fail('timing must be {blockMinutes: 90, block: [lesen, sprachbausteine], pauseAfterMinutes: 20}');
  }
  const i1 = itemsOf(t1), i2 = itemsOf(t2), i3 = itemsOf(t3);
  checkRange(fail, 'Teil 1', i1, 1, 6);
  checkRange(fail, 'Teil 2', i2, 7, 12);
  checkRange(fail, 'Teil 3', i3, 13, 23);
  const has = (text, q) => String(text ?? '').includes(q);
  const alsoIn = (where, list, text) => {
    for (const q of Array.isArray(list) ? list : []) if (!has(text, q)) fail(`${where}: "${String(q).slice(0, 40)}…" not found word for word`);
  };

  // Teil 1: sentences a–h (alphabetical by first word), gaps [1]–[6], each sentence once, two unused.
  if (!t1.rubric?.trim()) fail('Teil 1: rubric missing');
  if (!t1.title?.trim()) fail('Teil 1: title missing');
  if (keysOf(t1.sentences) !== SENTENCES.join('')) fail(`Teil 1: sentences must be a–h, got ${keysOf(t1.sentences)}`);
  const firsts = SENTENCES.map((k) => firstWord(t1.sentences?.[k]));
  const sorted = [...firsts].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
  if (firsts.join('|') !== sorted.join('|')) fail(`Teil 1: sentences must be in alphabetical order of their first word (${firsts.join(', ')})`);
  checkMarkers(fail, 'Teil 1', t1.text, i1.map((i) => i.id));
  for (const i of i1) {
    if (!SENTENCES.includes(i.answer)) fail(`Teil 1 item ${i.id}: answer "${i.answer}" is not one of a–h`);
    if (!i.evidence) fail(`Teil 1 item ${i.id}: evidence missing`);
    else {
      if (!has(t1.text, i.evidence)) fail(`Teil 1 item ${i.id}: evidence not found word for word in the text`);
      if (!has(i.evidence, `[${i.id}]`)) fail(`Teil 1 item ${i.id}: evidence must hold the gap [${i.id}] with the sentences around it`);
    }
    if (!i.cohesion?.trim()) fail(`Teil 1 item ${i.id}: cohesion missing`);
  }
  const a1 = i1.map((i) => i.answer);
  if (new Set(a1).size !== a1.length) fail('Teil 1: each sentence may be used only once');
  const unused1 = SENTENCES.filter((k) => !a1.includes(k));
  if (unused1.length !== 2) fail(`Teil 1: two sentences must stay unused, got ${unused1.length}`);
  if (t1.distractors && Object.keys(t1.distractors).sort().join('') !== unused1.join('')) {
    fail(`Teil 1: distractors ${Object.keys(t1.distractors).sort().join('')} do not match the unused sentences ${unused1.join('')}`);
  }
  for (const [k, d] of Object.entries(t1.distractors ?? {})) {
    // lureGap names the gap(s) the sentence tempts into ("4", or "4 (ve 6)"): every number must be a gap.
    const gapsNamed = String(d?.lureGap ?? '').match(/\d+/g) ?? [];
    if (d?.lureGap != null && (!gapsNamed.length || gapsNamed.some((g) => !i1.some((i) => i.id === g)))) fail(`Teil 1 distractor ${k}: lureGap "${d.lureGap}" is not a gap`);
    if (d?.lure && !has(t1.text, d.lure)) fail(`Teil 1 distractor ${k}: lure not found word for word in the text`);
  }
  checkSpread(fail, 'Teil 1', a1, { half: false });

  // Teil 2: paragraphs a–e; each question one paragraph, each paragraph used at least once.
  if (!t2.rubric?.trim()) fail('Teil 2: rubric missing');
  if (keysOf(t2.paragraphs) !== PARAGRAPHS.join('')) fail(`Teil 2: paragraphs must be a–e, got ${keysOf(t2.paragraphs)}`);
  for (const i of i2) {
    if (!i.question?.trim()) fail(`Teil 2 item ${i.id}: question missing`);
    if (!PARAGRAPHS.includes(i.answer)) { fail(`Teil 2 item ${i.id}: answer "${i.answer}" is not one of a–e`); continue; }
    if (!i.evidence) fail(`Teil 2 item ${i.id}: evidence missing`);
    else if (!has(t2.paragraphs?.[i.answer], i.evidence)) fail(`Teil 2 item ${i.id}: evidence not found word for word in paragraph ${i.answer}`);
    alsoIn(`Teil 2 item ${i.id}`, i.evidenceAlso, t2.paragraphs?.[i.answer]);
    if (i.lure) {
      const p = i.lure.paragraph;
      if (!PARAGRAPHS.includes(p)) fail(`Teil 2 item ${i.id}: lure.paragraph "${p}" is not one of a–e`);
      else if (p === i.answer) fail(`Teil 2 item ${i.id}: the lure must stand in another paragraph than the answer`);
      else if (!has(t2.paragraphs?.[p], i.lure.text)) fail(`Teil 2 item ${i.id}: lure not found word for word in paragraph ${p}`);
    }
  }
  const used2 = new Set(i2.map((i) => i.answer));
  for (const k of PARAGRAPHS) if (!used2.has(k)) fail(`Teil 2: paragraph ${k} answers no question (each paragraph at least once)`);
  checkSpread(fail, 'Teil 2', i2.map((i) => i.answer));

  // Teil 3: numbered paragraphs, +/-/x (each at least three times), the heading 24.
  if (!t3.rubric?.trim()) fail('Teil 3: rubric missing');
  const paras = t3.paragraphs ?? [];
  paras.forEach((p, k) => { if (Number(p.n) !== k + 1) fail(`Teil 3: paragraphs must be numbered 1, 2, 3, … in order (position ${k + 1} has n=${p.n})`); });
  const textOf = (n) => paras.find((p) => Number(p.n) === Number(n))?.text;
  const whole = paras.map((p) => p.text).join('\n\n');
  if (t3.optionLabels && keysOf(t3.optionLabels) !== JUDGE_KEYS.join('')) fail('Teil 3: optionLabels must be +, -, x');
  for (const i of i3) {
    if (!i.statement?.trim()) fail(`Teil 3 item ${i.id}: statement missing`);
    if (!JUDGE_KEYS.includes(i.answer)) { fail(`Teil 3 item ${i.id}: answer "${i.answer}" must be +, - or x`); continue; }
    if (i.answer === 'x') {
      // Two forms (format note): paragraph null, evidence "" and the misleading place in "lure";
      // or the paragraph of the misleading place with it as "evidence". Explanation only, never scored.
      if (i.paragraph == null) {
        if (i.evidence) fail(`Teil 3 item ${i.id}: an "x" answer without paragraph has no evidence (put the misleading place in lure)`);
        if (!i.lure) fail(`Teil 3 item ${i.id}: an "x" answer needs a lure (or a paragraph with the misleading place as evidence)`);
        else if (!has(whole, i.lure)) fail(`Teil 3 item ${i.id}: lure not found word for word in the text`);
      } else {
        if (textOf(i.paragraph) == null) fail(`Teil 3 item ${i.id}: paragraph ${i.paragraph} does not exist`);
        if (!i.evidence) fail(`Teil 3 item ${i.id}: an "x" answer with a paragraph needs the misleading place as evidence`);
        else if (!has(textOf(i.paragraph), i.evidence)) fail(`Teil 3 item ${i.id}: evidence not found word for word in paragraph ${i.paragraph}`);
      }
      continue;
    }
    if (textOf(i.paragraph) == null) fail(`Teil 3 item ${i.id}: paragraph ${i.paragraph} does not exist`);
    if (!i.evidence) fail(`Teil 3 item ${i.id}: evidence missing`);
    else if (!has(textOf(i.paragraph), i.evidence)) fail(`Teil 3 item ${i.id}: evidence not found word for word in paragraph ${i.paragraph}`);
  }
  for (const k of JUDGE_KEYS) {
    const n = i3.filter((i) => i.answer === k).length;
    if (n < 3) fail(`Teil 3: answer "${k}" must be used at least 3 times, got ${n}`);
  }
  checkSpread(fail, 'Teil 3', i3.map((i) => i.answer), { half: false });
  const m = t3.macro;
  if (!m) fail('Teil 3: macro (item 24) missing');
  else {
    if (String(m.id) !== '24') fail(`Teil 3 macro: id must be "24", got "${m.id}"`);
    if (!m.rubric?.trim()) fail('Teil 3 macro: rubric missing');
    if (keysOf(m.options) !== 'abc') fail('Teil 3 macro: options must be a–c');
    if (!['a', 'b', 'c'].includes(m.answer)) fail(`Teil 3 macro: answer "${m.answer}" is not one of a–c`);
    if (!m.evidence) fail('Teil 3 macro: evidence missing');
    else if (!has(whole, m.evidence)) fail('Teil 3 macro: evidence not found word for word in the text');
    const others = ['a', 'b', 'c'].filter((k) => k !== m.answer).join('');
    if (m.distractorTraps && Object.keys(m.distractorTraps).sort().join('') !== others) fail(`Teil 3 macro: distractorTraps must be for ${others}`);
  }
  if (t3.titlePlaceholder == null) fail('Teil 3: titlePlaceholder missing (the heading is hidden)');

  // Output: no answer data and no example in content; 24 weighted answers.
  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  if (Object.keys(solutions.answers).length !== 24) fail('solutions must have 24 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_C1_MAX.lesen) fail(`weights must add up to ${TELC_C1_MAX.lesen}, got ${sum}`);
  return errors;
}

/** Answer key in item order, grouped by Teil (24 after Teil 3). */
export function telcC1LesenKey(solutions) {
  const a = solutions.answers;
  const run = (from, to) => { let s = ''; for (let i = from; i <= to; i++) s += a[String(i)]; return s; };
  return [run(1, 6), run(7, 12), run(13, 23), a['24']].join(' ');
}
