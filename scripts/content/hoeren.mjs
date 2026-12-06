// Goethe B2 Hören: source JSON (with answers and transcripts) -> content
// (sent to users: tasks, speakers, audio file names, timing) + solutions
// (server only: answers, evidence, transcripts, word counts, the media list
// for producing the audio and pictures), with the checks that must pass
// before anything is uploaded.
//
// Source files and generated output contain answers and transcripts and
// must never be committed: they live in content-src/ and content-out/
// (gitignored).
import { MEDIA_BASE } from './lesen.mjs';

// One recording per Teil (horen_teil1.m4a … horen_teil4.m4a), produced like
// the real exam recording: narrator, reading times as silence, signals,
// Teil 1's five texts one after another, and the second playback of Teil 2
// and 4 are all inside the file. The app plays each file once from start to
// end; it does not run reading times, signals or repeats itself.
//
// Server cap for an attempt (web-submit): Hören has no module timer. The
// four files take about 40 minutes (see HOEREN_PARTS); the cap leaves room
// for restarting the longest Teil after a reload and the check time. After
// the cap (+ the 2-minute grace of web-submit) only the saved answers count.
export const HOEREN_CAP_MINUTES = 65;

// Check time after the last file of the module, then automatic submit.
export const HOEREN_CHECK_SEC = 60;

// Official timing per Teil. readSec/plays/betweenSec are not used by the app:
// they are what the recording contains (reading time before listening,
// number of playbacks, pause between them), for the production script.
export const HOEREN_PARTS = [
  { teil: 1, kind: 'listen_rf_mc', items: [1, 10], readSec: 15, plays: 1, betweenSec: 0,
    task: 'Sie hören fünf kurze Texte. Sie hören jeden Text einmal. Zu jedem Text lösen Sie zwei Aufgaben. Wählen Sie bei jeder Aufgabe die richtige Lösung.' },
  { teil: 2, kind: 'listen_mc', items: [11, 16], readSec: 90, plays: 2, betweenSec: 15,
    task: 'Sie hören den Text zweimal. Wählen Sie bei jeder Aufgabe die richtige Lösung.' },
  { teil: 3, kind: 'listen_who', items: [17, 22], readSec: 60, plays: 1, betweenSec: 0,
    task: 'Sie hören den Text einmal. Wer sagt was? Ordnen Sie die Aussagen zu.' },
  { teil: 4, kind: 'listen_mc', items: [23, 30], readSec: 90, plays: 2, betweenSec: 20,
    task: 'Sie hören den Text zweimal. Wählen Sie bei jeder Aufgabe die richtige Lösung.' },
];

// Keys that must never appear anywhere in Hören content.
export const FORBIDDEN_HOEREN_KEYS = ['answer', 'answers', 'evidence', 'transcript', 'transcripts', 'gender', 'age',
  'imageBrief', 'sfx', 'solutions', 'correct', 'wordCounts'];

const RF = { richtig: 'r', falsch: 'f' };
const keyed = (obj) => Object.entries(obj).map(([key, text]) => ({ key, text }));
const words = (text) => (text.match(/\S+/g) || []).length;
const joined = (transcript) => transcript.map((r) => r.text).join(' ');
const voices = (speakers) => speakers.map((s) => ({ label: s.label, gender: s.gender, age: s.age }));

export const audioFile = (teil) => `horen_teil${teil}.m4a`;
export const imageFile = (key) => `horen_teil3_image${key}.jpg`;

export function convertHoeren(src, { provider = 'goethe', level = 'b2', mediaPath, commonPath }) {
  const [p1, p2, p3, p4] = HOEREN_PARTS;
  const t1 = src.teil1, t2 = src.teil2, t3 = src.teil3, t4 = src.teil4;
  // plays: only for the instructions shown ("Sie hören … zweimal").
  const base = (p, situation) => ({
    teil: p.teil, kind: p.kind, situation: situation ?? '', task: p.task, plays: p.plays, audio: audioFile(p.teil),
  });
  const mc = (i) => ({ id: i.id, kind: 'mc', stem: i.stem, options: keyed(i.options) });

  const content = {
    type: 'hoeren', provider, level, exam: src.exam, module: 'hoeren',
    durationMinutes: HOEREN_CAP_MINUTES, itemCount: 30, checkSec: HOEREN_CHECK_SEC,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    parts: [
      { ...base(p1),
        texts: t1.texts.map((t) => ({
          id: t.id,
          items: t.items.map((i) => i.kind === 'rf'
            ? { id: i.id, kind: 'rf', statement: i.statement }
            : mc(i)),
        })) },
      { ...base(p2, t2.situation), items: t2.items.map(mc) },
      { ...base(p3, t3.situation),
        speakers: t3.speakers.map((s) => ({ key: s.key, name: s.label, role: s.role ?? '', image: imageFile(s.key) })),
        items: t3.items.map((i) => ({ id: i.id, kind: 'who', statement: i.statement })) },
      { ...base(p4, t4.situation), items: t4.items.map(mc) },
    ],
  };
  // Item -> Teil, used by the database to keep finished Teile unchanged.
  content.itemTeil = Object.fromEntries(hoerenItems(src).map((i) => [i.id, i.teil]));

  const all = hoerenItems(src);
  const answer = (i) => (i.kind === 'rf' ? RF[i.answer] ?? i.answer : i.answer);
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, answer(i)])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    transcripts: {
      teil1: t1.texts.map((t) => ({ text: t.id, kind: t.kind, transcript: t.transcript })),
      teil2: t2.transcript, teil3: t3.transcript, teil4: t4.transcript,
    },
    wordCounts: {
      teil1: t1.texts.map((t) => words(joined(t.transcript))),
      teil2: words(joined(t2.transcript)), teil3: words(joined(t3.transcript)), teil4: words(joined(t4.transcript)),
    },
    // What has to be produced and uploaded: one recording per Teil (with the
    // voices and kinds of text in it) and the Teil 3 pictures.
    media: [
      { file: audioFile(1), teil: 1, kind: 'Fünf kurze Texte', texts: t1.texts.map((t) => ({ text: t.id, kind: t.kind, speakers: voices(t.speakers), sfx: t.sfx ?? '' })) },
      { file: audioFile(2), teil: 2, kind: 'Interview', speakers: voices(t2.speakers), sfx: t2.sfx ?? '' },
      { file: audioFile(3), teil: 3, kind: 'Gespräch', speakers: voices(t3.speakers), sfx: t3.sfx ?? '' },
      { file: audioFile(4), teil: 4, kind: 'Vortrag', speakers: voices(t4.speakers), sfx: t4.sfx ?? '' },
      ...t3.speakers.map((s) => ({ file: imageFile(s.key), teil: 3, speaker: s.key, imageBrief: s.imageBrief ?? '', format: 'JPG, max. 200 KB' })),
    ],
  };
  return { content, solutions };
}

/** All items with their Teil and kind ('rf', 'mc', 'who'). */
export function hoerenItems(src) {
  return [
    ...src.teil1.texts.flatMap((t) => t.items.map((i) => ({ ...i, teil: 1, text: t.id }))),
    ...src.teil2.items.map((i) => ({ ...i, teil: 2, kind: 'mc' })),
    ...src.teil3.items.map((i) => ({ ...i, teil: 3, kind: 'who' })),
    ...src.teil4.items.map((i) => ({ ...i, teil: 4, kind: 'mc' })),
  ];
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
export function validateHoeren(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!src.teil1?.texts || !src.teil2 || !src.teil3 || !src.teil4) return ['teil1.texts and teil2 … teil4 must all exist'];

  // 30 items, 1–30, in order and per Teil range.
  const all = hoerenItems(src);
  const ids = all.map((i) => i.id);
  const want = Array.from({ length: 30 }, (_, i) => String(i + 1));
  if (JSON.stringify(ids) !== JSON.stringify(want)) fail(`item ids must be 1–30 in order, got ${ids.join(',')}`);
  HOEREN_PARTS.forEach((p) => {
    const got = all.filter((i) => i.teil === p.teil).map((i) => Number(i.id));
    if (got[0] !== p.items[0] || got[got.length - 1] !== p.items[1] || got.length !== p.items[1] - p.items[0] + 1) {
      fail(`Teil ${p.teil} must hold items ${p.items[0]}–${p.items[1]}`);
    }
  });

  const check = (item, keys, texts) => {
    const where = `Teil ${item.teil} item ${item.id}`;
    if (!keys.includes(item.answer)) fail(`${where}: answer "${item.answer}" is not one of ${keys.join(', ')}`);
    if (!item.evidence) fail(`${where}: evidence missing`);
    else if (!texts.some((t) => t.includes(item.evidence))) fail(`${where}: evidence not found word for word in its transcript`);
  };

  // T1: five texts, each one richtig/falsch item then one a/b/c item; no example.
  if (src.teil1.texts.length !== 5) fail(`Teil 1 must have 5 texts, got ${src.teil1.texts.length}`);
  src.teil1.texts.forEach((t, n) => {
    if (String(t.id) !== String(n + 1)) fail(`Teil 1 text ${n + 1} has id ${t.id}`);
    const kinds = t.items.map((i) => i.kind).join(',');
    if (kinds !== 'rf,mc') fail(`Teil 1 text ${t.id}: items must be one rf then one mc, got ${kinds}`);
    for (const i of t.items) {
      check({ ...i, teil: 1 }, i.kind === 'rf' ? Object.keys(RF) : Object.keys(i.options ?? {}), [joined(t.transcript)]);
    }
  });

  // T2/T4: a/b/c; evidence anywhere in the transcript.
  for (const [n, t] of [[2, src.teil2], [4, src.teil4]]) {
    for (const i of t.items) check({ ...i, teil: n }, Object.keys(i.options ?? {}), [joined(t.transcript)]);
  }

  // T3: three speakers (moderator + 2 guests); answer is a speaker; evidence in
  // that speaker's own lines. A speaker may be the answer more than once.
  const sp = src.teil3.speakers.map((s) => s.key);
  if (sp.join('') !== 'abc') fail(`Teil 3 speakers must be a, b, c, got ${sp.join(',')}`);
  for (const r of src.teil3.transcript) if (!sp.includes(r.speaker)) fail(`Teil 3 transcript: unknown speaker ${r.speaker}`);
  for (const i of src.teil3.items) {
    const lines = src.teil3.transcript.filter((r) => r.speaker === i.answer).map((r) => r.text);
    check({ ...i, teil: 3 }, sp, lines);
  }

  // Speakers named in transcripts must be declared.
  const declared = (t, label) => {
    const known = new Set(t.speakers.map((s) => s.label));
    for (const r of t.transcript) if (!known.has(r.speaker)) fail(`${label}: speaker "${r.speaker}" not declared`);
  };
  src.teil1.texts.forEach((t) => declared(t, `Teil 1 text ${t.id}`));
  declared(src.teil2, 'Teil 2');
  declared(src.teil4, 'Teil 4');

  // Output: no answer data or transcripts in content; solutions complete.
  for (const p of findForbidden(content)) fail(`content contains forbidden key ${p}`);
  const cj = JSON.stringify(content);
  for (const i of all) if (i.evidence && cj.includes(i.evidence)) fail(`content contains the evidence of item ${i.id}`);
  if (Object.keys(solutions.answers).length !== 30) fail('solutions must have 30 answers');
  if (Object.keys(solutions.evidence).length !== 30) fail('solutions must have 30 evidence sentences');
  for (const [id, a] of Object.entries(solutions.answers)) if (!/^[a-z]$/.test(a)) fail(`answer ${id} must be one letter, got "${a}"`);
  if (!/^[A-Za-z0-9_-]{32,}\/$/.test((content.mediaPath ?? '').split('/').slice(2).join('/'))) {
    fail(`mediaPath must be <provider>/<level>/<random, 32+ URL-safe chars>/, got ${content.mediaPath}`);
  }
  return errors;
}

/** Answer key in item order, grouped by Teil: "fbrcrarcfb cacbab …". */
export function hoerenAnswerKey(solutions) {
  return HOEREN_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
