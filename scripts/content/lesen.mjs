// Goethe B2 Lesen: source JSON (with answers) -> content (sent to users, no
// answers) + solutions (server only), with the checks that must pass before
// anything is uploaded.
//
// The source files and the generated output contain answers and must never
// be committed: they live in content-src/ and content-out/ (gitignored).

// Media root of the mobile app (lib/core/media_config.dart, kMediaBaseUrl).
export const MEDIA_BASE = 'https://media.germanexamprep.org/audios/';

export const LESEN_MINUTES = 65;

// Fixed task sentences, shown after the situation sentence of each Teil.
export const LESEN_PARTS = [
  { teil: 1, kind: 'match_persons', minutes: 18, items: [1, 9],
    task: 'Zu welcher Person passen die Aussagen? Die Personen können mehrmals gewählt werden.' },
  { teil: 2, kind: 'gap_sentences', minutes: 12, items: [10, 15],
    task: 'Welche Sätze passen in die Lücken? Zwei Sätze passen nicht.' },
  { teil: 3, kind: 'mc_article', minutes: 12, items: [16, 21],
    task: 'Wählen Sie bei jeder Aufgabe die richtige Lösung.' },
  { teil: 4, kind: 'match_headings_opinions', minutes: 12, items: [22, 27],
    task: 'Welcher Beitrag passt zu welcher Überschrift? Ein Beitrag passt nicht.' },
  { teil: 5, kind: 'match_sections', minutes: 6, items: [28, 30],
    task: 'Welche Überschrift passt zu welchem Paragrafen? Vier Überschriften passen nicht.' },
];

// Keys that must never appear anywhere in content.
export const FORBIDDEN_CONTENT_KEYS = ['answer', 'answers', 'evidence', 'distractors', 'unused',
  'imageBrief', 'gender', 'age', 'solutions', 'correct', 'wordCounts'];

const keyed = (obj) => Object.entries(obj).map(([key, text]) => ({ key, text }));
const paragraphs = (text) => text.split('\n\n');
const words = (text) => (text.match(/\S+/g) || []).length;

/** "[10]" markers in a text -> [{text}, {gap: "10"}, ...] per paragraph. */
export function gapParagraphs(text) {
  return paragraphs(text).map((p) => {
    const out = [];
    let last = 0;
    for (const m of p.matchAll(/\[(\d+)\]/g)) {
      if (m.index > last) out.push({ text: p.slice(last, m.index) });
      out.push({ gap: m[1] });
      last = m.index + m[0].length;
    }
    if (last < p.length) out.push({ text: p.slice(last) });
    return out;
  });
}

export function convertLesen(src, { provider = 'goethe', level = 'b2', mediaPath }) {
  const [p1, p2, p3, p4, p5] = LESEN_PARTS;
  const t1 = src.teil1, t2 = src.teil2, t3 = src.teil3, t4 = src.teil4, t5 = src.teil5;
  const part = (p, t, rest) => ({
    teil: p.teil, kind: p.kind, recommendedMinutes: p.minutes,
    situation: t.situation, task: p.task, ...rest,
  });

  const content = {
    type: 'lesen', provider, level, exam: src.exam, module: 'lesen',
    durationMinutes: LESEN_MINUTES, itemCount: 30,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [
      part(p1, t1, {
        persons: t1.persons.map((p) => ({
          key: p.key, name: p.name, text: p.text,
          image: `lesen_teil1_image${p.key}.jpg`, imageAlt: '',
        })),
        items: t1.items.map((i) => ({ id: i.id, statement: i.statement })),
      }),
      part(p2, t2, {
        title: t2.title, lead: t2.lead, image: 'lesen_teil2_image.jpg', imageAlt: '',
        paragraphs: gapParagraphs(t2.text),
        sentences: keyed(t2.sentences),
        items: t2.items.map((i) => ({ id: i.id })),
      }),
      part(p3, t3, {
        title: t3.title, lead: t3.lead, image: 'lesen_teil3_image.jpg', imageAlt: '',
        paragraphs: paragraphs(t3.text),
        items: t3.items.map((i) => ({ id: i.id, stem: i.stem, options: keyed(i.options) })),
      }),
      part(p4, t4, {
        opinions: t4.opinions.map((o) => ({ key: o.key, text: o.text, signature: o.signature })),
        items: t4.items.map((i) => ({ id: i.id, heading: i.heading })),
      }),
      part(p5, t5, {
        documentTitle: t5.documentTitle,
        headings: keyed(t5.headings),
        items: t5.items.map((i) => ({ id: i.id, section: i.section, text: i.text })),
      }),
    ],
  };

  const all = [t1, t2, t3, t4, t5].flatMap((t, n) => t.items.map((i) => ({ ...i, teil: n + 1 })));
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, i.answer])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    wordCounts: {
      teil1: t1.persons.reduce((n, p) => n + words(p.text), 0),
      teil2: words(t2.text.replace(/\[\d+\]/g, '')),
      teil3: words(t3.text),
      teil4: t4.opinions.reduce((n, o) => n + words(o.text), 0),
      teil5: t5.items.reduce((n, i) => n + words(i.text), 0),
    },
    media: [
      ...t1.persons.map((p) => ({ file: `lesen_teil1_image${p.key}.jpg`, teil: 1, person: p.key, imageBrief: p.imageBrief ?? '' })),
      { file: 'lesen_teil2_image.jpg', teil: 2, imageBrief: t2.imageBrief ?? '' },
      { file: 'lesen_teil3_image.jpg', teil: 3, imageBrief: t3.imageBrief ?? '' },
    ],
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
export function validateLesen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const t = [src.teil1, src.teil2, src.teil3, src.teil4, src.teil5];
  if (t.some((x) => !x)) return ['teil1 … teil5 must all exist'];

  // 30 items, 1–30, in order and per Teil range.
  const ids = t.flatMap((x) => x.items.map((i) => i.id));
  const want = Array.from({ length: 30 }, (_, i) => String(i + 1));
  if (JSON.stringify(ids) !== JSON.stringify(want)) fail(`item ids must be 1–30 in order, got ${ids.join(',')}`);
  LESEN_PARTS.forEach((p, n) => {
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
  const byKey = (list) => Object.fromEntries(list.map((x) => [x.key, x]));

  // T1: answer is a person; evidence in that person's text.
  const persons = byKey(src.teil1.persons);
  src.teil1.items.forEach((i) => check(1, i, Object.keys(persons), persons[i.answer]?.text));

  // T2: answer is a sentence; evidence in the article; markers; 2 unused.
  const sKeys = Object.keys(src.teil2.sentences);
  src.teil2.items.forEach((i) => check(2, i, sKeys, src.teil2.text));
  for (const i of src.teil2.items) {
    const n = src.teil2.text.split(`[${i.id}]`).length - 1;
    if (n !== 1) fail(`Teil 2: marker [${i.id}] appears ${n} times in the text`);
  }
  const a2 = src.teil2.items.map((i) => i.answer);
  if (new Set(a2).size !== a2.length) fail('Teil 2: each sentence may be used only once');
  const unused2 = sKeys.filter((k) => !a2.includes(k));
  if (unused2.length !== 2) fail(`Teil 2: exactly 2 sentences must stay unused, got ${unused2.join(',') || 'none'}`);
  if (src.teil2.distractors && JSON.stringify([...src.teil2.distractors].sort()) !== JSON.stringify(unused2)) {
    fail(`Teil 2: distractors ${src.teil2.distractors} do not match unused sentences ${unused2}`);
  }

  // T3: answer is one of the item's options; evidence in the article.
  src.teil3.items.forEach((i) => check(3, i, Object.keys(i.options), src.teil3.text));

  // T4: answer is an opinion; evidence in that opinion; 6 unique + 1 unused.
  const ops = byKey(src.teil4.opinions);
  src.teil4.items.forEach((i) => check(4, i, Object.keys(ops), ops[i.answer]?.text));
  const a4 = src.teil4.items.map((i) => i.answer);
  if (new Set(a4).size !== 6) fail('Teil 4: the 6 answers must be different opinions');
  const unused4 = Object.keys(ops).filter((k) => !a4.includes(k));
  if (unused4.length !== 1) fail(`Teil 4: exactly 1 opinion must stay unused, got ${unused4.join(',')}`);
  if (src.teil4.unused && unused4.join('') !== String(src.teil4.unused)) fail(`Teil 4: unused should be ${src.teil4.unused}, is ${unused4}`);

  // T5: answer is a heading; evidence in the item's own section; 3 unique + 4 unused.
  const hKeys = Object.keys(src.teil5.headings);
  src.teil5.items.forEach((i) => check(5, i, hKeys, i.text));
  const a5 = src.teil5.items.map((i) => i.answer);
  if (new Set(a5).size !== 3) fail('Teil 5: the 3 answers must be different headings');
  const unused5 = hKeys.filter((k) => !a5.includes(k));
  if (unused5.length !== 4) fail(`Teil 5: exactly 4 headings must stay unused, got ${unused5.join(',')}`);
  if (src.teil5.unused && JSON.stringify([...src.teil5.unused].sort()) !== JSON.stringify(unused5)) {
    fail(`Teil 5: unused should be ${src.teil5.unused}, is ${unused5}`);
  }

  // Output: no answer data in content; solutions complete.
  for (const p of findForbidden(content)) fail(`content contains forbidden key ${p}`);
  if (Object.keys(solutions.answers).length !== 30) fail('solutions must have 30 answers');
  if (Object.keys(solutions.evidence).length !== 30) fail('solutions must have 30 evidence sentences');
  const gaps = content.parts[1].paragraphs.flat().filter((s) => s.gap).map((s) => s.gap);
  if (gaps.join(',') !== '10,11,12,13,14,15') fail(`Teil 2 content gaps must be 10–15, got ${gaps}`);
  if (/\[\d+\]/.test(JSON.stringify(content.parts[1].paragraphs))) fail('Teil 2 content still has [n] markers');
  return errors;
}

/** Answer key in item order, grouped by Teil: "cadbacdab caebdh …". */
export function answerKey(solutions) {
  return LESEN_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
