// web-tts: voice for the Sprechen exam when a pre-voiced file is missing,
// and the partner's / Prüferin's live turns. Signed-in users only (their
// own attempt, in progress, after "start"). Users never send text: the text
// is looked up on the server, so this cannot be used as a free TTS.
//
// POST { attempt_id, line }   a Prüferin line (content.pruefer.lines[line])
// POST { attempt_id, asset }  a pre-voiced file of the exam (partner intro,
//                             partner presentation, Teil 2 question); the
//                             text comes from web_solutions.media
// POST { attempt_id, stage }  the stored AI turn of that stage
// Answer: audio/mpeg. Lines and assets are voiced once and cached
// (web_tts_cache); live turns count against today's TTS quota
// (web_usage.tts_chars, 429 when used up).
import { corsHeaders, reply, sprechenContext } from '../_shared/web.ts';
import { flowOf } from '../_shared/sprechen.js';
import { speak, TTS_MODEL } from './tts.ts';

const OPENAI_KEY = Deno.env.get('OPENAI_API_KEY')!;

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const toHex = (b: Uint8Array) => '\\x' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
function fromHex(h: string) {
  const s = h.startsWith('\\x') ? h.slice(2) : h;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);
  let body: { attempt_id?: string; line?: string; asset?: string; stage?: string };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' }, cors);
  }
  const ctx = await sprechenContext(req, body.attempt_id, cors, { solutions: typeof body.asset === 'string' });
  if (ctx instanceof Response) return ctx;
  if (!ctx.attempt.transcript?.started_at) return reply(409, { error: 'not_started' }, cors);
  const content = ctx.mod.content;
  const prueferVoice = content.pruefer?.voice ?? 'marin';

  let text = '', voice = '', cache = true;
  if (typeof body.line === 'string') {
    const l = content.pruefer?.lines?.[body.line];
    if (!l) return reply(404, { error: 'unknown_line' }, cors);
    text = l.text; voice = prueferVoice;
  } else if (typeof body.asset === 'string') {
    const m = (ctx.solutions.media ?? []).find((x: { file: string; text?: string }) => x.file === body.asset && x.text);
    if (!m) return reply(404, { error: 'unknown_asset' }, cors);
    text = m.text; voice = m.voice;
  } else if (typeof body.stage === 'string') {
    const flow = flowOf(content);
    const s = flow.STAGE[body.stage];
    const t = ctx.attempt.transcript.turns?.[body.stage];
    if (!s || s.who === 'A' || !t?.text) return reply(404, { error: 'unknown_turn' }, cors);
    const partnerVoice = (flow.telc ? content.parts[1] : content.parts[0]).partner.voice;
    text = t.text; voice = s.who === 'PR' ? prueferVoice : partnerVoice; cache = false;
  } else {
    return reply(400, { error: 'line_asset_or_stage_required' }, cors);
  }

  const key = await sha256(`${TTS_MODEL}|${voice}|${text}`);
  if (cache) {
    const { data: hit } = await ctx.admin.from('web_tts_cache').select('mp3').eq('key', key).maybeSingle();
    if (hit?.mp3) return new Response(fromHex(hit.mp3), { headers: { ...cors, 'Content-Type': 'audio/mpeg', 'X-Tts-Cache': 'hit' } });
  } else {
    const { data: ok } = await ctx.admin.rpc('web_take_tts_chars', { p_user_id: ctx.user.id, p_chars: text.length });
    if (ok !== true) return reply(429, { error: 'quota_exceeded' }, cors);
  }
  let out;
  try {
    out = await speak(OPENAI_KEY, text, voice);
  } catch (e) {
    return reply(502, { error: 'tts_failed', detail: String((e as Error).message).slice(0, 80) }, cors);
  }
  if (cache) {
    await ctx.admin.from('web_tts_cache').upsert({ key, voice, chars: text.length, mp3: toHex(out.mp3) });
  }
  // Token use (for the cost report): realtime output audio tokens and the check transcriptions.
  // deno-lint-ignore no-explicit-any
  const sum = (f: (u: any) => number) => out.chunks.reduce((s, c) => s + c.realtime.reduce((a: number, u: unknown) => a + f(u), 0), 0);
  const usage = {
    chunks: out.chunks.length, attempts: out.chunks.reduce((s, c) => s + c.attempts, 0),
    in: sum((u) => u?.input_tokens ?? 0), out_audio: sum((u) => u?.output_token_details?.audio_tokens ?? 0), out: sum((u) => u?.output_tokens ?? 0),
  };
  return new Response(out.mp3, {
    headers: { ...cors, 'Content-Type': 'audio/mpeg', 'X-Tts-Cache': cache ? 'miss' : 'live', 'X-Tts-Seconds': out.seconds.toFixed(1),
      'X-Tts-Usage': JSON.stringify(usage), 'Access-Control-Expose-Headers': 'X-Tts-Cache, X-Tts-Seconds, X-Tts-Usage' },
  });
});
