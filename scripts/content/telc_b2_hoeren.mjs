// telc Deutsch B2 Hörverstehen: source JSON (telc_b2_examN_hoeren.json, with
// answers, transcripts and the audio script) -> content (sent to users:
// tasks, statements, audio file names) + solutions (server only: answers,
// evidence, transcripts, word counts, voices), with the checks that must
// pass before anything is uploaded.
//
// Three Teile, items 41–60, richtig/falsch, every text heard once (no repeat):
//   Teil 1 41–45  news: five statements (filler news without an item)
//   Teil 2 46–55  a longer conversation/interview, ten statements
//   Teil 3 56–60  five short texts (e.g. phone messages); the context sentence
//                 before each text is only in the recording, never printed
// One recording per Teil (horen_teil1.m4a … horen_teil3.m4a) with reading
// times, signals and pauses inside; the exam name is not spoken (the file
// starts "Hörverstehen, Teil 1."). Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { audioFile, FORBIDDEN_HOEREN_KEYS } from './hoeren.mjs';
import { TELC_B2_MAX, weightsOf, words, findForbidden, itemsOf, checkRange, hasExample } from './telc_b2_common.mjs';

// Module time: telc gives "ca. 20 Minuten" (the official recording runs
// 18:28). With the length of the three recordings (audioSeconds, from the
// produced files) the clock is that plus a buffer of a few seconds, rounded
// up to whole minutes; without it, 20 minutes.
export const TELC_HOEREN_MINUTES = 20;
export const TELC_HOEREN_BUFFER_SEC = 10;
export const telcHoerenMinutes = (audioSeconds) =>
  (Number(audioSeconds) > 0 ? Math.ceil((Number(audioSeconds) + TELC_HOEREN_BUFFER_SEC) / 60) : TELC_HOEREN_MINUTES);

export const TELC_HOEREN_PARTS = [
  { teil: 1, kind: 'listen_rf', items: [41, 45] },
  { teil: 2, kind: 'listen_rf', items: [46, 55] },
  { teil: 3, kind: 'listen_rf', items: [56, 60] },
];
const FORBIDDEN = [...FORBIDDEN_HOEREN_KEYS, 'trap', 'lure', 'context', 'audioScript', 'channel'];
const SFX = ['signal', 'nachrichten-jingle', 'telefon-ton'];
const AGES = ['jung', 'mittel', 'älter'];
const joined = (rows) => (rows ?? []).map((r) => r.text ?? '').join(' ');
const voices = (speakers) => (speakers ?? []).map((s) => ({ label: s.label, gender: s.gender, age: s.age, ...(s.channel ? { channel: s.channel } : {}) }));

export function convertTelcHoeren(src, { provider = 'telc', level = 'b2', mediaPath, commonPath, audioSeconds }) {
  const teile = [src.teil1, src.teil2, src.teil3];
  const content = {
    type: 'hoeren', provider, level, exam: src.exam, module: 'hoeren',
    durationMinutes: telcHoerenMinutes(audioSeconds), itemCount: 20, maxPoints: TELC_B2_MAX.hoeren,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    parts: TELC_HOEREN_PARTS.map((p, n) => {
      const t = teile[n] ?? {};
      return {
        teil: p.teil, kind: p.kind, situation: t.situation ?? '', rubric: t.rubric ?? '',
        ...(t.readingNote ? { readingNote: t.readingNote } : {}),
        // What the app shows above the tasks (rubric and reading note).
        task: [t.rubric, t.readingNote].filter((x) => String(x ?? '').trim()).join(' '),
        plays: 1, audio: audioFile(p.teil),
        options: [{ key: 'r', text: t.optionLabels?.r ?? 'richtig' }, { key: 'f', text: t.optionLabels?.f ?? 'falsch' }],
        items: itemsOf(t).map((i) => ({ id: i.id, kind: 'rf', statement: i.statement })),
      };
    }),
  };
  const all = teile.flatMap((t, n) => itemsOf(t).map((i) => ({ ...i, teil: n + 1 })));
  content.itemTeil = Object.fromEntries(all.map((i) => [i.id, i.teil]));
  const t3 = src.teil3 ?? {};
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    weights: weightsOf('hoeren'),
    maxPoints: TELC_B2_MAX.hoeren,
    transcripts: {
      teil1: src.teil1?.transcript ?? [], teil2: src.teil2?.transcript ?? [],
      teil3: (t3.texts ?? []).map((x) => ({ item: String(x.item), context: x.context, speaker: x.speaker, text: x.text })),
    },
    wordCounts: {
      teil1: words(joined(src.teil1?.transcript)), teil2: words(joined(src.teil2?.transcript)),
      teil3: words(joined(t3.texts)),
    },
    media: TELC_HOEREN_PARTS.map((p, n) => ({ file: audioFile(p.teil), teil: p.teil, speakers: voices(teile[n]?.speakers) })),
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcHoeren(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const teile = [src.teil1, src.teil2, src.teil3];
  if (teile.some((t) => !t?.items)) return ['teil1, teil2 and teil3 with items must all exist'];
  if (src.teil4) fail('telc B2 Hörverstehen has three Teile: teil4 is not expected');
  const [i1, i2, i3] = teile.map(itemsOf);
  checkRange(fail, 'Teil 1', i1, 41, 45);
  checkRange(fail, 'Teil 2', i2, 46, 55);
  checkRange(fail, 'Teil 3', i3, 56, 60);

  teile.forEach((t, n) => {
    const teil = n + 1;
    if (!t.rubric?.trim()) fail(`Teil ${teil}: rubric missing`);
    if (teil < 3 && !t.readingNote?.trim()) fail(`Teil ${teil}: readingNote missing`);
    if (teil === 3 && t.readingNote) fail('Teil 3: no readingNote (there is no reading time)');
    if (t.optionLabels && (t.optionLabels.r !== 'richtig' || t.optionLabels.f !== 'falsch')) fail(`Teil ${teil}: optionLabels must be r richtig, f falsch`);
    const known = new Set((t.speakers ?? []).map((s) => s.label));
    if (!known.size) fail(`Teil ${teil}: speakers missing`);
    for (const s of t.speakers ?? []) {
      if (!['f', 'm'].includes(s.gender)) fail(`Teil ${teil} speaker ${s.label}: gender must be f or m`);
      if (!AGES.includes(s.age)) fail(`Teil ${teil} speaker ${s.label}: age must be jung, mittel or älter`);
      if (s.channel && s.channel !== 'telefon') fail(`Teil ${teil} speaker ${s.label}: channel can only be "telefon"`);
    }
    const rows = teil === 3 ? (t.texts ?? []) : (t.transcript ?? []);
    for (const r of rows) if (!known.has(r.speaker)) fail(`Teil ${teil}: speaker "${r.speaker}" not declared`);
    // The recording script: say (declared speaker), pause, sfx; heard once; no exam name.
    const script = t.audioScript ?? [];
    if (!script.length) fail(`Teil ${teil}: audioScript missing`);
    for (const [k, s] of script.entries()) {
      if (s.type === 'say') {
        if (!known.has(s.speaker)) fail(`Teil ${teil} audioScript ${k}: speaker "${s.speaker}" not declared`);
        if (!String(s.text ?? '').trim()) fail(`Teil ${teil} audioScript ${k}: empty text`);
        if (/\btelc\b|Übungstest|Modelltest/i.test(s.text ?? '')) fail(`Teil ${teil} audioScript ${k}: the exam name must not be spoken`);
      } else if (s.type === 'pause') {
        if (!(Number(s.seconds) > 0)) fail(`Teil ${teil} audioScript ${k}: pause needs seconds`);
      } else if (s.type === 'sfx') {
        if (!SFX.includes(s.desc)) fail(`Teil ${teil} audioScript ${k}: sfx must be one of ${SFX.join(', ')}`);
      } else fail(`Teil ${teil} audioScript ${k}: type must be say, pause or sfx`);
    }
    const first = script.find((s) => s.type === 'say');
    if (first && !String(first.text ?? '').startsWith(`Hörverstehen, Teil ${teil}.`)) fail(`Teil ${teil}: the recording must start "Hörverstehen, Teil ${teil}."`);
    for (const i of itemsOf(t)) {
      if (!['r', 'f'].includes(i.answer)) fail(`Teil ${teil} item ${i.id}: answer must be r or f, got "${i.answer}"`);
      if (!i.statement?.trim()) fail(`Teil ${teil} item ${i.id}: statement missing`);
    }
  });

  // Teil 1: news 1–6 (filler news without an item); every item in one news; evidence there.
  const rows1 = src.teil1.transcript ?? [];
  // The opening and closing lines of the broadcast ("Nachrichten.", "Das waren
  // die Nachrichten …") belong to no news and carry no number.
  const news = [...new Set(rows1.filter((r) => r.news != null).map((r) => r.news))];
  if (news.some((n) => !Number.isInteger(n) || n < 1 || n > 6)) fail(`Teil 1: transcript news must be numbers 1–6, got ${news.join(',')}`);
  for (const r of rows1) if (r.news == null && r.item != null) fail(`Teil 1: a transcript row with item ${r.item} needs its news number`);
  for (const i of i1) {
    const ns = new Set(rows1.filter((r) => r.item != null && String(r.item) === i.id).map((r) => r.news));
    if (ns.size > 1) fail(`Teil 1 item ${i.id}: belongs to more than one news`);
  }
  for (const i of i1) {
    const rows = rows1.filter((r) => r.item != null && String(r.item) === i.id);
    if (!rows.length) fail(`Teil 1 item ${i.id}: no news in the transcript`);
    if (!i.evidence) fail(`Teil 1 item ${i.id}: evidence missing`);
    else if (!joined(rows).includes(i.evidence)) fail(`Teil 1 item ${i.id}: evidence not found word for word in its news`);
  }
  // Teil 2: evidence in the conversation.
  const text2 = joined(src.teil2.transcript);
  if (!text2.trim()) fail('Teil 2: transcript missing');
  for (const i of i2) {
    if (!i.evidence) fail(`Teil 2 item ${i.id}: evidence missing`);
    else if (!text2.includes(i.evidence)) fail(`Teil 2 item ${i.id}: evidence not found word for word in the transcript`);
  }
  // Teil 3: one text per item, with a context sentence (spoken, not printed).
  const texts3 = src.teil3.texts ?? [];
  if (texts3.map((x) => String(x.item)).join(',') !== i3.map((i) => i.id).join(',')) fail('Teil 3: one text per item (texts[].item = 56–60)');
  for (const i of i3) {
    const x = texts3.find((t) => String(t.item) === i.id);
    if (!x?.context?.trim()) fail(`Teil 3 item ${i.id}: context sentence missing`);
    if (!i.evidence) fail(`Teil 3 item ${i.id}: evidence missing`);
    else if (!String(x?.text ?? '').includes(i.evidence)) fail(`Teil 3 item ${i.id}: evidence not found word for word in its text`);
  }

  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  const cj = JSON.stringify(content);
  for (const x of texts3) if (x.context && cj.includes(JSON.stringify(x.context).slice(1, -1))) fail(`content contains the Teil 3 context of item ${x.item}`);
  for (const i of [...i1, ...i2, ...i3]) if (i.evidence && cj.includes(JSON.stringify(i.evidence).slice(1, -1))) fail(`content contains the evidence of item ${i.id}`);
  if (Object.keys(solutions.answers).length !== 20) fail('solutions must have 20 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_B2_MAX.hoeren) fail(`weights must add up to ${TELC_B2_MAX.hoeren}, got ${sum}`);
  return errors;
}

export function telcHoerenKey(solutions) {
  return TELC_HOEREN_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
