// Goethe C1 Lesen (format since 2024): source JSON (with answers) -> content
// (sent to users, no answers) + solutions (server only), with the checks
// that must pass before anything is uploaded.
//
// Four Teile, 30 items, 65 minutes:
//   Teil 1  1–8   gap text, four words or phrases per gap (a–d)
//   Teil 2  9–15  long article, multiple choice (a–c)
//   Teil 3 16–23  sentences into gaps (a–j, two do not fit)
//   Teil 4 24–30  three contributions (a–c): who says it? "0" when nobody
//                 does (two statements)
// The sources have an example (0) per Teil; the app shows none: in Teil 1
// and 3 the example's gap holds its solution as plain text, the Teil 4
// example statement is left out. Examples were never scored. Source and output never go into the repository.
import { MEDIA_BASE, gapParagraphs, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';

export const LESEN_C1_MINUTES = 65;

export const LESEN_C1_PARTS = [
  // Recommended minutes as in the Goethe C1 Modellsatz: 10 + 20 + 20 + 15 = 65.
  { teil: 1, kind: 'gap_options', minutes: 10, items: [1, 8] },
  { teil: 2, kind: 'mc_article', minutes: 20, items: [9, 15] },
  { teil: 3, kind: 'gap_sentences', minutes: 20, items: [16, 23] },
  { teil: 4, kind: 'match_persons', minutes: 15, items: [24, 30] },
];

// Teil 4: the key for "no one says this".
export const NOBODY = '0';

const keyed = (obj) => Object.entries(obj).map(([key, text]) => ({ key, text }));
const paragraphs = (text) => text.split('\n\n');
const words = (text) => (text.match(/\S+/g) || []).length;
/** The example gap [0] filled with its solution, as plain text. */
export const fillExample = (text, solution) => (solution ? text.replace('[0]', solution) : text);

export function convertLesenC1(src, { provider = 'goethe', level = 'c1', mediaPath }) {
  const [p1, p2, p3, p4] = LESEN_C1_PARTS;
  const { teil1: t1, teil2: t2, teil3: t3, teil4: t4 } = src;
  // The situation sentence of a C1 source already holds the task.
  const part = (p, t, rest) => ({
    teil: p.teil, kind: p.kind, recommendedMinutes: p.minutes, situation: t.situation, task: '', ...rest,
  });
  const content = {
    type: 'lesen', provider, level, exam: src.exam, module: 'lesen',
    durationMinutes: LESEN_C1_MINUTES, itemCount: 30,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [
      part(p1, t1, {
        overline: t1.rubric ?? '', title: t1.title ?? '', lead: t1.lead ?? '',
        paragraphs: gapParagraphs(fillExample(t1.text, t1.example?.options?.[t1.example?.answer])),
        items: t1.items.map((i) => ({ id: i.id, options: keyed(i.options) })),
      }),
      part(p2, t2, {
        overline: t2.overline ?? '', title: t2.title ?? '', lead: t2.lead ?? '',
        paragraphs: paragraphs(t2.text),
        items: t2.items.map((i) => ({ id: i.id, stem: i.stem, options: keyed(i.options) })),
      }),
      part(p3, t3, {
        title: t3.title ?? '', lead: t3.lead ?? '',
        paragraphs: gapParagraphs(fillExample(t3.text, t3.sentences?.[t3.example?.answer])),
        sentences: keyed(t3.sentences).filter((s) => s.key !== t3.example?.answer),
        items: t3.items.map((i) => ({ id: i.id })),
      }),
      part(p4, t4, {
        overline: t4.overline ?? '', title: t4.title ?? '',
        persons: t4.texts.map((x) => ({ key: x.key, name: x.name, role: x.role ?? '', text: x.text })),
        nobodyKey: NOBODY,
        items: t4.items.map((i) => ({ id: i.id, statement: i.statement })),
      }),
    ],
  };

  const all = [t1, t2, t3, t4].flatMap((t, n) => t.items.map((i) => ({ ...i, teil: n + 1 })));
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, i.answer])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || i.lure || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    wordCounts: {
      teil1: words(t1.text.replace(/\[\d+\]/g, '')),
      teil2: words(t2.text),
      teil3: words(t3.text.replace(/\[\d+\]/g, '')),
      teil4: t4.texts.reduce((n, x) => n + words(x.text), 0),
    },
    media: [],
  };
  return { content, solutions };
}

function findForbidden(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => findForbidden(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      [...(FORBIDDEN_CONTENT_KEYS.includes(k) ? [`${path}.${k}`] : []), ...findForbidden(v, `${path}.${k}`)]);
  }
  return [];
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateLesenC1(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const t = [src.teil1, src.teil2, src.teil3, src.teil4];
  if (t.some((x) => !x?.items)) return ['teil1 … teil4 with items must all exist'];
  if (src.teil5) fail('Goethe C1 Lesen has four Teile: teil5 is not expected');

  const ids = t.flatMap((x) => x.items.map((i) => i.id));
  const want = Array.from({ length: 30 }, (_, i) => String(i + 1));
  if (JSON.stringify(ids) !== JSON.stringify(want)) fail(`item ids must be 1–30 in order, got ${ids.join(',')}`);
  LESEN_C1_PARTS.forEach((p, n) => {
    const got = t[n].items.map((i) => Number(i.id));
    if (got[0] !== p.items[0] || got[got.length - 1] !== p.items[1] || got.length !== p.items[1] - p.items[0] + 1) {
      fail(`Teil ${p.teil} must hold items ${p.items[0]}–${p.items[1]}`);
    }
  });

  const check = (teil, item, keys, text) => {
    if (!keys.includes(item.answer)) fail(`Teil ${teil} item ${item.id}: answer "${item.answer}" is not one of ${keys.join('')}`);
    if (!item.evidence) fail(`Teil ${teil} item ${item.id}: evidence missing`);
    else if (!text || !text.includes(item.evidence)) fail(`Teil ${teil} item ${item.id}: evidence not found word for word in its text`);
  };
  const markers = (teil, text, list) => {
    for (const id of list) {
      const n = text.split(`[${id}]`).length - 1;
      if (n !== 1) fail(`Teil ${teil}: marker [${id}] appears ${n} times in the text`);
    }
    const extra = [...text.matchAll(/\[(\d+)\]/g)].map((m) => m[1]).filter((x) => !list.includes(x));
    if (extra.length) fail(`Teil ${teil}: unexpected markers ${extra.join(',')}`);
  };

  // T1: four options a–d per gap; example 0 in the text.
  const t1 = src.teil1;
  if (!t1.example || t1.example.id !== '0') fail('Teil 1: example 0 missing');
  for (const i of [t1.example, ...t1.items].filter(Boolean)) {
    if (Object.keys(i.options ?? {}).join('') !== 'abcd') fail(`Teil 1 item ${i.id}: options must be a–d`);
  }
  if (t1.example) check(1, t1.example, ['a', 'b', 'c', 'd'], t1.text);
  t1.items.forEach((i) => check(1, i, Object.keys(i.options ?? {}), t1.text));
  markers(1, t1.text, ['0', ...t1.items.map((i) => i.id)]);

  // T2: a–c; evidence in the article.
  src.teil2.items.forEach((i) => {
    if (Object.keys(i.options ?? {}).join('') !== 'abc') fail(`Teil 2 item ${i.id}: options must be a–c`);
    check(2, i, Object.keys(i.options ?? {}), src.teil2.text);
  });

  // T3: sentences 0 + a–j; each used once; exactly two unused.
  const t3 = src.teil3;
  const sKeys = Object.keys(t3.sentences ?? {}).filter((k) => k !== '0');
  if (sKeys.join('') !== 'abcdefghij') fail(`Teil 3: sentences must be a–j (plus example 0), got ${sKeys.join('')}`);
  if (!t3.example || t3.example.id !== '0' || !t3.sentences?.[t3.example.answer]) fail('Teil 3: example 0 and its sentence missing');
  t3.items.forEach((i) => check(3, i, sKeys, t3.text));
  markers(3, t3.text, ['0', ...t3.items.map((i) => i.id)]);
  const a3 = t3.items.map((i) => i.answer);
  if (new Set(a3).size !== a3.length) fail('Teil 3: each sentence may be used only once');
  const unused3 = sKeys.filter((k) => !a3.includes(k));
  if (unused3.length !== 2) fail(`Teil 3: exactly 2 sentences must stay unused, got ${unused3.join(',') || 'none'}`);
  if (t3.distractors && JSON.stringify([...t3.distractors].sort()) !== JSON.stringify(unused3)) {
    fail(`Teil 3: distractors ${t3.distractors} do not match unused sentences ${unused3}`);
  }

  // T4: three texts a–c; answer a person or 0 (exactly two 0); evidence in that text.
  const t4 = src.teil4;
  const persons = Object.fromEntries((t4.texts ?? []).map((x) => [x.key, x]));
  if (Object.keys(persons).join('') !== 'abc') fail(`Teil 4: texts must be a, b, c, got ${Object.keys(persons).join(',')}`);
  if (!t4.example || t4.example.id !== '0') fail('Teil 4: example 0 missing');
  else check(4, t4.example, Object.keys(persons), persons[t4.example.answer]?.text);
  // A "0" statement has no evidence (nobody says it).
  for (const i of t4.items) if (i.answer !== NOBODY) check(4, i, Object.keys(persons), persons[i.answer]?.text);
  const zeros = t4.items.filter((i) => i.answer === NOBODY).length;
  if (zeros !== 2) fail(`Teil 4: exactly 2 statements must be "0" (nobody), got ${zeros}`);

  // Output: no answer data and no example in content.
  for (const p of findForbidden(content)) fail(`content contains forbidden key ${p}`);
  if (Object.keys(solutions.answers).length !== 30) fail('solutions must have 30 answers');
  const gaps1 = content.parts[0].paragraphs.flat().filter((s) => s.gap).map((s) => s.gap).join(',');
  if (gaps1 !== '1,2,3,4,5,6,7,8') fail(`Teil 1 content gaps must be 1–8, got ${gaps1}`);
  const gaps3 = content.parts[2].paragraphs.flat().filter((s) => s.gap).map((s) => s.gap).join(',');
  if (gaps3 !== '16,17,18,19,20,21,22,23') fail(`Teil 3 content gaps must be 16–23, got ${gaps3}`);
  if (/"example"/.test(JSON.stringify(content))) fail('content must not hold an example');
  if (content.parts[2].sentences.some((s) => s.key === t3.example?.answer)) fail('Teil 3: the example sentence must not be a choice');
  for (const [id, a] of Object.entries(solutions.answers)) if (!/^[a-j0]$/.test(a)) fail(`answer ${id} must be one letter or 0, got "${a}"`);
  return errors;
}

/** Answer key in item order, grouped by Teil. */
export function answerKeyC1(solutions) {
  return LESEN_C1_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
