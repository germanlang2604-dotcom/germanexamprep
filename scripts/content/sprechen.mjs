// Goethe B2 Sprechen: source JSON -> content (what the app shows and plays:
// topics, partner name and voice, partner topic card, Teil 2 question,
// Stichpunkte, pictures, audio file names, the Prüferin's fixed lines) +
// solutions (server only: the partner's presentation, answerFacts,
// partnerArguments, fallbackQuestions, voices and picture briefs).
// Source and output never go into the repository.
import { MEDIA_BASE } from './lesen.mjs';

export const PREP_SEC = 900;
export const TALK_SEC = 240;

// Realtime TTS voices (same set as the mobile tts function).
export const PARTNER_VOICES = {
  f: { jung: 'shimmer', mittel: 'coral', älter: 'sage' },
  m: { jung: 'verse', mittel: 'ash', älter: 'ballad' },
};
export const PRUEFER_VOICE = 'marin';

/**
 * The Prüferin's fixed sentences (goethe/b2/common/pruefer_<key>.m4a).
 * {partner}: partner's name; {ihre}: "Ihre Partnerin" / "Ihren Partner".
 */
export const PRUEFER_LINES = {
  begruessung: 'Guten Tag und herzlich willkommen zur mündlichen Prüfung. Mein Name ist Frau Lorenz, ich bin heute Ihre Prüferin.',
  vorstellung_partner: 'Neben Ihnen sitzt {partner}, {pronomen} legt die Prüfung heute zusammen mit Ihnen ab.',
  aufwaermen: 'Bevor wir beginnen: Erzählen Sie doch bitte kurz, wie Sie heute hierhergekommen sind.',
  teil1_start: 'Wir beginnen mit Teil eins. Bitte beginnen Sie mit Ihrem Vortrag.',
  noch_30: 'Sie haben noch dreißig Sekunden.',
  danke_vortrag: 'Vielen Dank.',
  partner_vortrag: 'Danke. Jetzt hält {partner} {possessiv} Vortrag. Hören Sie bitte gut zu.',
  frage_an_partner: 'Danke. Haben Sie eine Frage an {ihre}?',
  danke_teil1: 'Vielen Dank. Damit ist Teil eins beendet.',
  teil2_start: 'Wir kommen zu Teil zwei. Hier diskutieren Sie gemeinsam über eine Frage.',
  was_meinen_sie: 'Was meinen Sie?',
  zum_schluss: 'Bitte kommen Sie zum Schluss. Fassen Sie Ihren Standpunkt kurz zusammen: Sind Sie dafür oder dagegen?',
  ende: 'Vielen Dank. Die Prüfung ist jetzt beendet. Auf Wiedersehen.',
  nicht_verstanden: 'Entschuldigung, ich habe Sie akustisch nicht verstanden. Können Sie das bitte wiederholen?',
};

export const FORBIDDEN_SPRECHEN_KEYS = ['presentation', 'answerFacts', 'partnerArguments', 'fallbackQuestions',
  'imageBrief', 'gender', 'age', 'solutions', 'pro', 'contra'];

const words = (t) => (t.match(/\S+/g) || []).length;

export function partnerVoice(gender, age) {
  return PARTNER_VOICES[gender]?.[age] ?? (gender === 'm' ? 'ash' : 'coral');
}

/** Fills {partner}, {pronomen}, {possessiv}, {ihre} for this partner. */
export function fillLine(text, partner) {
  const f = partner.gender !== 'm';
  return text
    .replaceAll('{partner}', partner.name)
    .replaceAll('{pronomen}', f ? 'sie' : 'er')
    .replaceAll('{possessiv}', f ? 'ihren' : 'seinen')
    .replaceAll('{ihre}', f ? 'Ihre Partnerin' : 'Ihren Partner');
}

export function convertSprechen(src, { provider = 'goethe', level = 'b2', mediaPath, commonPath }) {
  const t1 = src.teil1, t2 = src.teil2, p = t1.partner;
  const lines = Object.fromEntries(Object.entries(PRUEFER_LINES).map(([k, v]) => [k, {
    file: `pruefer_${k}.m4a`, text: fillLine(v, p),
    // Lines with the partner's name or gender are exam specific: no shared file.
    shared: !/\{(partner|pronomen|possessiv|ihre)\}/.test(v),
  }]));
  const content = {
    type: 'sprechen', provider, level, exam: src.exam, module: 'sprechen',
    prepSec: PREP_SEC, durationMinutes: 45,
    mediaBase: MEDIA_BASE, mediaPath, commonPath,
    pruefer: { voice: PRUEFER_VOICE, lines },
    parts: [
      {
        teil: 1, kind: 'presentation', talkSec: TALK_SEC, questionSec: 60,
        topics: t1.topics.map((t) => ({ key: t.key, title: t.title, bullets: [...t.bullets] })),
        partner: {
          name: p.name, voice: partnerVoice(p.gender, p.age), female: p.gender !== 'm',
          intro: `Hallo, ich heiße ${p.name}. Freut mich.`,
          introAudio: 'sprechen_partner_intro.m4a',
          presentationAudio: 'sprechen_teil1_partner.m4a',
          topic: { title: p.topic.title, bullets: [...p.topic.bullets] },
        },
      },
      {
        teil: 2, kind: 'discussion', turnSec: 60, closeSec: 45, minTurns: 4, maxTurns: 6, maxSec: 255,
        question: t2.question, stichpunkte: [...t2.stichpunkte],
        questionAudio: 'sprechen_teil2_frage.m4a',
        images: t2.images.map((img, i) => ({ file: `sprechen_teil2_image${i + 1}.jpg`, alt: img.imageAlt ?? '' })),
      },
    ],
  };
  const solutions = {
    partner: {
      name: p.name, gender: p.gender, age: p.age, voice: content.parts[0].partner.voice,
      presentation: p.presentation, answerFacts: [...p.answerFacts],
    },
    fallbackQuestions: Object.fromEntries(t1.topics.map((t) => [t.key, [...(t.fallbackQuestions ?? [])]])),
    partnerArguments: { pro: [...t2.partnerArguments.pro], contra: [...t2.partnerArguments.contra] },
    stichpunkte: [...t2.stichpunkte],
    wordCounts: { presentation: words(p.presentation) },
    media: [
      { file: 'sprechen_partner_intro.m4a', voice: content.parts[0].partner.voice, text: content.parts[0].partner.intro },
      { file: 'sprechen_teil1_partner.m4a', voice: content.parts[0].partner.voice, text: p.presentation },
      { file: 'sprechen_teil2_frage.m4a', voice: PRUEFER_VOICE, text: `${t2.question} Was meinen Sie?` },
      ...t2.images.map((img, i) => ({ file: `sprechen_teil2_image${i + 1}.jpg`, imageBrief: img.imageBrief ?? '', format: 'JPG, max. 200 KB' })),
    ],
  };
  return { content, solutions };
}

function findForbidden(value, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => findForbidden(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      [...(FORBIDDEN_SPRECHEN_KEYS.includes(k) ? [`${path}.${k}`] : []), ...findForbidden(v, `${path}.${k}`)]);
  }
  return [];
}

export function validateSprechen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const t1 = src.teil1, t2 = src.teil2;
  if (!t1 || !t2) return ['teil1 and teil2 must exist'];
  if (!Array.isArray(t1.topics) || t1.topics.length !== 2) fail('Teil 1: exactly 2 topics');
  for (const t of t1.topics ?? []) {
    if (!t.title?.trim()) fail(`Teil 1 topic ${t.key}: title missing`);
    if (t.bullets?.length !== 3) fail(`Teil 1 topic ${t.key}: 3 bullets needed`);
    if (t.fallbackQuestions?.length !== 3) fail(`Teil 1 topic ${t.key}: 3 fallbackQuestions needed`);
  }
  const p = t1.partner ?? {};
  if (!p.name?.trim()) fail('partner name missing');
  if (!['f', 'm'].includes(p.gender)) fail('partner gender must be f or m');
  if (!['jung', 'mittel', 'älter'].includes(p.age)) fail('partner age must be jung, mittel or älter');
  if (p.topic?.bullets?.length !== 3) fail('partner topic: 3 bullets needed');
  const pw = words(p.presentation ?? '');
  if (pw < 150 || pw > 450) fail(`partner presentation should be about 2 minutes (150–450 words), has ${pw}`);
  if ((p.answerFacts ?? []).length < 3) fail('partner: at least 3 answerFacts');
  if (!t2.question?.trim()) fail('Teil 2: question missing');
  if (t2.stichpunkte?.length !== 4) fail('Teil 2: 4 Stichpunkte needed');
  if (t2.images?.length !== 2) fail('Teil 2: 2 images needed');
  if ((t2.partnerArguments?.pro ?? []).length < 3 || (t2.partnerArguments?.contra ?? []).length < 3) fail('Teil 2: 3 pro and 3 contra partnerArguments needed');
  for (const x of findForbidden(content)) fail(`content contains forbidden key ${x}`);
  const cj = JSON.stringify(content);
  if (p.presentation && cj.includes(p.presentation.slice(0, 60))) fail('content contains the partner presentation');
  for (const f of p.answerFacts ?? []) if (cj.includes(f)) fail('content contains an answerFact');
  if (!solutions.partner?.presentation) fail('solutions must hold the partner presentation');
  return errors;
}

export const sprechenKey = (s) => `partner ${s.partner.name} (${s.partner.voice}), ${s.wordCounts.presentation} words`;
