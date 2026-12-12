// Sprechen: the stages of the exam and the stored transcript
// (web_attempts.transcript). Shared by web-transcribe, web-partner, web-tts
// and web-evaluate; plain JS so node tests can use it.
//
// transcript = {
//   v: 1, topic: '1' | '2', started_at, partner_stance: 'dafür' | 'dagegen' | null,
//   fallback_side,             // the partner's side if the user is undecided
//   covered: [1..4],           // Teil 2 Stichpunkte talked about so far
//   used_args: { pro: [i], contra: [i] },
//   turns: { [stage]: { who: 'A' | 'P' | 'PR', text, sec?, words, pauses?, wpm?, at, fallback? } }
// }

/** Every speaking stage in order. who: A user, P partner, PR Prüferin (dynamic). */
export const STAGES = [
  { id: 'intro_a', who: 'A', teil: 0, maxSec: 45 },
  { id: 't1_vortrag', who: 'A', teil: 1, maxSec: 300 }, // B2 ca. 4, C1 ca. 5 minutes (the content sets the turn)
  { id: 't1_p_frage', who: 'P', teil: 1 },
  { id: 't1_p_frage_a', who: 'A', teil: 1, maxSec: 60 },
  { id: 't1_pr_frage', who: 'PR', teil: 1 },
  { id: 't1_pr_frage_a', who: 'A', teil: 1, maxSec: 60 },
  { id: 't1_a_frage', who: 'A', teil: 1, maxSec: 60 },
  { id: 't1_p_antwort', who: 'P', teil: 1 },
  { id: 't2_a1', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_p1', who: 'P', teil: 2 },
  { id: 't2_a2', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_p2', who: 'P', teil: 2 },
  { id: 't2_a3', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_p3', who: 'P', teil: 2 },
  { id: 't2_a4', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_p4', who: 'P', teil: 2 },
  { id: 't2_a5', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_p5', who: 'P', teil: 2 },
  { id: 't2_a6', who: 'A', teil: 2, maxSec: 60 },
  { id: 't2_schluss_a', who: 'A', teil: 2, maxSec: 45 },
  { id: 't2_schluss_p', who: 'P', teil: 2 },
];
export const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.id, { ...s, index: i }]));

/**
 * telc Deutsch B2: Kennenlernen (not scored), Teil 1 Über Erfahrungen
 * sprechen (A talks ca. 1.5 minutes, P asks two questions; then P tells its
 * own story and A asks two questions), Teil 2 Diskussion (P starts),
 * Teil 3 Gemeinsam etwas planen (A starts).
 */
export const TELC_STAGES = [
  { id: 'k_a', who: 'A', teil: 0, maxSec: 60 },
  { id: 'k_p', who: 'P', teil: 0 },
  { id: 'k_a2', who: 'A', teil: 0, maxSec: 45 },
  { id: 'e_a_talk', who: 'A', teil: 1, maxSec: 150 },
  { id: 'e_p_q1', who: 'P', teil: 1 },
  { id: 'e_a_ans1', who: 'A', teil: 1, maxSec: 60 },
  { id: 'e_p_q2', who: 'P', teil: 1 },
  { id: 'e_a_ans2', who: 'A', teil: 1, maxSec: 60 },
  { id: 'e_a_q1', who: 'A', teil: 1, maxSec: 45 },
  { id: 'e_p_ans1', who: 'P', teil: 1 },
  { id: 'e_a_q2', who: 'A', teil: 1, maxSec: 45 },
  { id: 'e_p_ans2', who: 'P', teil: 1 },
  { id: 'd_p1', who: 'P', teil: 2 },
  { id: 'd_a1', who: 'A', teil: 2, maxSec: 60 },
  { id: 'd_p2', who: 'P', teil: 2 },
  { id: 'd_a2', who: 'A', teil: 2, maxSec: 60 },
  { id: 'd_p3', who: 'P', teil: 2 },
  { id: 'd_a3', who: 'A', teil: 2, maxSec: 60 },
  { id: 'd_p4', who: 'P', teil: 2 },
  { id: 'd_a4', who: 'A', teil: 2, maxSec: 60 },
  { id: 'd_p5', who: 'P', teil: 2 },
  { id: 'pl_a1', who: 'A', teil: 3, maxSec: 60 },
  { id: 'pl_p1', who: 'P', teil: 3 },
  { id: 'pl_a2', who: 'A', teil: 3, maxSec: 60 },
  { id: 'pl_p2', who: 'P', teil: 3 },
  { id: 'pl_a3', who: 'A', teil: 3, maxSec: 60 },
  { id: 'pl_p3', who: 'P', teil: 3 },
  { id: 'pl_a4', who: 'A', teil: 3, maxSec: 60 },
  { id: 'pl_p4', who: 'P', teil: 3 },
];
export const TELC_STAGE = Object.fromEntries(TELC_STAGES.map((s, i) => [s.id, { ...s, index: i }]));
/** What the examiner says (interlocutor lines) or what is played before a telc stage. */
export const TELC_LINE_BEFORE = {
  k_a: ['start'],
  k_p: ['#partner_intro'],
  e_a_talk: ['t1A'],
  e_p_q1: ['t1Questions'],
  e_a_q1: ['t1B', '#partner_talk', 't1AQuestions'],
  d_p1: ['t2'],
  pl_a1: ['t3'],
};

/**
 * telc Deutsch C1 (no Kennenlernen): Teil 1A A presents (ca. 3 minutes),
 * P sums up and asks, A answers; then P presents its own topic (pre-voiced),
 * Teil 1B A sums it up and asks, P answers; Teil 2 discussion of a quote,
 * P starts. teil here: 1 = 1A, 2 = 1B, 3 = Teil 2 (the scored groups; the
 * label is TELC_C1_TEIL_LABEL).
 */
export const TELC_C1_STAGES = [
  { id: 'c_a_talk', who: 'A', teil: 1, maxSec: 210 },
  { id: 'c_p_sum', who: 'P', teil: 1 },
  { id: 'c_a_ans1', who: 'A', teil: 1, maxSec: 60 },
  { id: 'c_p_q2', who: 'P', teil: 1 },
  { id: 'c_a_ans2', who: 'A', teil: 1, maxSec: 60 },
  { id: 'c_a_sum', who: 'A', teil: 2, maxSec: 150 },
  { id: 'c_p_ans1', who: 'P', teil: 2 },
  { id: 'c_a_q2', who: 'A', teil: 2, maxSec: 45 },
  { id: 'c_p_ans2', who: 'P', teil: 2 },
  { id: 'z_p1', who: 'P', teil: 3 },
  { id: 'z_a1', who: 'A', teil: 3, maxSec: 75 },
  { id: 'z_p2', who: 'P', teil: 3 },
  { id: 'z_a2', who: 'A', teil: 3, maxSec: 75 },
  { id: 'z_p3', who: 'P', teil: 3 },
  { id: 'z_a3', who: 'A', teil: 3, maxSec: 75 },
  { id: 'z_p4', who: 'P', teil: 3 },
  { id: 'z_a4', who: 'A', teil: 3, maxSec: 75 },
  { id: 'z_p5', who: 'P', teil: 3 },
];
export const TELC_C1_STAGE = Object.fromEntries(TELC_C1_STAGES.map((s, i) => [s.id, { ...s, index: i }]));
export const TELC_C1_TEIL_LABEL = { 1: '1A', 2: '1B', 3: '2' };
export const TELC_C1_LINE_BEFORE = {
  c_a_talk: ['start'],
  c_p_sum: ['t1B_partner'],
  c_a_sum: ['t1A_partner', '#partner_talk', 't1B_candidate'],
  z_p1: ['t2'],
};

/** Any known stage id (Goethe, telc B2, telc C1). */
export const anyStage = (id) => STAGE[id] ?? TELC_STAGE[id] ?? TELC_C1_STAGE[id];

/** The stages of the exam a content belongs to (Goethe, telc B2 or telc C1). */
export function flowOf(content) {
  if (content?.provider === 'telc' && content?.level === 'c1') {
    return { telc: true, c1: true, STAGES: TELC_C1_STAGES, STAGE: TELC_C1_STAGE, LINE_BEFORE: TELC_C1_LINE_BEFORE, partnerPart: 0 };
  }
  return content?.provider === 'telc'
    ? { telc: true, c1: false, STAGES: TELC_STAGES, STAGE: TELC_STAGE, LINE_BEFORE: TELC_LINE_BEFORE, partnerPart: 1 }
    : { telc: false, c1: false, STAGES, STAGE, LINE_BEFORE, partnerPart: 0 };
}
export const USER_STAGES = STAGES.filter((s) => s.who === 'A').map((s) => s.id);
export const AI_STAGES = STAGES.filter((s) => s.who !== 'A').map((s) => s.id);
export const MAX_AUDIO_SEC = 300;

/**
 * What is said right before a stage (fixed Prüferin lines by key; '#...'
 * are the pre-voiced partner intro, partner presentation and Teil 2
 * question). The app plays them in this order; the graders read them.
 */
export const LINE_BEFORE = {
  intro_a: ['begruessung', 'vorstellung_partner', 'aufwaermen'],
  t1_vortrag: ['#partner_intro', 'teil1_start'],
  t1_p_frage: ['danke_vortrag'],
  t1_a_frage: ['partner_vortrag', '#partner_vortrag', 'frage_an_partner'],
  t2_a1: ['danke_teil1', 'teil2_start', '#teil2_frage'],
  t2_schluss_a: ['zum_schluss'],
};

export const countWords = (t) => (String(t ?? '').match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || []).length;

export function emptyTranscript(topic) {
  return { v: 1, topic, started_at: new Date().toISOString(), partner_stance: null,
    fallback_side: Math.random() < 0.5 ? 'dafür' : 'dagegen', covered: [], used_args: { pro: [], contra: [] }, turns: {} };
}

/** Returns a copy with the turn of `stage` set (a repeated stage replaces the old turn). */
export function putTurn(transcript, stage, turn, content = null) {
  const t = structuredClone(transcript ?? {});
  t.turns = { ...(t.turns ?? {}), [stage]: { who: flowOf(content).STAGE[stage].who, ...turn, at: new Date().toISOString() } };
  return t;
}

/** Turns in exam order: [{ stage, who, teil, text, sec, words, ... }]. */
export function orderedTurns(transcript, content = null) {
  const turns = transcript?.turns ?? {};
  return flowOf(content).STAGES.filter((s) => turns[s.id]).map((s) => ({ stage: s.id, teil: s.teil, ...turns[s.id], who: s.who }));
}

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/**
 * The conversation as lines for the models: [A] user, [P] partner,
 * [PR] Prüferin. withMeta adds duration and word count to [A] lines.
 * Fixed Prüferin lines are included where they were said.
 */
export function transcriptLines(transcript, content, { upTo = null, withMeta = false, partnerVortrag = null } = {}) {
  const lines = [];
  const pl = content?.pruefer?.lines ?? {};
  const turns = transcript?.turns ?? {};
  const flow = flowOf(content);
  const partner = content?.parts?.[flow.partnerPart]?.partner;
  for (const s of flow.STAGES) {
    if (upTo && s.id === upTo) break;
    for (const key of flow.LINE_BEFORE[s.id] ?? []) {
      if (!turns[s.id]) continue;
      if (key === '#partner_intro') {
        if (partner?.intro) lines.push(`[P] ${partner.intro}`);
      } else if (key === '#partner_talk') {
        const what = flow.c1 ? 'hält die vorbereitete Präsentation' : 'erzählt von eigenen Erfahrungen';
        lines.push(`[P] ${partnerVortrag ?? `(${what} zum Thema „${partner?.topic?.text ?? ''}“)`}`);
      } else if (key === '#partner_vortrag') {
        lines.push(`[P] ${partnerVortrag ?? '(hält den vorbereiteten Vortrag zum Thema „' + (content?.parts?.[0]?.partner?.topic?.title ?? '') + '“)'}`);
      } else if (key === '#teil2_frage') {
        lines.push(`[PR] ${content?.parts?.[1]?.question ?? ''} Was meinen Sie?`);
      } else if (pl[key]) {
        lines.push(`[PR] ${pl[key].text}`);
      }
    }
    const t = turns[s.id];
    if (!t) continue;
    if (s.who === 'A') {
      const meta = withMeta ? ` (${fmt(t.sec ?? 0)}, ${t.words ?? countWords(t.text)} Wörter)` : '';
      lines.push(`[A]${meta} ${t.text?.trim() ? t.text.trim() : '(keine Antwort)'}`);
    } else {
      lines.push(`[${s.who}] ${t.text}`);
    }
  }
  return lines;
}

/** Fluency signals of the user's turns of one Teil (computed by code). */
export function fluency(transcript, teil, content = null) {
  const turns = orderedTurns(transcript, content).filter((t) => t.who === 'A' && t.teil === teil);
  const words = turns.reduce((s, t) => s + (t.words ?? countWords(t.text)), 0);
  const sec = turns.reduce((s, t) => s + (t.sec ?? 0), 0);
  const fillers = turns.reduce((s, t) => s + ((t.text ?? '').match(/(?<![\p{L}])(äh+m*|ähm+|öh+m*|hm+|ehm+|em+)(?![\p{L}])/giu) || []).length, 0);
  const pauses = turns.reduce((s, t) => s + (Number.isFinite(t.pauses) ? t.pauses : 0), 0);
  return {
    words, sec: Math.round(sec),
    wpm: sec > 0 ? Math.round((words / sec) * 60) : 0,
    pausesOver2s: pauses,
    fillerRatio: words ? Number((fillers / words).toFixed(3)) : 0,
  };
}

// ---------------------------------------------------------------- language

// Common German function words. A German sentence of four or more words
// nearly always has some; other languages have (almost) none.
const GERMAN_WORDS = new Set(('der die das den dem des ein eine einen einem einer eines und oder aber denn weil dass ob wenn als wie '
  + 'ich du er sie es wir ihr mich mir dich dir sich uns euch ihn ihm ihnen mein meine meinen meiner dein sein seine ihre unser '
  + 'ist sind war waren bin bist hat habe haben hatte hatten wird werden wurde kann können muss müssen soll sollte sollten möchte '
  + 'würde würden nicht kein keine keinen auch noch schon nur sehr mehr viel viele so dann da hier dort jetzt heute immer '
  + 'zu zum zur mit von vom bei beim aus auf für über unter nach vor durch gegen ohne um an am im in ins bis seit '
  + 'was wer wo warum weil also ja nein doch mal gut finde denke glaube meiner meinung zum beispiel man alle etwas dafür dagegen').split(' '));

/** True when a turn is clearly not German (needs at least 4 words to decide). */
export function notGerman(text) {
  const tokens = (String(text ?? '').toLowerCase().match(/[\p{L}]+/gu) || []);
  if (tokens.length < 4) return false;
  const hits = tokens.filter((t) => GERMAN_WORDS.has(t)).length;
  return hits / tokens.length < 0.1;
}

/** Share of the user's words (in a Teil) that are in clearly non-German turns. */
export function nonGermanShare(transcript, teil, content = null) {
  const turns = orderedTurns(transcript, content).filter((t) => t.who === 'A' && t.teil === teil);
  const total = turns.reduce((s, t) => s + (t.words ?? countWords(t.text)), 0);
  if (!total) return 0;
  const off = turns.filter((t) => notGerman(t.text)).reduce((s, t) => s + (t.words ?? countWords(t.text)), 0);
  return off / total;
}
