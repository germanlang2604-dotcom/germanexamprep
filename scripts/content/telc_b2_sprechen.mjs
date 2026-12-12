// telc Deutsch B2 Mündlicher Ausdruck: source JSON (telc_b2_examN_sprechen.json)
// -> content (what the app shows and plays: topics, the partner's name and
// voice, the discussion text, the planning task, the examiner's lines and
// audio file names) + solutions (server only: the partner's own story, the
// partner's questions, stance, arguments, suggestions and objections, the
// examiner's help lines, voices), with the checks that must pass before
// anything is uploaded.
//
//   Kennenlernen (not scored)
//   Teil 1 Über Erfahrungen sprechen: the candidate picks a topic and talks
//          ca. 1.5 minutes, the partner asks questions; then the partner
//          tells about its own topic and the candidate asks questions
//   Teil 2 Diskussion: the partner starts
//   Teil 3 Gemeinsam etwas planen: the candidate starts
// Each Teil 25 points (Ausdrucksfähigkeit 7, Aufgabenbewältigung 7, Formale
// Richtigkeit 7, Aussprache/Intonation 4); 75 in all, pass from 45.
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';
import { partnerVoice, PRUEFER_VOICE } from './sprechen.mjs';
import { TELC_B2_MAX, findForbidden, words } from './telc_b2_common.mjs';

// telc B2: 20 minutes of preparation, ca. 15 minutes of exam.
export const TELC_SPRECHEN_PREP_SEC = 20 * 60;
export const TELC_SPRECHEN_RULES = {
  topics: 7, talkWords: [170, 200], followUpQuestions: 6, talkSec: 90, questionSec: 60,
  t2: { args: 3, solutions: 3, turnSec: 60, minTurns: 4, maxTurns: 6, maxSec: 330 },
  t3: { suggestions: 6, objections: 3, turnSec: 60, minTurns: 4, maxTurns: 6, maxSec: 330 },
};
/** Per Teil: Ausdrucksfähigkeit, Aufgabenbewältigung, Formale Richtigkeit 7/5/3/0, Aussprache 4/2/1/0. */
export const TELC_SPRECHEN_CRITERIA = [
  { key: 'ausdruck', max: 7, steps: [7, 5, 3, 0] },
  { key: 'aufgabe', max: 7, steps: [7, 5, 3, 0] },
  { key: 'formal', max: 7, steps: [7, 5, 3, 0] },
  { key: 'aussprache', max: 4, steps: [4, 2, 1, 0] },
];
export const INTERLOCUTOR_KEYS = ['start', 't1A', 't1Questions', 't1B', 't1AQuestions', 't2', 't3', 'end'];

/** The examiner's voice from the name in the start line ("Mein Name ist Herr …" → male). */
export const EXAMINER_VOICES = { f: PRUEFER_VOICE, m: 'cedar' };
export function examinerGender(start) {
  const m = /Mein Name ist (Frau|Herr)\b/.exec(String(start ?? ''));
  return m ? (m[1] === 'Herr' ? 'm' : 'f') : null;
}

/**
 * The line as it is spoken in the web exam: the result is shown at once, so
 * "Das Ergebnis wird Ihnen in wenigen Wochen mitgeteilt." is left out.
 */
export function spokenLine(key, text) {
  const t = String(text ?? '').trim();
  return key === 'end' ? t.replace(/\s*Das Ergebnis wird Ihnen[^.!?]*[.!?]/g, '').trim() : t;
}
const FORBIDDEN = ['talk', 'followUpQuestions', 'partnerStance', 'arguments', 'partnerExperience', 'solutions',
  'partnerSuggestions', 'partnerObjections', 'agreementExample', 'interlocutorHelp', 'gender', 'age', 'pro', 'contra'];

export function convertTelcSprechen(src, { provider = 'telc', level = 'b2', mediaPath, commonPath }) {
  const { kennenlernen: k = {}, teil1: t1 = {}, teil2: t2 = {}, teil3: t3 = {} } = src;
  const p = t1.partner ?? {};
  const voice = partnerVoice(p.gender, p.age);
  const lines = Object.fromEntries(INTERLOCUTOR_KEYS.map((key) => [key, {
    file: `pruefer_${key}.m4a`, text: spokenLine(key, src.interlocutor?.[key]), shared: false,
  }]));
  const examinerVoice = EXAMINER_VOICES[examinerGender(src.interlocutor?.start) ?? 'f'];
  const r = TELC_SPRECHEN_RULES;
  const partnerTopic = (t1.topics ?? []).find((t) => t.key === p.topicKey);
  const content = {
    type: 'sprechen', provider, level, exam: src.exam, module: 'sprechen',
    prepSec: TELC_SPRECHEN_PREP_SEC, durationMinutes: 45, maxPoints: TELC_B2_MAX.sprechen,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    pruefer: { voice: examinerVoice, lines },
    parts: [
      { teil: 0, kind: 'kennenlernen', rubric: k.rubric ?? '', scored: false },
      {
        teil: 1, kind: 'experience', title: t1.title ?? '', rubric: t1.rubric ?? '',
        talkSec: r.talkSec, questionSec: r.questionSec,
        topics: (t1.topics ?? []).map((t) => ({ key: t.key, text: t.text, cues: [...(t.cues ?? [])] })),
        partner: {
          name: p.name ?? '', voice, female: p.gender !== 'm', role: p.role ?? '',
          topicKey: p.topicKey ?? '', topic: partnerTopic ? { text: partnerTopic.text } : null,
          intro: `Hallo, ich heiße ${p.name ?? ''}. Freut mich.`,
          introAudio: 'sprechen_partner_intro.m4a',
          talkAudio: 'sprechen_teil1_partner.m4a',
        },
      },
      {
        teil: 2, kind: 'discussion', title: t2.title ?? '', rubric: t2.rubric ?? '',
        headline: t2.headline ?? '', subheadline: t2.subheadline ?? '', text: t2.text ?? '',
        starts: 'partner', ...r.t2, args: undefined, solutions: undefined,
      },
      {
        teil: 3, kind: 'planning', title: t3.title ?? '', task: t3.task ?? '',
        starts: 'candidate', ...r.t3, suggestions: undefined, objections: undefined,
      },
    ],
  };
  // Keep only the timing numbers of Teil 2/3 in content.
  for (const part of content.parts) for (const key of Object.keys(part)) if (part[key] === undefined) delete part[key];
  const solutions = {
    partner: { name: p.name ?? '', gender: p.gender, age: p.age, role: p.role ?? '', voice, topicKey: p.topicKey ?? '', talk: p.talk ?? '' },
    followUpQuestions: [...(t1.followUpQuestions ?? [])],
    // Kennenlernen: the partner's own introduction, said as written (optional).
    ...(k.partnerIntro ? { partnerIntro: k.partnerIntro } : {}),
    teil2: {
      partnerStance: t2.partnerStance ?? '', arguments: { pro: [...(t2.arguments?.pro ?? [])], contra: [...(t2.arguments?.contra ?? [])] },
      partnerExperience: t2.partnerExperience ?? '', solutions: [...(t2.solutions ?? [])],
    },
    teil3: {
      partnerSuggestions: [...(t3.partnerSuggestions ?? [])], partnerObjections: [...(t3.partnerObjections ?? [])],
      agreementExample: t3.agreementExample ?? '',
    },
    interlocutorHelp: { t1: [...(src.interlocutorHelp?.t1 ?? [])], t2: [...(src.interlocutorHelp?.t2 ?? [])], t3: [...(src.interlocutorHelp?.t3 ?? [])] },
    criteria: TELC_SPRECHEN_CRITERIA,
    maxPoints: TELC_B2_MAX.sprechen,
    wordCounts: { talk: words(p.talk) },
    media: [
      { file: 'sprechen_partner_intro.m4a', voice, text: content.parts[1].partner.intro },
      { file: 'sprechen_teil1_partner.m4a', voice, text: p.talk ?? '' },
      ...INTERLOCUTOR_KEYS.map((key) => ({ file: lines[key].file, voice: examinerVoice, text: lines[key].text })),
    ],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcSprechen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const { kennenlernen: k, teil1: t1, teil2: t2, teil3: t3 } = src;
  if (!k || !t1 || !t2 || !t3) return ['kennenlernen, teil1, teil2 and teil3 must all exist'];
  const r = TELC_SPRECHEN_RULES;
  if (k.scored !== false) fail('kennenlernen: scored must be false');
  if (!k.rubric?.trim()) fail('kennenlernen: rubric missing');
  if (k.partnerIntro != null) {
    if (!String(k.partnerIntro).trim()) fail('kennenlernen: partnerIntro is empty');
    else if (t1.partner?.name && !k.partnerIntro.includes(t1.partner.name)) fail(`kennenlernen: partnerIntro should give the partner's name (${t1.partner.name})`);
  }

  // Teil 1: seven topics, the partner's own story on one of them, six questions.
  if (!t1.title?.trim() || !t1.rubric?.trim()) fail('Teil 1: title and rubric needed');
  const topics = t1.topics ?? [];
  if (topics.length !== r.topics) fail(`Teil 1: exactly ${r.topics} topics needed, got ${topics.length}`);
  const keys = topics.map((t) => t.key);
  if (new Set(keys).size !== keys.length || keys.some((x) => !String(x ?? '').trim())) fail('Teil 1: topic keys must be set and unique');
  for (const t of topics) {
    if (!t.text?.trim()) fail(`Teil 1 topic ${t.key}: text missing`);
    if (!Array.isArray(t.cues) || t.cues.length < 2) fail(`Teil 1 topic ${t.key}: at least 2 cues needed`);
  }
  const p = t1.partner ?? {};
  if (!p.name?.trim()) fail('Teil 1: partner name missing');
  if (!['f', 'm'].includes(p.gender)) fail('Teil 1: partner gender must be f or m');
  if (!['jung', 'mittel', 'älter'].includes(p.age)) fail('Teil 1: partner age must be jung, mittel or älter');
  if (!keys.includes(p.topicKey)) fail(`Teil 1: partner topicKey "${p.topicKey}" is not one of the topics`);
  const tw = words(p.talk);
  if (tw < r.talkWords[0] || tw > r.talkWords[1]) fail(`Teil 1: partner talk should have ${r.talkWords[0]}–${r.talkWords[1]} words, has ${tw}`);
  if ((t1.followUpQuestions ?? []).length !== r.followUpQuestions) fail(`Teil 1: exactly ${r.followUpQuestions} followUpQuestions needed`);

  // Teil 2: the discussion text, the partner's stance, 3 pro + 3 contra, 3 solutions.
  for (const f of ['title', 'rubric', 'headline', 'text', 'partnerStance', 'partnerExperience']) if (!String(t2[f] ?? '').trim()) fail(`Teil 2: ${f} missing`);
  if (t2.partnerStance && !['pro', 'contra'].includes(t2.partnerStance)) fail(`Teil 2: partnerStance must be "pro" or "contra", got "${t2.partnerStance}"`);
  if ((t2.arguments?.pro ?? []).length !== r.t2.args || (t2.arguments?.contra ?? []).length !== r.t2.args) fail(`Teil 2: ${r.t2.args} pro and ${r.t2.args} contra arguments needed`);
  if ((t2.solutions ?? []).length !== r.t2.solutions) fail(`Teil 2: ${r.t2.solutions} solutions needed`);

  // Teil 3: the task, 6 suggestions, 3 objections, an agreement example.
  for (const f of ['title', 'task', 'agreementExample']) if (!String(t3[f] ?? '').trim()) fail(`Teil 3: ${f} missing`);
  if ((t3.partnerSuggestions ?? []).length !== r.t3.suggestions) fail(`Teil 3: ${r.t3.suggestions} partnerSuggestions needed`);
  if ((t3.partnerObjections ?? []).length !== r.t3.objections) fail(`Teil 3: ${r.t3.objections} partnerObjections needed`);

  // The examiner's lines and help.
  for (const key of INTERLOCUTOR_KEYS) if (!String(src.interlocutor?.[key] ?? '').trim()) fail(`interlocutor.${key} missing`);
  // The lines are spoken by a voice: no gaps or alternatives to fill in.
  for (const key of INTERLOCUTOR_KEYS) {
    const v = String(src.interlocutor?.[key] ?? '');
    const m = v.match(/…|\.\.\.|\b(Herr|Frau|Herrn)\/(Herr|Frau|Herrn)\b|\b\w+in\/(mein|meine|ihr|sein)\b|\b(ihrem|ihren|ihre|ihr)\/(seinem|seinen|seine|sein)\b/);
    if (m) fail(`interlocutor.${key}: placeholder "${m[0]}" would be read out; write the line as it is spoken`);
  }
  for (const t of ['t1', 't2', 't3']) if (!(src.interlocutorHelp?.[t] ?? []).length) fail(`interlocutorHelp.${t}: at least one line needed`);
  if (!examinerGender(src.interlocutor?.start)) fail('interlocutor.start: the examiner introduces themselves as "Mein Name ist Frau …" or "Mein Name ist Herr …"');
  if (src.interlocutor?.end && !spokenLine('end', src.interlocutor.end)) fail('interlocutor.end: nothing left to say');
  // The partner is named in the lines that hand over to it.
  const pn = t1.partner?.name;
  for (const key of ['t1Questions', 't1B', 't1AQuestions', 't2']) {
    if (pn && src.interlocutor?.[key] && !src.interlocutor[key].includes(pn)) fail(`interlocutor.${key}: the partner (${pn}) should be named`);
  }

  for (const x of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${x}`);
  const cj = JSON.stringify(content);
  if (p.talk && cj.includes(JSON.stringify(p.talk.slice(0, 60)).slice(1, -1))) fail('content contains the partner talk');
  for (const q of t1.followUpQuestions ?? []) if (q && cj.includes(JSON.stringify(q).slice(1, -1))) fail('content contains a partner question');
  if (!solutions.partner?.talk) fail('solutions must hold the partner talk');
  return errors;
}

export const telcSprechenKey = (s) => `partner ${s.partner.name} (${s.partner.voice}), topic ${s.partner.topicKey}, ${s.wordCounts.talk} words`;
