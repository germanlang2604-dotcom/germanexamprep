// telc Deutsch C1 Hörverstehen: source JSON (telc_c1_examN_hoeren.json, with
// answers, transcripts and the audio script) -> content (sent to users:
// tasks, statements, slides, audio file names) + solutions (server only),
// with the checks that must pass before anything is uploaded.
//
// Three Teile, items 47–74, every text heard once:
//   Teil 1 47–54  eight speakers, ten statements (a–j, alphabetical by first
//                 word); each statement at most once, two unused
//   Teil 2 55–64  radio interview, multiple choice (a–c)
//   Teil 3 65–74  lecture; the hand-out slides have ten gaps {65}…{74} for
//                 short notes (scored 2/1/0 against key points)
// One recording per Teil with reading times, signals and pauses inside; the
// exam name is not spoken. The recording ends with "Ende des Subtests
// Hörverstehen." (no transfer time: the exam is taken on the computer).
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { audioFile, FORBIDDEN_HOEREN_KEYS } from './hoeren.mjs';
import { keyed, words, letters, findForbidden, itemsOf, checkRange, hasExample } from './telc_b2_common.mjs';
import { TELC_C1_MAX, c1WeightsOf, checkSpread, keysOf, AGES } from './telc_c1_common.mjs';

// Module time: telc gives "ca. 40 Minuten". With the length of the three
// recordings the clock is that plus a few seconds, rounded up to minutes.
export const TELC_C1_HOEREN_MINUTES = 40;
const BUFFER_SEC = 10;
export const telcC1HoerenMinutes = (audioSeconds) =>
  (Number(audioSeconds) > 0 ? Math.ceil((Number(audioSeconds) + BUFFER_SEC) / 60) : TELC_C1_HOEREN_MINUTES);

export const TELC_C1_HOEREN_PARTS = [
  { teil: 1, kind: 'listen_match', items: [47, 54], readingSeconds: 60 },
  { teil: 2, kind: 'listen_mc', items: [55, 64], readingSeconds: 180 },
  { teil: 3, kind: 'listen_notes', items: [65, 74], readingSeconds: 60 },
];
export const INFO_TYPES = ['wirkung', 'zahl', 'begruendung', 'begriff', 'faktoren', 'beispiel', 'vorteil', 'ort', 'methode',
  'merkmale', 'vergleich', 'zeitpunkt', 'bewertung'];
const FORBIDDEN = [...FORBIDDEN_HOEREN_KEYS, 'trap', 'lure', 'lures', 'distractors', 'distractorTraps', 'audioScript', 'channel',
  'keyPoints', 'accept', 'reject', 'minPointsFor2', 'infoType'];
const SFX = ['signal', 'ping'];
const STATEMENTS = letters('a', 'j');
const firstWord = (s) => String(s ?? '').trim().split(/\s+/)[0].replace(/^[„"»(]/, '');
const joined = (rows) => (rows ?? []).map((r) => r.text ?? '').join(' ');
const voices = (speakers) => (speakers ?? []).map((s) => ({ label: s.label, gender: s.gender, age: s.age, ...(s.channel ? { channel: s.channel } : {}) }));
const GAP = /\{(\d+)\}/;

/** A slide line: plain text, or {gap: "65"} for a line that is only a gap marker. */
const slideLine = (l) => {
  const m = /^\s*\{(\d+)\}\s*$/.exec(l);
  return m ? { gap: m[1] } : { text: l };
};

export function convertTelcC1Hoeren(src, { provider = 'telc', level = 'c1', mediaPath, commonPath, audioSeconds }) {
  const [t1, t2, t3] = [src.teil1 ?? {}, src.teil2 ?? {}, src.teil3 ?? {}];
  const reading = (n) => Number(src.timing?.readingSeconds?.[`teil${n}`] ?? TELC_C1_HOEREN_PARTS[n - 1].readingSeconds);
  const head = (p, t) => ({
    teil: p.teil, kind: p.kind, rubric: t.rubric ?? '', readingNote: t.readingNote ?? '',
    readingSeconds: reading(p.teil), plays: 1, audio: audioFile(p.teil),
  });
  const [p1, p2, p3] = TELC_C1_HOEREN_PARTS;
  const content = {
    type: 'hoeren', provider, level, exam: src.exam, module: 'hoeren',
    durationMinutes: telcC1HoerenMinutes(audioSeconds), itemCount: 28, maxPoints: TELC_C1_MAX.hoeren,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    parts: [
      {
        ...head(p1, t1), topic: t1.topic ?? '', statements: keyed(t1.statements),
        items: itemsOf(t1).map((i) => {
          const row = (t1.transcript ?? []).find((r) => String(r.item) === i.id);
          return { id: i.id, speaker: row?.speaker ?? '' };
        }),
      },
      {
        ...head(p2, t2),
        items: itemsOf(t2).map((i) => ({ id: i.id, kind: 'mc', stem: i.stem, options: keyed(i.options) })),
      },
      {
        ...head(p3, t3),
        slides: (t3.slides ?? []).map((s) => ({ title: s.title ?? '', lines: (s.lines ?? []).map(slideLine) })),
        items: itemsOf(t3).map((i) => ({ id: i.id, cue: i.slideCue ?? '' })),
      },
    ],
  };
  const teile = [t1, t2, t3];
  const all = teile.flatMap((t, n) => itemsOf(t).map((i) => ({ ...i, teil: n + 1 })));
  content.itemTeil = Object.fromEntries(all.map((i) => [i.id, i.teil]));
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, i.teil === 3
      ? { notes: true, answer: i.answer ?? '', keyPoints: i.keyPoints ?? [], minPointsFor2: Number(i.minPointsFor2 ?? 1),
        accept: i.accept ?? [], reject: i.reject ?? [], infoType: i.infoType ?? '', cue: i.slideCue ?? '' }
      : String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    weights: c1WeightsOf('hoeren'),
    maxPoints: TELC_C1_MAX.hoeren,
    transcripts: { teil1: t1.transcript ?? [], teil2: t2.transcript ?? [], teil3: t3.transcript ?? [] },
    wordCounts: { teil1: words(joined(t1.transcript)), teil2: words(joined(t2.transcript)), teil3: words(joined(t3.transcript)) },
    media: TELC_C1_HOEREN_PARTS.map((p, n) => ({ file: audioFile(p.teil), teil: p.teil, speakers: voices(teile[n]?.speakers) })),
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcC1Hoeren(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const teile = [src.teil1, src.teil2, src.teil3];
  if (teile.some((t) => !t?.items)) return ['teil1, teil2 and teil3 with items must all exist'];
  if (src.teil4) fail('telc C1 Hörverstehen has three Teile: teil4 is not expected');
  const [i1, i2, i3] = teile.map(itemsOf);
  checkRange(fail, 'Teil 1', i1, 47, 54);
  checkRange(fail, 'Teil 2', i2, 55, 64);
  checkRange(fail, 'Teil 3', i3, 65, 74);
  const rs = src.timing?.readingSeconds;
  if (!rs || Number(rs.teil1) !== 60 || Number(rs.teil2) !== 180 || Number(rs.teil3) !== 60) fail('timing.readingSeconds must be {teil1: 60, teil2: 180, teil3: 60}');
  for (const k of ['transferNote', 'transferMinutes', 'endAudio']) if (src.teil3?.[k] != null || src[k] != null) fail(`"${k}" is not used (no transfer time)`);

  teile.forEach((t, n) => {
    const teil = n + 1;
    if (!t.rubric?.trim()) fail(`Teil ${teil}: rubric missing`);
    if (!t.readingNote?.trim()) fail(`Teil ${teil}: readingNote missing`);
    if (/Beispiel/.test(`${t.rubric ?? ''} ${t.readingNote ?? ''}`)) fail(`Teil ${teil}: the rubric must not mention an example`);
    const known = new Set((t.speakers ?? []).map((s) => s.label));
    if (!known.has('Ansagerin')) fail(`Teil ${teil}: speaker "Ansagerin" missing`);
    for (const s of t.speakers ?? []) {
      if (!['f', 'm'].includes(s.gender)) fail(`Teil ${teil} speaker ${s.label}: gender must be f or m`);
      if (!AGES.includes(s.age)) fail(`Teil ${teil} speaker ${s.label}: age must be jung, mittel or älter`);
      if (s.channel && s.channel !== 'telefon') fail(`Teil ${teil} speaker ${s.label}: channel can only be "telefon"`);
    }
    for (const r of t.transcript ?? []) if (!known.has(r.speaker)) fail(`Teil ${teil}: transcript speaker "${r.speaker}" not declared`);
    const script = t.audioScript ?? [];
    if (!script.length) fail(`Teil ${teil}: audioScript missing`);
    for (const [k, s] of script.entries()) {
      if (s.type === 'say') {
        if (!known.has(s.speaker)) fail(`Teil ${teil} audioScript ${k}: speaker "${s.speaker}" not declared`);
        if (!String(s.text ?? '').trim()) fail(`Teil ${teil} audioScript ${k}: empty text`);
        if (/\btelc\b|Übungstest|Modelltest/i.test(s.text ?? '')) fail(`Teil ${teil} audioScript ${k}: the exam name must not be spoken`);
        if (/Beispiel/.test(s.text ?? '') && s.speaker === 'Ansagerin') fail(`Teil ${teil} audioScript ${k}: the announcer must not mention an example`);
      } else if (s.type === 'pause') {
        if (!(Number(s.seconds) > 0)) fail(`Teil ${teil} audioScript ${k}: pause needs seconds`);
      } else if (s.type === 'sfx') {
        if (!SFX.includes(s.desc)) fail(`Teil ${teil} audioScript ${k}: sfx must be one of ${SFX.join(', ')}`);
      } else fail(`Teil ${teil} audioScript ${k}: type must be say, pause or sfx`);
    }
    const says = script.filter((s) => s.type === 'say');
    if (says[0] && !String(says[0].text ?? '').startsWith(`Hörverstehen, Teil ${teil}.`)) fail(`Teil ${teil}: the recording must start "Hörverstehen, Teil ${teil}."`);
    // The reading time is a pause of readingSeconds after the reading note.
    const want = Number(rs?.[`teil${teil}`]);
    if (want && !script.some((s) => s.type === 'pause' && Number(s.seconds) === want)) fail(`Teil ${teil}: audioScript has no ${want}-second reading pause`);
    // Every transcript row is spoken, word for word.
    const spoken = says.filter((s) => s.speaker !== 'Ansagerin').map((s) => s.text);
    const rows = (t.transcript ?? []).map((r) => r.text);
    if (spoken.join('\n') !== rows.join('\n')) fail(`Teil ${teil}: the spoken texts (audioScript) must be the transcript rows, word for word and in order`);
    const last = says[says.length - 1];
    const end = teil === 3 ? 'Ende des Subtests Hörverstehen.' : `Ende von Hörverstehen, Teil ${teil}.`;
    if (last && last.text !== end) fail(`Teil ${teil}: the last announcement must be "${end}"`);
    if (teil === 3 && script[script.length - 1] !== last) fail('Teil 3: the recording ends with "Ende des Subtests Hörverstehen." (nothing after it)');
  });

  // Teil 1: statements a–j (alphabetical), eight speakers in order, announced by number.
  const t1 = src.teil1;
  if (keysOf(t1.statements) !== STATEMENTS.join('')) fail(`Teil 1: statements must be a–j, got ${keysOf(t1.statements)}`);
  const firsts = STATEMENTS.map((k) => firstWord(t1.statements?.[k]));
  const sorted = [...firsts].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' }));
  if (firsts.join('|') !== sorted.join('|')) fail(`Teil 1: statements must be in alphabetical order of their first word (${firsts.join(', ')})`);
  const rows1 = t1.transcript ?? [];
  i1.forEach((i, k) => {
    const n = k + 1;
    const row = rows1.find((r) => String(r.item) === i.id);
    if (!row) { fail(`Teil 1 item ${i.id}: no speaker text in the transcript`); return; }
    const sp = (t1.speakers ?? []).find((s) => s.label === row.speaker);
    const want = sp?.gender === 'f' ? `Sprecherin ${n}` : `Sprecher ${n}`;
    if (row.speaker !== want) fail(`Teil 1 item ${i.id}: speaker label must be "${want}" (number ${n}, by gender), got "${row.speaker}"`);
    if (!(t1.audioScript ?? []).some((s) => s.type === 'say' && s.speaker === 'Ansagerin' && s.text === `${want}.`)) fail(`Teil 1: the announcer must say "${want}." before speaker ${n}`);
    if (!STATEMENTS.includes(i.answer)) fail(`Teil 1 item ${i.id}: answer "${i.answer}" is not one of a–j`);
    if (!i.evidence) fail(`Teil 1 item ${i.id}: evidence missing`);
    else if (!String(row.text ?? '').includes(i.evidence)) fail(`Teil 1 item ${i.id}: evidence not found word for word in the text of ${row.speaker}`);
    const lure = typeof i.lure === 'object' ? i.lure : null;
    if (lure?.text && !joined(rows1.filter((r) => r.speaker === lure.speaker)).includes(lure.text)) fail(`Teil 1 item ${i.id}: lure not found word for word in the text of ${lure.speaker}`);
  });
  const a1 = i1.map((i) => i.answer);
  if (new Set(a1).size !== a1.length) fail('Teil 1: each statement may be used only once');
  const unused1 = STATEMENTS.filter((k) => !a1.includes(k));
  if (unused1.length !== 2) fail(`Teil 1: two statements must stay unused, got ${unused1.length}`);
  if (t1.distractors && Object.keys(t1.distractors).sort().join('') !== unused1.join('')) {
    fail(`Teil 1: distractors ${Object.keys(t1.distractors).sort().join('')} do not match the unused statements ${unused1.join('')}`);
  }
  for (const [k, d] of Object.entries(t1.distractors ?? {})) {
    // Either {lureSpeaker: "6", lure: "…"} (format file) or {lure: {speaker, text}}.
    const speaker = d?.lure?.speaker ?? (d?.lureSpeaker != null ? rows1.find((r) => r.item != null && /\d+$/.exec(r.speaker)?.[0] === String(d.lureSpeaker))?.speaker : null);
    const text = typeof d?.lure === 'string' ? d.lure : d?.lure?.text;
    if (text && !joined(rows1.filter((r) => r.speaker === speaker)).includes(text)) fail(`Teil 1 distractor ${k}: lure not found word for word in the text of ${speaker ?? `speaker ${d?.lureSpeaker}`}`);
  }

  // Teil 2: a–c, stem, evidence (and lures) in the interview.
  const text2 = joined(src.teil2.transcript);
  for (const i of i2) {
    if (!i.stem?.trim()) fail(`Teil 2 item ${i.id}: stem missing`);
    if (keysOf(i.options) !== 'abc') fail(`Teil 2 item ${i.id}: options must be a–c`);
    if (!['a', 'b', 'c'].includes(i.answer)) fail(`Teil 2 item ${i.id}: answer "${i.answer}" is not one of a–c`);
    if (!i.evidence) fail(`Teil 2 item ${i.id}: evidence missing`);
    else if (!text2.includes(i.evidence)) fail(`Teil 2 item ${i.id}: evidence not found word for word in the interview`);
    for (const [k, l] of Object.entries(i.lures ?? {})) if (l && !text2.includes(l)) fail(`Teil 2 item ${i.id} option ${k}: lure not found word for word in the interview`);
    const others = ['a', 'b', 'c'].filter((k) => k !== i.answer).join('');
    if (i.distractorTraps && Object.keys(i.distractorTraps).sort().join('') !== others) fail(`Teil 2 item ${i.id}: distractorTraps must be for ${others}`);
  }
  // Answers in interview order: each evidence after the one before.
  let at = -1;
  for (const i of i2) {
    const pos = i.evidence ? text2.indexOf(i.evidence) : -1;
    if (pos >= 0 && pos < at) fail(`Teil 2 item ${i.id}: evidence comes before the evidence of the item before (items follow the interview)`);
    if (pos >= 0) at = pos;
  }
  checkSpread(fail, 'Teil 2', i2.map((i) => i.answer));

  // Teil 3: slides with gaps {65}…{74} once each, in order; notes with key points.
  const t3 = src.teil3;
  const lines = (t3.slides ?? []).flatMap((s) => s.lines ?? []);
  const gaps = lines.flatMap((l) => [...String(l).matchAll(/\{(\d+)\}/g)].map((m) => m[1]));
  if (gaps.join(',') !== i3.map((i) => i.id).join(',')) fail(`Teil 3: slides must hold the gaps {65}…{74} once each and in order, got ${gaps.join(',') || 'none'}`);
  for (const l of lines) if (GAP.test(l) && !/^\s*\{\d+\}\s*$/.test(l)) fail(`Teil 3: a gap must be a line of its own ("${String(l).slice(0, 40)}")`);
  if (!(t3.slides ?? [])[0]?.lines?.some((l) => /„.+“/.test(l))) fail('Teil 3: slide 1 must name the talk (the title written in full, „…“)');
  const text3 = joined(t3.transcript);
  for (const i of i3) {
    if (!String(i.answer ?? '').trim()) fail(`Teil 3 item ${i.id}: answer missing`);
    if (!i.slideCue?.trim()) fail(`Teil 3 item ${i.id}: slideCue missing`);
    else if (!lines.includes(i.slideCue)) fail(`Teil 3 item ${i.id}: slideCue is not a slide line`);
    // infoType is a quality label only (format note): any short lower-case word.
    if (!/^[a-zäöüß]+$/.test(String(i.infoType ?? ''))) fail(`Teil 3 item ${i.id}: infoType must be one lower-case word, got "${i.infoType}"`);
    if (!Array.isArray(i.keyPoints) || !i.keyPoints.length) fail(`Teil 3 item ${i.id}: keyPoints missing`);
    const min = Number(i.minPointsFor2);
    if (!Number.isInteger(min) || min < 1 || min > (i.keyPoints ?? []).length) fail(`Teil 3 item ${i.id}: minPointsFor2 must be 1–${(i.keyPoints ?? []).length}`);
    if (!Array.isArray(i.accept)) fail(`Teil 3 item ${i.id}: accept must be a list`);
    if (!Array.isArray(i.reject)) fail(`Teil 3 item ${i.id}: reject must be a list`);
    if (!i.evidence) fail(`Teil 3 item ${i.id}: evidence missing`);
    else if (!text3.includes(i.evidence)) fail(`Teil 3 item ${i.id}: evidence not found word for word in the lecture`);
    if (i.lure && !text3.includes(i.lure)) fail(`Teil 3 item ${i.id}: lure not found word for word in the lecture`);
  }

  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  const cj = JSON.stringify(content);
  for (const i of [...i1, ...i2, ...i3]) if (i.evidence && cj.includes(JSON.stringify(i.evidence).slice(1, -1))) fail(`content contains the evidence of item ${i.id}`);
  for (const i of i3) if (i.answer && cj.includes(JSON.stringify(String(i.answer)).slice(1, -1))) fail(`content contains the answer of item ${i.id}`);
  if (Object.keys(solutions.answers).length !== 28) fail('solutions must have 28 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_C1_MAX.hoeren) fail(`weights must add up to ${TELC_C1_MAX.hoeren}, got ${sum}`);
  return errors;
}

export function telcC1HoerenKey(solutions) {
  const a = solutions.answers;
  const run = (from, to) => { let s = ''; for (let i = from; i <= to; i++) s += typeof a[String(i)] === 'string' ? a[String(i)] : '✎'; return s; };
  return [run(47, 54), run(55, 64), run(65, 74)].join(' ');
}
