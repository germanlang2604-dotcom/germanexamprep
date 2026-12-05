// Live test of Sprechen on the real project (API level): one whole session
// with spoken user turns (voiced by the mobile app's tts function), the AI
// partner and Prüferin, TTS, the empty-recording rule, fallback, quota,
// access checks, and the real evaluation with Aussprache snippets. Prints
// the token use per service. Uses a throw-away tester and removes
// everything at the end. Needs ffmpeg (for the WAV snippets).
//   SUPABASE_PROJECT_REF=<ref> NODE_USE_ENV_PROXY=1 node web_sprechen.live.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) throw new Error('set SUPABASE_PROJECT_REF');
const API = `https://${ref}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${ref}`;
const mgmtAuth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const tag = Math.random().toString(36).slice(2, 8);
const ORIGIN = 'https://germanexamprep.org';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sprechen-live-'));
const sql = async (query) => {
  const j = await (await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...mgmtAuth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })).json();
  if (!Array.isArray(j)) throw new Error('sql: ' + (j.message || JSON.stringify(j))); return j;
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: mgmtAuth })).json();
const service = keys.find((k) => k.name === 'service_role')?.api_key;
const anon = keys.find((k) => k.name === 'anon')?.api_key;
async function call(p, { token, body, form, apikey = anon, raw = false } = {}) {
  const t0 = Date.now();
  const r = await fetch(API + p, { method: 'POST', headers: { apikey, Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(form ? {} : { 'Content-Type': 'application/json' }) }, body: form ?? JSON.stringify(body) });
  const ms = Date.now() - t0;
  if (raw && r.ok) return { status: r.status, bytes: new Uint8Array(await r.arrayBuffer()), headers: Object.fromEntries(r.headers), ms };
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json, ms };
}
const admin = (p, body) => call(p, { token: service, apikey: service, body });
const results = [];
const check = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };

// The user's turns (B2-like, with small mistakes). Voiced by the mobile tts function.
const SAY = {
  intro_a: 'Ich bin heute mit der Straßenbahn gekommen, das hat ungefähr zwanzig Minuten gedauert.',
  t1_vortrag: 'Guten Tag, ich möchte heute über Mobilität in der Stadt sprechen. Zuerst beschreibe ich verschiedene Verkehrsmittel. In meiner Stadt fahren viele Menschen mit dem Auto, aber es gibt auch Busse, eine Straßenbahn und immer mehr Fahrräder und E-Scooter. '
    + 'Jetzt zu den Vor- und Nachteilen. Das Auto ist bequem und flexibel, aber es ist teuer, man findet selten einen Parkplatz und es macht viel Lärm und Abgase. Der Bus ist billiger und besser für die Umwelt, aber er ist oft voll und manchmal unpünktlich. Das Fahrrad ist gesund und kostet fast nichts, aber bei Regen oder im Winter ist es nicht so angenehm. '
    + 'Ich möchte das Fahrrad noch genauer beschreiben, weil ich es jeden Tag benutze. Ich fahre damit zur Arbeit, das sind ungefähr fünf Kilometer. Meiner Meinung nach ist das Fahrrad das beste Verkehrsmittel in der Stadt, wenn es gute Radwege gibt. Leider fehlen bei uns noch viele Radwege. '
    + 'Zum Schluss möchte ich sagen: Die Städte sollten mehr in Radwege und in den öffentlichen Verkehr investieren. Vielen Dank für Ihre Aufmerksamkeit.',
  t1_p_frage_a: 'Ja, also, im Winter fahre ich manchmal mit dem Bus, aber meistens nehme ich trotzdem das Fahrrad, weil ich warme Kleidung habe.',
  t1_pr_frage_a: 'Ich denke, Carsharing ist eine gute Idee für Leute, die nur selten ein Auto brauchen, zum Beispiel für den Einkauf am Wochenende.',
  t1_a_frage: 'Danke für Ihren interessanten Vortrag, das Tandem finde ich eine sehr gute Methode. Wo haben Sie Ihre Tandempartnerin kennengelernt?',
  t2_a1: 'Ich bin dafür, dass Museen kostenlos sind. Dann können auch Menschen mit wenig Geld Kunst und Geschichte kennenlernen, das ist wichtig für die Bildung.',
  t2_a2: 'Das verstehe ich, aber ich glaube, die Museen werden schon mit Steuergeld bezahlt. Und wenn mehr Besucher kommen, ist das doch positiv für die Stadt.',
  t2_a3: 'I think museums should be free because everybody pays taxes anyway.',
  t2_a4: 'Da haben Sie recht, dass es manchmal zu voll werden kann. Vielleicht könnte man einen freien Tag pro Woche einführen, das wäre ein Kompromiss.',
  t2_schluss_a: 'Zusammenfassend bin ich dafür, dass Museen kostenlos sind, vielleicht mit einem freien Tag pro Woche als Anfang.',
};
async function voice(text, voiceName = 'echo') {
  const r = await fetch(`${API}/functions/v1/tts`, { method: 'POST', headers: { Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ input: text, voice: voiceName }) });
  if (!r.ok) throw new Error('mobile tts ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
const secondsOf = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
function silenceWav(sec) {
  const n = 16000 * sec, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return new Uint8Array(b);
}

let user = null, other = null;
const usage = { partner: [], transcribe: [], tts: [], ttsTurns: 0 };
try {
  const mk = async (suffix) => {
    const email = `web-live-${tag}-${suffix}@example.com`;
    const u = (await admin('/auth/v1/admin/users', { email, password: `pw-${tag}-x1234567`, email_confirm: true })).json;
    await sql(`insert into public.web_testers (email, note) values ('${email}', 'live test ${tag}');
               insert into public.web_manual_grants (email, user_id, product, note) values ('${email}', '${u.id}', 'all', 'live test ${tag}')`);
    const link = await admin('/auth/v1/admin/generate_link', { type: 'magiclink', email });
    const token = (await call('/auth/v1/verify', { body: { type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token } })).json.access_token;
    return { ...u, token };
  };
  user = await mk('sprechen');
  other = await mk('other');
  const token = user.token;
  const [mod] = await sql(`select id from public.web_exam_modules where provider='goethe' and level='b2' and exam_number=1 and module='sprechen'`);
  const newAttempt = async (tok) => (await (await fetch(`${API}/rest/v1/web_attempts?select=id`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Prefer: 'return=representation', Accept: 'application/vnd.pgrst.object+json' }, body: JSON.stringify({ module_id: mod.id }) })).json()).id;
  const id = await newAttempt(token);

  // Voice all user turns up front (parallel).
  const files = {};
  await Promise.all(Object.entries(SAY).map(async ([stage, text]) => {
    const f = path.join(tmp, `${stage}.mp3`);
    fs.writeFileSync(f, await voice(text));
    files[stage] = f;
  }));
  const partner = async (stage, extra = {}) => {
    const r = await call('/functions/v1/web-partner', { token, body: { attempt_id: id, stage, ...extra } });
    return r;
  };
  async function userTurn(stage, file = files[stage], extra = {}) {
    const form = new FormData();
    const bytes = fs.readFileSync(file);
    form.append('file', new Blob([bytes], { type: file.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg' }), path.basename(file));
    form.append('attempt_id', id); form.append('stage', stage);
    form.append('sec', String(file.endsWith('.wav') ? 3 : secondsOf(file))); form.append('pauses', '0');
    for (const [k, v] of Object.entries(extra)) form.append(k, v);
    return call('/functions/v1/web-transcribe', { token, form });
  }
  const log = [];

  await check('before start: no TTS, no transcription, no partner', async () => {
    assert.equal((await call('/functions/v1/web-tts', { token, body: { attempt_id: id, line: 'begruessung' } })).status, 409);
    assert.equal((await userTurn('intro_a')).status, 409);
    assert.equal((await partner('t1_p_frage')).json.error, 'not_started');
  });
  await check('start takes one speaking session; repeating it (reload) takes none', async () => {
    const a = await call('/functions/v1/web-partner', { token, body: { attempt_id: id, action: 'start', topic: '1' } });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    const b = await call('/functions/v1/web-partner', { token, body: { attempt_id: id, action: 'start', topic: '2' } });
    assert.equal(b.json.transcript.topic, '1');
    const [u] = await sql(`select speaking_sessions from public.web_usage where user_id = '${user.id}'`);
    assert.equal(u.speaking_sessions, 1);
  });
  await check('other users and signed-out callers cannot use the attempt', async () => {
    assert.equal((await call('/functions/v1/web-partner', { token: other.token, body: { attempt_id: id, stage: 't1_p_frage' } })).status, 404);
    assert.equal((await call('/functions/v1/web-tts', { body: { attempt_id: id, line: 'begruessung' } })).status, 401);
    assert.equal((await call('/functions/v1/web-tts', { token, body: { attempt_id: id, text: 'Frei wählbarer Text' } })).status, 400, 'no free text');
  });
  await check('Prüferin line and pre-voiced assets come from the cache (or are voiced once)', async () => {
    for (const body of [{ line: 'begruessung' }, { line: 'vorstellung_partner' }, { asset: 'sprechen_partner_intro.m4a' }, { asset: 'sprechen_teil1_partner.m4a' }, { asset: 'sprechen_teil2_frage.m4a' }]) {
      const r = await call('/functions/v1/web-tts', { token, body: { attempt_id: id, ...body }, raw: true });
      assert.equal(r.status, 200, JSON.stringify(body));
      assert.ok(r.bytes.length > 5000);
      log.push(`tts ${Object.values(body)[0]}: ${r.headers['x-tts-cache']} ${r.ms} ms`);
      if (r.headers['x-tts-usage']) usage.tts.push(JSON.parse(r.headers['x-tts-usage']));
    }
    assert.equal((await call('/functions/v1/web-tts', { token, body: { attempt_id: id, asset: 'nope.m4a' } })).status, 404);
  });
  await check('empty recording: not stored; with final it is stored empty; a new recording replaces it', async () => {
    const sil = path.join(tmp, 'silence.wav');
    fs.writeFileSync(sil, silenceWav(3));
    const a = await userTurn('intro_a', sil);
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.equal(a.json.stored, false);
    assert.equal(a.json.text, '');
    const b = await userTurn('intro_a', sil, { final: '1' });
    assert.equal(b.json.stored, true);
    const c = await userTurn('intro_a');
    assert.ok(c.json.words > 5, JSON.stringify(c.json));
    log.push(`transcribe intro: ${c.ms} ms "${c.json.text}"`);
  });

  const turnTimes = [];
  async function aiTurn(stage, extra) {
    const r = await partner(stage, extra);
    assert.equal(r.status, 200, `${stage}: ${JSON.stringify(r.json)}`);
    const t = await call('/functions/v1/web-tts', { token, body: { attempt_id: id, stage }, raw: true });
    assert.equal(t.status, 200, `tts ${stage}`);
    usage.tts.push(JSON.parse(t.headers['x-tts-usage'])); usage.ttsTurns += 1;
    turnTimes.push({ stage, partnerMs: r.ms, ttsMs: t.ms });
    log.push(`${stage} (${r.ms} + ${t.ms} ms${r.json.fallback ? ', fallback' : ''}): ${r.json.say}`);
    return r.json;
  }
  await check('Teil 1: Vortrag, partner and Prüferin ask about it, user asks the partner', async () => {
    const v = await userTurn('t1_vortrag');
    assert.ok(v.json.words >= 150, JSON.stringify(v.json).slice(0, 200));
    log.push(`transcribe Vortrag: ${v.ms} ms, ${v.json.words} words`);
    const q = await aiTurn('t1_p_frage');
    assert.ok(q.endsWithQuestion);
    assert.doesNotMatch(q.say, /\bdu\b|\bdich\b|\bdein/i, 'partner says Sie');
    await userTurn('t1_p_frage_a');
    const pr = await aiTurn('t1_pr_frage');
    assert.ok(pr.endsWithQuestion);
    await userTurn('t1_pr_frage_a');
    await userTurn('t1_a_frage');
    const ans = await aiTurn('t1_p_antwort');
    assert.match(ans.say, /Freiburg|Uni|Café|Lehramt/i, 'answer uses the answerFacts');
  });
  await check('asking an AI stage again returns the same turn (no new call)', async () => {
    const r = await partner('t1_p_antwort');
    assert.equal(r.json.repeated, true);
  });
  await check('Teil 2: partner takes the other side, reacts, asks; English turn → asks for German; fallback works', async () => {
    await userTurn('t2_a1');
    const p1 = await aiTurn('t2_p1');
    assert.equal(p1.userStance, 'dafür');
    const [s] = await sql(`select transcript->>'partner_stance' as s from public.web_attempts where id = '${id}'`);
    assert.equal(s.s, 'dagegen');
    await userTurn('t2_a2');
    await aiTurn('t2_p2');
    await userTurn('t2_a3');
    const p3 = await aiTurn('t2_p3');
    assert.match(p3.say, /Deutsch/, p3.say);
    await userTurn('t2_a4');
    const p4 = await aiTurn('t2_p4', { fallback: true });
    assert.equal(p4.fallback, true);
    await userTurn('t2_schluss_a');
    const end = await aiTurn('t2_schluss_p');
    assert.match(end.say, /dagegen|nicht dafür|weiterhin|bleibe/i, end.say);
  });

  let snippets = [];
  await check('submit with three Aussprache snippets → scored with an audio Aussprache letter', async () => {
    const cut = (file, start, label) => {
      const out = path.join(tmp, `${label}.wav`);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(start), '-t', '20', '-i', file, '-ac', '1', '-ar', '16000', out]);
      return { label, wav: fs.readFileSync(out).toString('base64') };
    };
    snippets = [cut(files.t1_vortrag, 0, 'Vortrag Anfang'), cut(files.t1_vortrag, Math.max(0, secondsOf(files.t1_vortrag) / 2 - 10), 'Vortrag Mitte'), cut(files.t2_a2, 0, 'Diskussion')];
    const r = await call('/functions/v1/web-submit', { token, body: { attempt_id: id, snippets } });
    assert.equal(r.status, 202, JSON.stringify(r.json));
    const t0 = Date.now();
    let a;
    for (;;) {
      [a] = await sql(`select status, score, criteria, feedback, transcript from public.web_attempts where id = '${id}'`);
      if (a.status === 'scored' || a.criteria?.evaluationError) break;
      if (Date.now() - t0 > 240_000) throw new Error('not scored in 4 minutes');
      await new Promise((res) => setTimeout(res, 3000));
    }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria));
    assert.equal(a.criteria.aussprache.source, 'audio');
    assert.match(a.criteria.letters.fragen, /^[A-E]$/);
    assert.equal(a.feedback.tipps.length, 3);
    log.push(`evaluation: ${Math.round((Date.now() - t0) / 1000)} s, score ${a.score} (${a.criteria.predicate}), evaluations ${a.criteria.evaluations.join(' / ')}${a.criteria.third ? ' +third' : ''}`);
    log.push(`letters: Vortrag ${Object.values(a.criteria.letters.vortrag).join('')} · Fragen ${a.criteria.letters.fragen} · Diskussion ${Object.values(a.criteria.letters.diskussion).join('')} · Aussprache ${a.criteria.letters.aussprache} (${a.criteria.aussprache.source}) · points ${JSON.stringify(a.criteria.points)}`);
    log.push(`funktionen ${JSON.stringify(a.criteria.funktionen)} folien ${JSON.stringify(a.criteria.folien)} struktur ${JSON.stringify(a.criteria.struktur)}`);
    log.push(`tipps: ${a.feedback.tipps.join(' | ')}`);
    usage.evaluation = a.criteria.usage;
    for (const t of Object.values(a.transcript.turns)) {
      if (t.who !== 'A' && t.usage) usage.partner.push(t.usage);
      if (t.who === 'A' && t.usage) usage.transcribe.push(t.usage);
    }
    usage.pauseSource = [...new Set(Object.values(a.transcript.turns).filter((t) => t.who === 'A').map((t) => t.pauseSource))];
  });
  await check('quota: speaking sessions end at the daily limit (429)', async () => {
    await sql(`update public.web_usage set speaking_sessions = 10 where user_id = '${user.id}'`);
    const id2 = await newAttempt(token);
    const r = await call('/functions/v1/web-partner', { token, body: { attempt_id: id2, action: 'start', topic: '1' } });
    assert.equal(r.status, 429);
    assert.equal(r.json.limit, 10);
  });

  console.log(log.join('\n'));
  console.log('timings', JSON.stringify(turnTimes));
  console.log('usage', JSON.stringify(usage));
} finally {
  for (const u of [user, other]) {
    if (!u?.id) continue;
    await sql(`delete from public.web_attempts where user_id = '${u.id}'; delete from public.web_usage where user_id = '${u.id}';
      delete from public.web_manual_grants where user_id = '${u.id}'`);
    await fetch(`${API}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: { apikey: service, Authorization: `Bearer ${service}` } });
  }
  await sql(`delete from public.web_testers where email like 'web-live-${tag}-%'`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const [s, n] of results) console.log(s, n);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
