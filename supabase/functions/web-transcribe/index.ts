// web-transcribe: one recorded user turn of the Sprechen exam -> text.
// Signed-in users only (their own attempt, in progress, after "start").
//
// POST multipart: file (WebM/Opus, MP4/AAC or WAV; at most 4 minutes),
//   attempt_id, stage (a user stage), sec (recording length), pauses
//   (pauses over 2 s the browser measured), final ('1': store even if empty)
// gpt-transcribe, language de, "wortgetreu" prompt (grammar mistakes and
// fillers are kept). Word timestamps are asked for; when the model gives
// them, pauses are counted from them, otherwise the browser's count is used.
// The turn is stored on the attempt's transcript (an empty one only with
// final). The audio is not stored anywhere.
import { corsHeaders, reply, saveTranscript, sprechenContext } from '../_shared/web.ts';
import { countWords, flowOf, MAX_AUDIO_SEC, putTurn, STAGE, TELC_STAGE } from '../_shared/sprechen.js';

const OPENAI_KEY = Deno.env.get('OPENAI_API_KEY')!;
const STT_MODEL = 'gpt-transcribe';
const PROMPT = 'Wortgetreu transkribieren. Grammatikfehler, Wiederholungen und Füllwörter (äh, ähm) nicht korrigieren und nicht weglassen.';
const MAX_BYTES = 8 * 1024 * 1024;
// Whether the model accepts verbose_json with word timestamps (learned at the first call).
let wordTimestamps = true;

type Word = { word: string; start: number; end: number };

async function transcribe(file: File) {
  const send = async (verbose: boolean) => {
    const form = new FormData();
    form.append('file', file, file.name || 'turn.webm');
    form.append('model', STT_MODEL);
    form.append('language', 'de');
    form.append('prompt', PROMPT);
    if (verbose) {
      form.append('response_format', 'verbose_json');
      form.append('timestamp_granularities[]', 'word');
    }
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body: form,
    });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, d };
  };
  if (wordTimestamps) {
    const r = await send(true);
    if (r.ok) return { text: String(r.d.text ?? ''), words: (r.d.words ?? null) as Word[] | null, usage: r.d.usage ?? null };
    if (r.status !== 400) throw new Error(`openai_${r.status}`);
    wordTimestamps = false;
  }
  const r = await send(false);
  if (!r.ok) throw new Error(`openai_${r.status}`);
  return { text: String(r.d.text ?? ''), words: null, usage: r.d.usage ?? null };
}

/** Pauses longer than 2 s between words. */
function pausesFromWords(words: Word[]) {
  let n = 0;
  for (let i = 1; i < words.length; i++) if (words[i].start - words[i - 1].end > 2) n++;
  return n;
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES + 64 * 1024) return reply(413, { error: 'too_large' }, cors);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply(400, { error: 'bad_form' }, cors);
  }
  const stage = String(form.get('stage') ?? '');
  const known = STAGE[stage] ?? TELC_STAGE[stage];
  if (!known || known.who !== 'A') return reply(400, { error: 'unknown_stage' }, cors);
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return reply(400, { error: 'file_required' }, cors);
  if (file.size > MAX_BYTES) return reply(413, { error: 'too_large' }, cors);
  const ctx = await sprechenContext(req, form.get('attempt_id'), cors);
  if (ctx instanceof Response) return ctx;
  if (!ctx.attempt.transcript?.started_at) return reply(409, { error: 'not_started' }, cors);

  const S = flowOf(ctx.mod.content).STAGE[stage];
  if (!S || S.who !== 'A') return reply(400, { error: 'unknown_stage' }, cors);
  const maxSec = Math.min(S.maxSec ?? 60, MAX_AUDIO_SEC);
  const sec = Math.max(0, Math.min(Number(form.get('sec')) || 0, maxSec + 3));
  let result;
  try {
    result = await transcribe(file);
  } catch (e) {
    return reply(502, { error: 'transcription_failed', detail: String((e as Error).message).slice(0, 60) }, cors);
  }
  const text = result.text.trim();
  const words = countWords(text);
  const pauses = result.words?.length ? pausesFromWords(result.words) : Math.max(0, Math.round(Number(form.get('pauses')) || 0));
  const final = form.get('final') === '1';
  let stored = false;
  if (text || final) {
    const next = putTurn(ctx.attempt.transcript, stage, {
      text, sec: Math.round(sec * 10) / 10, words, pauses, pauseSource: result.words?.length ? 'words' : 'browser',
      ...(result.usage ? { usage: result.usage } : {}),
    }, ctx.mod.content);
    stored = await saveTranscript(ctx, next);
    if (!stored) return reply(409, { error: 'already_submitted' }, cors);
  }
  return reply(200, { text, words, stored }, cors);
});
