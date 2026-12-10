// Goethe C1 Hören (format since 2024): source JSON (with answers, transcripts
// and the audio script) -> content (sent to users: tasks, audio file names)
// + solutions (server only: answers, evidence, transcripts, word counts, the
// media list), with the checks that must pass before anything is uploaded.
//
// Four Teile, 30 items, one recording per Teil (horen_teil1.m4a …
// horen_teil4.m4a; reading times, signals and the second playback are in
// the file, as for B2):
//   Teil 1  1–6   podcast, heard once: which of three things (a–c) does a
//                 statement belong to? (The source's example 0 is not shown.)
//   Teil 2  7–15  interview, heard twice: stimmt / stimmt nicht / dazu wird
//                 nichts gesagt
//   Teil 3 16–23  discussion in four Abschnitte, heard once: a–c
//   Teil 4 24–30  lecture, heard twice: a–c
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { audioFile, FORBIDDEN_HOEREN_KEYS } from './hoeren.mjs';

// Module time: the recordings take 35–38 minutes (Goethe: "ca. 40 Minuten");
// a few minutes more than the longest recording so that the time never runs
// out while a recording plays.
export const HOEREN_C1_MINUTES = 45;

// Version of a recording that was replaced under the same file name: the
// app asks for "<file>?v=<n>" so that no browser plays a cached old copy.
// Teil 1 v2: the introduction without the brand name.
export const AUDIO_VERSION = { 1: 2 };
const audioUrlFile = (teil) => (AUDIO_VERSION[teil] ? `${audioFile(teil)}?v=${AUDIO_VERSION[teil]}` : audioFile(teil));

export const HOEREN_C1_PARTS = [
  { teil: 1, kind: 'listen_who', items: [1, 6], plays: 1 },
  { teil: 2, kind: 'listen_mc', items: [7, 15], plays: 2 },
  { teil: 3, kind: 'listen_mc', items: [16, 23], plays: 1 },
  { teil: 4, kind: 'listen_mc', items: [24, 30], plays: 2 },
];

const keyed = (obj) => Object.entries(obj).map(([key, text]) => ({ key, text }));
const words = (text) => (text.match(/\S+/g) || []).length;
const joined = (transcript) => (transcript ?? []).map((r) => r.text).join(' ');
const voices = (speakers) => speakers.map((s) => ({ label: s.label, gender: s.gender, age: s.age }));

/** All items with their Teil (and Abschnitt in Teil 3). */
export function hoerenC1Items(src) {
  return [
    ...src.teil1.items.map((i) => ({ ...i, teil: 1 })),
    ...src.teil2.items.map((i) => ({ ...i, teil: 2 })),
    ...src.teil3.sections.flatMap((s) => s.items.map((i) => ({ ...i, teil: 3, section: s.abschnitt }))),
    ...src.teil4.items.map((i) => ({ ...i, teil: 4 })),
  ];
}

export function convertHoerenC1(src, { provider = 'goethe', level = 'c1', mediaPath, commonPath }) {
  const [p1, p2, p3, p4] = HOEREN_C1_PARTS;
  const { teil1: t1, teil2: t2, teil3: t3, teil4: t4 } = src;
  const base = (p, t) => ({
    teil: p.teil, kind: p.kind, situation: t.situation ?? '', task: '', plays: p.plays, audio: audioUrlFile(p.teil),
  });
  const mc = (i) => ({ id: i.id, kind: 'mc', stem: i.stem, options: keyed(i.options) });
  const content = {
    type: 'hoeren', provider, level, exam: src.exam, module: 'hoeren',
    durationMinutes: HOEREN_C1_MINUTES, itemCount: 30,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    parts: [
      { ...base(p1, t1),
        speakers: keyed(t1.objects).map((o) => ({ key: o.key, name: o.text, role: '' })),
        items: t1.items.map((i) => ({ id: i.id, kind: 'who', statement: i.statement })) },
      { ...base(p2, t2),
        items: t2.items.map((i) => ({ id: i.id, kind: 'mc', stem: i.statement, options: keyed(t2.optionLabels) })) },
      { ...base(p3, t3),
        sections: t3.sections.map((s) => ({ abschnitt: s.abschnitt, items: s.items.map((i) => i.id) })),
        items: t3.sections.flatMap((s) => s.items.map((i) => ({ ...mc(i), section: s.abschnitt }))) },
      { ...base(p4, t4), items: t4.items.map(mc) },
    ],
  };
  const all = hoerenC1Items(src);
  content.itemTeil = Object.fromEntries(all.map((i) => [i.id, i.teil]));

  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, i.answer])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    transcripts: {
      teil1: t1.transcript, teil2: t2.transcript,
      teil3: t3.sections.map((s) => ({ abschnitt: s.abschnitt, transcript: s.transcript })),
      teil4: t4.transcript,
    },
    wordCounts: {
      teil1: words(joined(t1.transcript)), teil2: words(joined(t2.transcript)),
      teil3: t3.sections.map((s) => words(joined(s.transcript))), teil4: words(joined(t4.transcript)),
    },
    media: [
      { file: audioFile(1), teil: 1, kind: 'Podcast', speakers: voices(t1.speakers) },
      { file: audioFile(2), teil: 2, kind: 'Interview', speakers: voices(t2.speakers) },
      { file: audioFile(3), teil: 3, kind: 'Diskussion (vier Abschnitte)', speakers: voices(t3.speakers) },
      { file: audioFile(4), teil: 4, kind: 'Vortrag', speakers: voices(t4.speakers) },
    ],
  };
  return { content, solutions };
}

function findForbidden(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => findForbidden(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      [...(FORBIDDEN_HOEREN_KEYS.includes(k) ? [`${path}.${k}`] : []), ...findForbidden(v, `${path}.${k}`)]);
  }
  return [];
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateHoerenC1(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src.teil1?.items || !src.teil2?.items || !src.teil3?.sections || !src.teil4?.items) {
    return ['teil1, teil2, teil4 with items and teil3 with sections must all exist'];
  }
  const all = hoerenC1Items(src);
  const ids = all.map((i) => i.id);
  const want = Array.from({ length: 30 }, (_, i) => String(i + 1));
  if (JSON.stringify(ids) !== JSON.stringify(want)) fail(`item ids must be 1–30 in order, got ${ids.join(',')}`);
  HOEREN_C1_PARTS.forEach((p) => {
    const got = all.filter((i) => i.teil === p.teil).map((i) => Number(i.id));
    if (got[0] !== p.items[0] || got[got.length - 1] !== p.items[1] || got.length !== p.items[1] - p.items[0] + 1) {
      fail(`Teil ${p.teil} must hold items ${p.items[0]}–${p.items[1]}`);
    }
  });
  const check = (item, keys, text) => {
    const where = `Teil ${item.teil} item ${item.id}`;
    if (!keys.includes(item.answer)) fail(`${where}: answer "${item.answer}" is not one of ${keys.join(', ')}`);
    if (!item.evidence) fail(`${where}: evidence missing`);
    else if (!text.includes(item.evidence)) fail(`${where}: evidence not found word for word in its transcript`);
  };

  // T1: three things a–c; example 0.
  const t1 = src.teil1;
  if (Object.keys(t1.objects ?? {}).join('') !== 'abc') fail('Teil 1: objects must be a, b, c');
  if (!t1.example || t1.example.id !== '0') fail('Teil 1: example 0 missing');
  else check({ ...t1.example, teil: 1 }, ['a', 'b', 'c'], joined(t1.transcript));
  t1.items.forEach((i) => check({ ...i, teil: 1 }, ['a', 'b', 'c'], joined(t1.transcript)));

  // T2: stimmt / stimmt nicht / dazu wird nichts gesagt.
  const labels = src.teil2.optionLabels ?? {};
  if (labels.a !== 'stimmt' || labels.b !== 'stimmt nicht' || !/nichts gesagt/.test(labels.c ?? '')) {
    fail('Teil 2: optionLabels must be a stimmt, b stimmt nicht, c dazu wird nichts gesagt');
  }
  for (const i of src.teil2.items) {
    // "dazu wird nichts gesagt" has no sentence to point to: no evidence needed.
    if (i.answer === 'c' && !i.evidence) continue;
    check({ ...i, teil: 2 }, ['a', 'b', 'c'], joined(src.teil2.transcript));
  }
  const nothing = src.teil2.items.filter((i) => i.answer === 'c').length;
  if (nothing < 1 || nothing > 4) fail(`Teil 2: 1–4 items should be "dazu wird nichts gesagt", got ${nothing}`);

  // T3: four Abschnitte with two items each; evidence in that Abschnitt.
  const secs = src.teil3.sections;
  if (secs.map((s) => s.abschnitt).join(',') !== '1,2,3,4') fail('Teil 3: Abschnitte must be 1–4');
  for (const s of secs) {
    if (s.items.length !== 2) fail(`Teil 3 Abschnitt ${s.abschnitt}: 2 items needed, got ${s.items.length}`);
    for (const i of s.items) check({ ...i, teil: 3 }, Object.keys(i.options ?? {}), joined(s.transcript));
  }
  // T4: a–c.
  for (const i of src.teil4.items) check({ ...i, teil: 4 }, Object.keys(i.options ?? {}), joined(src.teil4.transcript));
  for (const i of [...src.teil3.sections.flatMap((s) => s.items), ...src.teil4.items]) {
    if (Object.keys(i.options ?? {}).join('') !== 'abc') fail(`item ${i.id}: options must be a–c`);
  }

  // Speakers named in transcripts must be declared.
  const declared = (t, rows, label) => {
    const known = new Set(t.speakers.map((s) => s.label));
    for (const r of rows) if (!known.has(r.speaker)) fail(`${label}: speaker "${r.speaker}" not declared`);
  };
  declared(t1, t1.transcript, 'Teil 1');
  declared(src.teil2, src.teil2.transcript, 'Teil 2');
  declared(src.teil3, secs.flatMap((s) => s.transcript), 'Teil 3');
  declared(src.teil4, src.teil4.transcript, 'Teil 4');

  for (const p of findForbidden(content)) fail(`content contains forbidden key ${p}`);
  const cj = JSON.stringify(content);
  if (cj.includes('"example"')) fail('content must not hold an example');
  for (const i of all) if (i.evidence && cj.includes(i.evidence)) fail(`content contains the evidence of item ${i.id}`);
  if (Object.keys(solutions.answers).length !== 30) fail('solutions must have 30 answers');
  for (const [id, a] of Object.entries(solutions.answers)) if (!/^[abc]$/.test(a)) fail(`answer ${id} must be a, b or c, got "${a}"`);
  if (!/^[A-Za-z0-9_-]{32,}\/$/.test((content.mediaPath ?? '').split('/').slice(2).join('/'))) {
    fail(`mediaPath must be <provider>/<level>/<random, 32+ URL-safe chars>/, got ${content.mediaPath}`);
  }
  return errors;
}

/** Answer key in item order, grouped by Teil. */
export function hoerenC1AnswerKey(solutions) {
  return HOEREN_C1_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
