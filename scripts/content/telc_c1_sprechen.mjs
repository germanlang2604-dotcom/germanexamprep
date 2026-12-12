// telc Deutsch C1 Mündlicher Ausdruck: source JSON (telc_c1_examN_sprechen.json)
// -> content (what the app shows and plays: the candidate's sheet, the
// partner's name, voice and topic, the quotes, the examiner's lines) +
// solutions (server only: the partner's presentation, main points and
// answers, the questions to the candidate, the partner's material per quote,
// the examiner's help lines, voices), with the checks that must pass before
// anything is uploaded.
//
//   20 minutes of preparation (the candidate picks one of the two topics of
//   sheet A and may take notes), then ca. 16 minutes:
//   Teil 1A  the candidate presents (ca. 3 minutes)
//   Teil 1B  the partner sums up the candidate's talk and asks 1–2 questions;
//            then the partner presents its own topic (sheet B), and the
//            candidate sums it up and asks 1–2 questions (ca. 2 minutes)
//   Teil 2   discussion of a quote (one of three, chosen at random by the
//            web app); the partner starts (ca. 6 minutes)
// Points: content 1A 6/4/2/0, 1B 4/2/1/0, 2 6/4/2/0 (16) + language for the
// whole exam, once: Flüssigkeit, Repertoire, Grammatische Richtigkeit,
// Aussprache und Intonation 8/5/2/0 each (32); 48 in all, pass from 29.
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { partnerVoice } from './sprechen.mjs';
import { findForbidden, words } from './telc_b2_common.mjs';
import { EXAMINER_VOICES } from './telc_b2_sprechen.mjs';
import { TELC_C1_MAX, TELC_C1_PASS, ageGroup } from './telc_c1_common.mjs';

export const TELC_C1_SPRECHEN_PREP_SEC = 20 * 60;
export const TELC_C1_SPRECHEN_TIMING = { prepMinutes: 20, teil1A: 3, teil1B: 2, teil2: 6, totalMinutes: 16 };
export const TELC_C1_SPRECHEN_RULES = {
  sheets: ['A', 'B', 'C'], topicsPerSheet: 2, presentationWords: [360, 400], mainPoints: [3, 8], answerSnippets: [6, 8],
  followUps: 3, quotes: ['Z1', 'Z2', 'Z3'], args: 3, counterArgs: 2, examples: 2,
  t1: { talkSec: 180, summarySec: 120 },
  t2: { turnSec: 60, minTurns: 4, maxTurns: 8, maxSec: 360 },
};
export const TELC_C1_SPRECHEN_CONTENT = { teil1A: [6, 4, 2, 0], teil1B: [4, 2, 1, 0], teil2: [6, 4, 2, 0] };
export const TELC_C1_SPRECHEN_LANGUAGE = ['Flüssigkeit', 'Repertoire', 'Grammatische Richtigkeit', 'Aussprache und Intonation'];
export const TELC_C1_SPRECHEN_LANGUAGE_SCALE = [8, 5, 2, 0];
export const TELC_C1_INTERLOCUTOR_KEYS = ['start', 't1B_partner', 't1A_partner', 't1B_candidate', 't2', 'end'];
const END_LINE = 'Vielen Dank. Die Prüfung ist beendet.';
const FORBIDDEN = ['presentation', 'mainPoints', 'answerSnippets', 'followUpQuestionsToCandidate', 'partnerMaterial',
  'partnerSummaryPhrases', 'interlocutorHelp', 'stance', 'opening', 'arguments', 'counterArguments', 'examples',
  'gender', 'age', 'rating'];
const topicList = (list) => (list ?? []).map((t) => ({ key: t.key, text: t.text }));

export function convertTelcC1Sprechen(src, { provider = 'telc', level = 'c1', mediaPath, commonPath }) {
  const t1a = src.teil1A ?? {}, t1b = src.teil1B ?? {}, t2 = src.teil2 ?? {};
  const p = t1a.partner ?? {};
  const age = ageGroup(p.age);
  const voice = partnerVoice(p.gender, age);
  const examinerVoice = EXAMINER_VOICES[src.interlocutorGender === 'm' ? 'm' : 'f'];
  const lines = Object.fromEntries(TELC_C1_INTERLOCUTOR_KEYS.map((key) => [key, {
    file: `pruefer_${key}.m4a`, text: String(src.interlocutor?.[key] ?? '').trim(), shared: false,
  }]));
  const candidateSheet = src.candidateSheet ?? 'A';
  const partnerTopic = (t1a.sheets?.[p.sheet] ?? []).find((t) => t.key === p.topicKey);
  const r = TELC_C1_SPRECHEN_RULES;
  const content = {
    type: 'sprechen', provider, level, exam: src.exam, module: 'sprechen',
    prepSec: TELC_C1_SPRECHEN_PREP_SEC, durationMinutes: TELC_C1_SPRECHEN_TIMING.prepMinutes + TELC_C1_SPRECHEN_TIMING.totalMinutes + 4,
    maxPoints: TELC_C1_MAX.sprechen,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    pruefer: { voice: examinerVoice, name: src.interlocutorName ?? '', lines },
    parts: [
      {
        teil: 1, kind: 'presentation', title: t1a.title ?? '', rubric: t1a.rubric ?? '',
        summaryTitle: t1b.title ?? '', summaryRubric: t1b.rubric ?? '',
        talkSec: r.t1.talkSec, summarySec: r.t1.summarySec,
        sheet: candidateSheet, topics: topicList(t1a.sheets?.[candidateSheet]),
        partner: {
          name: p.name ?? '', voice, female: p.gender !== 'm', role: p.role ?? '',
          sheet: p.sheet ?? '', topicKey: p.topicKey ?? '', topic: partnerTopic ? { key: partnerTopic.key, text: partnerTopic.text } : null,
          talkAudio: 'sprechen_teil1_partner.m4a',
        },
      },
      {
        teil: 2, kind: 'discussion_quote', title: t2.title ?? '', situation: t2.situation ?? '',
        quotes: (t2.quotes ?? []).map((q) => ({ key: q.key, text: q.text })), tasks: [...(t2.tasks ?? [])],
        starts: 'partner', ...r.t2,
      },
    ],
  };
  const solutions = {
    partner: {
      name: p.name ?? '', gender: p.gender, age, ageGiven: p.age ?? null, role: p.role ?? '', voice,
      sheet: p.sheet ?? '', topicKey: p.topicKey ?? '', topic: partnerTopic?.text ?? '',
      presentation: p.presentation ?? '', mainPoints: [...(p.mainPoints ?? [])], answerSnippets: [...(p.answerSnippets ?? [])],
    },
    candidateTopics: topicList(t1a.sheets?.[candidateSheet]),
    followUpQuestionsToCandidate: Object.fromEntries(Object.entries(t1a.followUpQuestionsToCandidate ?? {}).map(([k, v]) => [k, [...v]])),
    partnerSummaryPhrases: [...(t1b.partnerSummaryPhrases ?? [])],
    teil2: { partnerMaterial: t2.partnerMaterial ?? {} },
    interlocutorHelp: { t1A: [...(src.interlocutorHelp?.t1A ?? [])], t1B: [...(src.interlocutorHelp?.t1B ?? [])], t2: [...(src.interlocutorHelp?.t2 ?? [])] },
    rating: {
      content: { ...TELC_C1_SPRECHEN_CONTENT }, language: [...TELC_C1_SPRECHEN_LANGUAGE], languageScale: [...TELC_C1_SPRECHEN_LANGUAGE_SCALE],
      max: TELC_C1_MAX.sprechen, pass: TELC_C1_PASS.oral,
    },
    maxPoints: TELC_C1_MAX.sprechen,
    wordCounts: { presentation: words(p.presentation) },
    media: [
      { file: 'sprechen_teil1_partner.m4a', voice, text: p.presentation ?? '' },
      ...TELC_C1_INTERLOCUTOR_KEYS.map((key) => ({ file: lines[key].file, voice: examinerVoice, text: lines[key].text })),
    ],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcC1Sprechen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const t1a = src.teil1A, t1b = src.teil1B, t2 = src.teil2;
  if (!t1a || !t1b || !t2) return ['teil1A, teil1B and teil2 must all exist'];
  const r = TELC_C1_SPRECHEN_RULES;
  const tm = src.timing ?? {};
  for (const [k, v] of Object.entries(TELC_C1_SPRECHEN_TIMING)) if (Number(tm[k]) !== v) fail(`timing.${k} must be ${v}, got ${tm[k]}`);
  if (!String(src.interlocutorName ?? '').trim()) fail('interlocutorName missing');
  if (!['f', 'm'].includes(src.interlocutorGender)) fail('interlocutorGender must be f or m');
  if (ageGroup(src.interlocutorAge) == null) fail('interlocutorAge must be jung, mittel, älter or a number of years');
  if (!r.sheets.includes(src.candidateSheet)) fail(`candidateSheet must be A, B or C, got "${src.candidateSheet}"`);

  // Teil 1A: sheets A–C with two topics each; the partner presents a topic of another sheet.
  for (const f of ['title', 'rubric']) if (!String(t1a[f] ?? '').trim()) fail(`Teil 1A: ${f} missing`);
  if (Object.keys(t1a.sheets ?? {}).join('') !== r.sheets.join('')) fail(`Teil 1A: sheets must be ${r.sheets.join(', ')}`);
  for (const s of r.sheets) {
    const list = t1a.sheets?.[s] ?? [];
    if (list.length !== r.topicsPerSheet) fail(`Teil 1A sheet ${s}: exactly ${r.topicsPerSheet} topics needed`);
    list.forEach((t, i) => {
      if (t.key !== `${s}${i + 1}`) fail(`Teil 1A sheet ${s}: topic ${i + 1} must have key ${s}${i + 1}, got ${t.key}`);
      if (!String(t.text ?? '').trim()) fail(`Teil 1A topic ${t.key}: text missing`);
    });
  }
  const p = t1a.partner ?? {};
  if (!p.name?.trim()) fail('Teil 1A: partner name missing');
  if (!['f', 'm'].includes(p.gender)) fail('Teil 1A: partner gender must be f or m');
  if (ageGroup(p.age) == null) fail(`Teil 1A: partner age must be jung, mittel, älter or a number of years, got "${p.age}"`);
  if (!r.sheets.includes(p.sheet) || p.sheet === src.candidateSheet) fail(`Teil 1A: partner sheet must be A, B or C and not the candidate's sheet (${src.candidateSheet}), got "${p.sheet}"`);
  else if (!(t1a.sheets?.[p.sheet] ?? []).some((t) => t.key === p.topicKey)) fail(`Teil 1A: partner topicKey "${p.topicKey}" is not a topic of sheet ${p.sheet}`);
  const pw = words(p.presentation);
  if (pw < r.presentationWords[0] || pw > r.presentationWords[1]) fail(`Teil 1A: partner presentation should have ${r.presentationWords[0]}–${r.presentationWords[1]} words, has ${pw}`);
  const mp = (p.mainPoints ?? []).length;
  if (mp < r.mainPoints[0] || mp > r.mainPoints[1]) fail(`Teil 1A: ${r.mainPoints[0]}–${r.mainPoints[1]} mainPoints needed, got ${mp}`);
  const as = (p.answerSnippets ?? []).length;
  if (as < r.answerSnippets[0] || as > r.answerSnippets[1]) fail(`Teil 1A: ${r.answerSnippets[0]}–${r.answerSnippets[1]} answerSnippets needed, got ${as}`);
  for (const [i, a] of (p.answerSnippets ?? []).entries()) if (!a?.topic?.trim() || !a?.answer?.trim()) fail(`Teil 1A: answerSnippet ${i + 1} needs topic and answer`);
  for (const t of t1a.sheets?.[src.candidateSheet] ?? []) {
    const q = t1a.followUpQuestionsToCandidate?.[t.key] ?? [];
    if (q.length < r.followUps) fail(`Teil 1A: at least ${r.followUps} followUpQuestionsToCandidate for ${t.key}, got ${q.length}`);
  }

  // Teil 1B: rubric and the phrases the partner sums up with.
  for (const f of ['title', 'rubric']) if (!String(t1b[f] ?? '').trim()) fail(`Teil 1B: ${f} missing`);
  if ((t1b.partnerSummaryPhrases ?? []).length < 3) fail('Teil 1B: at least 3 partnerSummaryPhrases needed');

  // Teil 2: three quotes, the four task lines, the partner's material per quote.
  for (const f of ['title', 'situation']) if (!String(t2[f] ?? '').trim()) fail(`Teil 2: ${f} missing`);
  const qk = (t2.quotes ?? []).map((q) => q.key);
  if (qk.join(',') !== r.quotes.join(',')) fail(`Teil 2: quotes must be ${r.quotes.join(', ')}, got ${qk.join(', ')}`);
  for (const q of t2.quotes ?? []) if (!String(q.text ?? '').trim()) fail(`Teil 2 quote ${q.key}: text missing`);
  if ((t2.tasks ?? []).length !== 4) fail('Teil 2: exactly 4 tasks needed');
  for (const k of r.quotes) {
    const m = t2.partnerMaterial?.[k];
    if (!m) { fail(`Teil 2: partnerMaterial.${k} missing`); continue; }
    for (const f of ['stance', 'opening']) if (!String(m[f] ?? '').trim()) fail(`Teil 2 partnerMaterial.${k}: ${f} missing`);
    if ((m.arguments ?? []).length < r.args) fail(`Teil 2 partnerMaterial.${k}: at least ${r.args} arguments needed`);
    if ((m.counterArguments ?? []).length < r.counterArgs) fail(`Teil 2 partnerMaterial.${k}: at least ${r.counterArgs} counterArguments needed`);
    if ((m.examples ?? []).length < r.examples) fail(`Teil 2 partnerMaterial.${k}: at least ${r.examples} examples needed`);
  }

  // The examiner's lines: spoken by a voice, so no placeholders; the partner is named where it is handed over to.
  for (const key of TELC_C1_INTERLOCUTOR_KEYS) {
    const v = String(src.interlocutor?.[key] ?? '');
    if (!v.trim()) { fail(`interlocutor.${key} missing`); continue; }
    const m = v.match(/…|\.\.\.|\[|\]|\/|\b(Frau|Herr|Herrn)\s+\p{Lu}/u);
    if (m) fail(`interlocutor.${key}: "${m[0]}" would be read out; write the line as it is spoken (no placeholders, no Frau/Herr)`);
  }
  if (src.interlocutor?.end && src.interlocutor.end !== END_LINE) fail(`interlocutor.end must be "${END_LINE}"`);
  const surname = String(src.interlocutorName ?? '').replace(/^(Frau|Herr)\s+/, '').trim();
  if (surname && src.interlocutor?.start && !src.interlocutor.start.includes(surname)) fail(`interlocutor.start: the examiner introduces themselves by name (${surname})`);
  for (const key of ['t1B_partner', 't1A_partner', 't1B_candidate', 't2']) {
    if (p.name && src.interlocutor?.[key] && !src.interlocutor[key].includes(p.name)) fail(`interlocutor.${key}: the partner (${p.name}) should be named`);
  }
  // Pronouns for the partner in the candidate's hand-over line.
  const tc = String(src.interlocutor?.t1B_candidate ?? '');
  if (p.gender === 'm' && /\b(ihrer Präsentation|stellen Sie ihr)\b/.test(tc)) fail('interlocutor.t1B_candidate: the partner is male (seiner Präsentation, stellen Sie ihm)');
  if (p.gender === 'f' && /\b(seiner Präsentation|stellen Sie ihm)\b/.test(tc)) fail('interlocutor.t1B_candidate: the partner is female (ihrer Präsentation, stellen Sie ihr)');
  for (const t of ['t1A', 't1B', 't2']) if (!(src.interlocutorHelp?.[t] ?? []).length) fail(`interlocutorHelp.${t}: at least one line needed`);

  // Rating as in the format.
  const rt = src.rating;
  if (rt) {
    for (const [k, v] of Object.entries(TELC_C1_SPRECHEN_CONTENT)) if (JSON.stringify(rt.content?.[k]) !== JSON.stringify(v)) fail(`rating.content.${k} must be ${v.join('/')}`);
    if (JSON.stringify(rt.language?.criteria) !== JSON.stringify(TELC_C1_SPRECHEN_LANGUAGE)) fail(`rating.language.criteria must be ${TELC_C1_SPRECHEN_LANGUAGE.join(', ')}`);
    if (JSON.stringify(rt.language?.scale) !== JSON.stringify(TELC_C1_SPRECHEN_LANGUAGE_SCALE)) fail('rating.language.scale must be 8/5/2/0');
    if (rt.language?.once !== true) fail('rating.language.once must be true');
    if (Number(rt.max) !== TELC_C1_MAX.sprechen || Number(rt.pass) !== TELC_C1_PASS.oral) fail(`rating max/pass must be ${TELC_C1_MAX.sprechen}/${TELC_C1_PASS.oral}`);
  }

  for (const x of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${x}`);
  const cj = JSON.stringify(content);
  if (p.presentation && cj.includes(JSON.stringify(p.presentation.slice(0, 60)).slice(1, -1))) fail('content contains the partner presentation');
  if (!solutions.partner?.presentation) fail('solutions must hold the partner presentation');
  return errors;
}

export const telcC1SprechenKey = (s) => `partner ${s.partner.name} (${s.partner.voice}, ${s.partner.age}), topic ${s.partner.topicKey}, ${s.wordCounts.presentation} words`;
