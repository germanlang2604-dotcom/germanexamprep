// Sprechen against a stubbed Supabase and a fake OpenAI: preparation
// (microphone test, topic, notes), the whole exam with push-to-talk
// (Chromium's fake microphone), Prüferin lines voiced by web-tts when the
// file is missing, "nicht verstanden" once, Vortrag stop confirmation,
// partner timeout → fallback sentence, TTS error → subtitle, reload in the
// middle, hand-in with Aussprache snippets, evaluation by the real code
// (web-evaluate/sprechen_grader.js, web-partner/partner.js) with fake
// models, the result screen, the daily limit and a denied microphone.
// Usage: node sprechen.e2e.cjs <dist> <shots> <repo>
// (app built with --dart-define=TEST_TIME_SCALE=0.05)
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');

const [DIST, SHOTS, REPO] = process.argv.slice(2);
const BASE = 'http://localhost:8080';
const SCALE = 0.05;
const content = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-sprechen.content.json`, 'utf8'));
const solutions = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-sprechen.solutions.json`, 'utf8'));
const MODULE_ID = '55555555-5555-4555-8555-555555555555';
const USER = { id: 'aaaaaaaa-0000-4000-8000-000000000004', email: 'speaker@example.com' };
const PRESENTATION = content.parts[0].partner.presentationAudio;

let attempts = {};
let sessionsUsed = 0;
const SESSIONS_LIMIT = 3;
let partnerLib, shared, grader;
const log = { tts: [], partner: [], transcribe: [], submits: [], media: [] };
const slowOnce = new Set(['t2_p2']);
const ttsFail = new Set(['t1_p_antwort']);
const emptyOnce = { intro_a: 2 }; // the first two recordings of intro_a: nothing understood

function wav(seconds, hz = 440) {
  const n = Math.round(8000 * seconds);
  const data = Buffer.alloc(n);
  for (let i = 0; i < n; i++) data[i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * hz * i) / 8000));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24);
  h.writeUInt32LE(8000, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, data]);
}
const VOICE = wav(0.4);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function session() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, email: USER.email, exp, role: 'authenticated' })}.sig`,
    token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r',
    user: { id: USER.id, aud: 'authenticated', role: 'authenticated', email: USER.email, email_confirmed_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, identities: [] },
  };
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const eqs = (url) => Object.fromEntries([...url.searchParams].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)]));
const shape = (req, rows) => /vnd\.pgrst\.object/.test(req.headers()['accept'] || '') ? rows[0] : rows;
const pub = (a) => ({ id: a.id, module_id: a.module_id, status: a.status, started_at: a.started_at, submitted_at: a.submitted_at ?? null,
  answers: {}, progress: {}, texts: null, score: a.score ?? null, raw_score: null, criteria: a.criteria ?? null, feedback: a.feedback ?? null,
  transcript: a.transcript ?? null });

// What the fake transcription "hears" for each user stage.
const SAID = {
  intro_a: 'Ich bin heute mit dem Bus gekommen.',
  t1_vortrag: 'Ich spreche heute über Wohnen in der Stadt. Zuerst beschreibe ich verschiedene Wohnformen, zum Beispiel die Wohngemeinschaft, die eigene Wohnung und das Wohnen bei den Eltern. '
    + 'Die Wohngemeinschaft ist günstig und man ist nicht allein, aber es gibt manchmal Streit. Die eigene Wohnung ist ruhig, aber sehr teuer. Ich wohne selbst in einer WG und finde das gut. Zum Schluss: Jeder muss die passende Form für sich finden. Vielen Dank.',
  t1_p_frage_a: 'Ja, wir teilen die Küche und das Bad, und wir kochen oft zusammen am Wochenende.',
  t1_pr_frage_a: 'Ich glaube, in der Zukunft werden mehr Menschen in kleinen Wohnungen leben, weil die Mieten steigen.',
  t1_a_frage: 'Danke für Ihren interessanten Vortrag. Wo haben Sie Ihre Tandempartnerin kennengelernt?',
  t2_a1: 'Ich bin dafür, dass Museen kostenlos sind, weil Bildung für alle wichtig ist.',
  t2_a2: 'Das stimmt, aber die Museen bekommen schon Geld vom Staat.',
  t2_a3: 'Ich denke, mehr Besucher sind gut für die Stadt und für die Kultur.',
  t2_a4: 'Da haben Sie recht, vielleicht ist ein freier Tag pro Woche ein guter Kompromiss.',
  t2_a5: 'Ich bleibe dabei, dass Kunst für alle offen sein sollte.',
  t2_a6: 'Ja, das finde ich auch wichtig.',
  t2_schluss_a: 'Zusammenfassend bin ich dafür, dass Museen kostenlos sind.',
};

function fakePartnerModel(stage) {
  if (stage.startsWith('t2_p') && stage !== 't2_schluss_p') {
    const n = Number(stage.slice(4));
    return JSON.stringify({ say: `Da haben Sie recht, aber ein kleiner Eintrittspreis ist kein echtes Hindernis.${n % 2 === 0 ? ' Was meinen Sie dazu?' : ''}`,
      userStance: 'dafür', coveredStichpunkte: [n], endsWithQuestion: n % 2 === 0 });
  }
  return JSON.stringify({ say: {
    t1_p_frage: 'Sie haben gesagt, dass Sie in einer WG wohnen. Wie teilen Sie sich die Arbeit?',
    t1_pr_frage: 'Wie wird man Ihrer Meinung nach in Zukunft wohnen?',
    t1_p_antwort: 'Danke für die Rückmeldung. Wir haben uns an der Uni kennengelernt.',
    t2_schluss_p: 'Ich bin weiterhin dagegen.',
  }[stage], userStance: 'unklar', coveredStichpunkte: [], endsWithQuestion: false });
}

const graderAnswer = (messages) => {
  const u = messages[1].content;
  const o = { ausspracheSchaetzung: 'C', tipps: ['Sprechen Sie länger.', 'Nutzen Sie Konnektoren.', 'Reagieren Sie auf Argumente.'] };
  if (u.includes('TEIL 1')) o.teil1 = { folien: ['angemessen', 'angemessen', 'teilweise'], struktur: { einleitung: true, hauptteil: true, schluss: true },
    erfuellung: 'B', kohaerenz: 'B', wortschatz: 'C', strukturen: 'B', fragenAntworten: 'B',
    begruendung: { erfuellung: 'Die Punkte sind behandelt.', kohaerenz: 'Klar gegliedert.', wortschatz: 'Eher einfach.', strukturen: 'Meist korrekt.', fragenAntworten: 'Passende Antworten.' } };
  if (u.includes('TEIL 2')) o.teil2 = { funktionen: { standpunkt: 'angemessen', argumentieren: 'angemessen', reagieren: 'teilweise', zusammenfassen: 'angemessen' },
    erfuellung: 'B', interaktion: 'B', wortschatz: 'C', strukturen: 'B',
    begruendung: { erfuellung: 'Standpunkt klar.', interaktion: 'Geht auf die Partnerin ein.', wortschatz: 'Einfach.', strukturen: 'Meist korrekt.' } };
  return { content: JSON.stringify(o), usage: { prompt_tokens: 1, completion_tokens: 1 } };
};

function field(buf, name) {
  const s = buf.toString('latin1');
  const m = s.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)\\r\\n`));
  return m ? m[1] : null;
}

async function supabase(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const url = new URL(req.url());
  const p = url.pathname;
  let body = null;
  try { body = req.postDataJSON?.() ?? null; } catch { body = null; }
  if (p === '/auth/v1/token') return json(route, 200, session());
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
  if (p === '/rest/v1/rpc/web_my_access') return json(route, 200, { launched: false, tester: true, allowed: true });
  if (p === '/rest/v1/rpc/web_now') return json(route, 200, new Date().toISOString());
  if (p === '/rest/v1/rpc/web_abandon_attempts') {
    const gone = Object.values(attempts).filter((a) => a.status === 'in_progress');
    for (const a of gone) delete attempts[a.id];
    return json(route, 200, gone.length);
  }
  if (p === '/rest/v1/rpc/web_my_usage') {
    return json(route, 200, { evaluations: { used: 0, limit: 4 }, speaking_sessions: { used: sessionsUsed, limit: SESSIONS_LIMIT }, tts_chars: { used: 0, limit: 15000 }, resets_at: new Date(Date.now() + 5 * 3600e3).toISOString() });
  }
  if (p === '/rest/v1/rpc/web_catalog') {
    const mine = Object.values(attempts).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const scored = mine.filter((a) => a.status === 'scored');
    return json(route, 200, [{ provider: 'goethe', level: 'b2', exam_number: 1, module: 'sprechen', is_free: false, locked: false, published: true,
      module_id: MODULE_ID, attempt_id: mine[0]?.id ?? null, attempt_status: mine[0]?.status ?? null,
      last_score: scored[0]?.score ?? null, last_scored_at: scored[0]?.submitted_at ?? null }]);
  }
  if (p === '/rest/v1/web_exam_modules') {
    return json(route, 200, shape(req, eqs(url).module === 'sprechen' ? [{ id: MODULE_ID, is_free: false, content }] : []));
  }
  if (p === '/rest/v1/web_attempts') {
    const f = eqs(url);
    const match = (a) => Object.entries(f).every(([k, v]) => String(a[k]) === v);
    if (req.method() === 'GET') {
      let rows = Object.values(attempts).filter(match);
      const st = url.searchParams.get('status');
      if (st?.startsWith('in.')) rows = rows.filter((a) => st.slice(4, -1).split(',').includes(a.status));
      rows.sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
      return json(route, 200, shape(req, rows.map(pub)));
    }
    if (req.method() === 'POST') {
      if (Object.values(attempts).some((a) => a.status === 'in_progress')) return json(route, 409, { code: '23505' });
      const a = { id: crypto.randomUUID(), module_id: MODULE_ID, status: 'in_progress', started_at: new Date().toISOString(), transcript: null };
      attempts[a.id] = a;
      return json(route, 201, shape(req, [pub(a)]));
    }
  }
  const a = (id) => attempts[id];
  if (p === '/functions/v1/web-partner') {
    const at = a(body.attempt_id);
    if (!at || at.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    if (body.action === 'start') {
      if (at.transcript?.started_at) return json(route, 200, { started: true, transcript: at.transcript });
      if (sessionsUsed >= SESSIONS_LIMIT) return json(route, 429, { error: 'quota_exceeded', limit: SESSIONS_LIMIT });
      sessionsUsed += 1;
      at.transcript = { ...shared.emptyTranscript(body.topic), fallback_side: 'dagegen' };
      log.partner.push(`start ${body.topic}`);
      return json(route, 200, { started: true, transcript: at.transcript });
    }
    const stage = body.stage;
    const notReady = partnerLib.stageReady(stage, at.transcript);
    if (notReady) return json(route, 409, { error: notReady });
    log.partner.push(`${stage}${body.fallback ? ' fallback' : ''}`);
    if (slowOnce.delete(stage)) await new Promise((r) => setTimeout(r, 11000));
    const input = { content, solutions, transcript: at.transcript };
    const reply = body.fallback ? partnerLib.fallbackReply(stage, input) : { ...partnerLib.parseReply(fakePartnerModel(stage), stage), fallback: false };
    at.transcript = partnerLib.applyReply(at.transcript, stage, reply, solutions);
    return json(route, 200, { say: reply.say, endsWithQuestion: reply.endsWithQuestion, userStance: reply.userStance, fallback: Boolean(reply.fallback) });
  }
  if (p === '/functions/v1/web-transcribe') {
    const buf = req.postDataBuffer();
    const at = a(field(buf, 'attempt_id'));
    const stage = field(buf, 'stage');
    const fin = field(buf, 'final') === '1';
    const sec = Number(field(buf, 'sec')) / SCALE; // undo the test time scale
    const hasFile = /name="file"; filename="turn\.(webm|m4a|ogg)"/.test(buf.toString('latin1'));
    log.transcribe.push(`${stage}${fin ? ' final' : ''}${hasFile ? '' : ' NOFILE'}`);
    if (!at || at.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    let text = SAID[stage] ?? 'Das finde ich gut.';
    if (emptyOnce[stage] > 0) { emptyOnce[stage] -= 1; text = ''; }
    const stored = Boolean(text) || fin;
    if (stored) at.transcript = shared.putTurn(at.transcript, stage, { text, sec, words: shared.countWords(text), pauses: Number(field(buf, 'pauses')) || 0 });
    return json(route, 200, { text, words: shared.countWords(text), stored });
  }
  if (p === '/functions/v1/web-tts') {
    const kind = body.line ? `line:${body.line}` : body.asset ? `asset:${body.asset}` : `stage:${body.stage}`;
    log.tts.push(kind);
    if (body.stage && ttsFail.delete(body.stage)) return json(route, 502, { error: 'tts_failed' });
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: VOICE });
  }
  if (p === '/functions/v1/web-submit') {
    const at = a(body.attempt_id);
    log.submits.push(body);
    if (!at) return json(route, 404, { error: 'attempt_not_found' });
    if (at.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    Object.assign(at, { status: 'submitted', submitted_at: new Date().toISOString(), criteria: { pending: true } });
    setTimeout(async () => {
      const r = await grader.evaluateSprechen({ content, transcript: at.transcript, snippets: body.snippets,
        callModel: async (m) => graderAnswer(m),
        callAudio: async () => ({ content: '{"satzmelodie":"B","wortakzent":"B","laute":"C","gesamt":"B","begruendung":"Gut verständlich, einzelne Laute weichen ab."}' }) });
      Object.assign(at, { status: 'scored', score: r.score, criteria: r.criteria, feedback: r.feedback });
    }, 2500);
    return json(route, 202, { attempt: pub(at), pending: true });
  }
  return json(route, 404, { message: 'stub: ' + req.method() + ' ' + p });
}

async function media(route) {
  const file = new URL(route.request().url()).pathname.split('/').pop();
  log.media.push(file);
  // Only the partner's presentation exists as a file; everything else comes from web-tts.
  if (file === PRESENTATION) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: wav(1.5, 330) });
  return route.fulfill({ status: 404, headers: cors, body: '' });
}

// As in the mobile app an exam starts from the exam list (here its only
// module is Sprechen), never from a link; leaving ends it.
async function startExam(p) {
  await open(p, '/app/goethe/b2');
  await p.getByRole('button', { name: 'Exam 1: Access Granted', exact: true }).click({ force: true });
  await p.waitForURL(BASE + '/app/exam/goethe/b2/1/sprechen', { timeout: 20000 });
  await semantics(p);
}
async function leave(p) {
  await p.getByRole('button', { name: 'Back', exact: true }).click({ force: true });
  await p.getByText('Ihre Antworten gehen verloren.').first().waitFor({ timeout: 8000 });
  await p.getByRole('button', { name: 'Verlassen', exact: true }).click({ force: true });
  await p.waitForURL(BASE + '/app/', { timeout: 15000 });
}

const fakeTurnstile = `window.turnstile = { render(el, o) { setTimeout(() => o.callback('tok'), 50); return 'w'; }, reset() {}, remove() {} };`;
// Goethe B2 shows no pictures: any picture request is a failure.
const pictureRequests = [];
async function newPage(browser, opts = {}, init = null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, permissions: ['microphone'], ...opts });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('request', (r) => { if (r.url().startsWith('https://media.germanexamprep.org/') && /\.(jpe?g|png|webp)(\?|$)/i.test(r.url())) pictureRequests.push(r.url()); });
  await page.route('https://stub.supabase.test/**', supabase);
  await page.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: fakeTurnstile }));
  await page.route(`${content.mediaBase}**`, media);
  return page;
}
async function semantics(page) {
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
  await page.waitForTimeout(400);
}
async function open(page, path) {
  await page.goto(BASE + path);
  await page.waitForSelector('flutter-view', { state: 'attached' });
  await semantics(page);
}
const btn = (page, name, exact = true) => page.getByRole('button', { name, exact });
const tap = async (page, name) => { const l = btn(page, name); await l.waitFor(); await l.click({ force: true }); await page.waitForTimeout(200); };
async function seeText(page, text, timeout = 15000) { await page.getByText(text, { exact: false }).first().waitFor({ timeout }); }
async function shot(page, name) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }); }
async function login(page) {
  await open(page, '/app/login/');
  await page.getByRole('textbox', { name: 'Email', exact: true }).click(); await page.keyboard.type(USER.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).click(); await page.keyboard.type('pw-12345678');
  await page.waitForTimeout(300);
  await btn(page, 'Log in').click();
  await page.waitForURL(BASE + '/app/');
  await semantics(page);
}
const current = () => Object.values(attempts).find((x) => x.status === 'in_progress');

/** Waits until it is the user's turn for [stage], then speaks for [ms] and stops. */
async function speak(page, stage, ms = 1200, timeout = 40000) {
  const t0 = Date.now();
  const mic = btn(page, 'Sprechen');
  for (;;) {
    if (await mic.count() && await mic.first().isEnabled().catch(() => false)) break;
    if (Date.now() - t0 > timeout) throw new Error(`no turn for ${stage} (transcribed: ${log.transcribe.join(', ')})`);
    await page.waitForTimeout(150);
  }
  const n = log.transcribe.length;
  await mic.first().click({ force: true });
  await btn(page, 'Stopp').waitFor({ timeout: 5000 });
  await page.waitForTimeout(ms);
  if (ms >= 0) await btn(page, 'Stopp').click({ force: true }).catch(() => {});
  const t1 = Date.now();
  while (log.transcribe.length === n) {
    if (Date.now() - t1 > 20000) throw new Error(`${stage} not uploaded`);
    await page.waitForTimeout(100);
  }
  assert.ok(log.transcribe[log.transcribe.length - 1].startsWith(stage), `expected ${stage}, got ${log.transcribe.at(-1)}`);
}

const results = [];
let failPage = null;
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) {
    results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]);
    if (failPage) await failPage.screenshot({ path: `${SHOTS}/fail-${results.length}.png` }).catch(() => {});
  }
}

(async () => {
  partnerLib = await import(`${REPO}/supabase/functions/web-partner/partner.js`);
  shared = await import(`${REPO}/supabase/functions/_shared/sprechen.js`);
  grader = await import(`${REPO}/supabase/functions/web-evaluate/sprechen_grader.js`);
  const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const page = await newPage(browser);
  failPage = page;
  try {
    await step('countdown → preparation: timer, two topics, Teil 2 question, Bereit needs a topic', async () => {
      await login(page);
      await open(page, '/app/goethe/b2');
      await page.getByRole('button', { name: 'Exam 1: Access Granted', exact: true }).click({ force: true });
      await seeText(page, 'Modul Sprechen · 2 Teile');
      await page.waitForURL(BASE + '/app/exam/goethe/b2/1/sprechen', { timeout: 15000 });
      await semantics(page);
      await page.getByText(/^Vorbereitung 0:[0-4]\d$/).first().waitFor();
      for (const t of content.parts[0].topics) await seeText(page, t.title);
      await seeText(page, content.parts[1].question);
      for (const s of content.parts[1].stichpunkte) await seeText(page, s);
      assert.equal(await btn(page, 'CHOOSE A TOPIC FIRST').isEnabled(), false);
      await shot(page, 'sprechen-prep-desktop');
    });

    await step('microphone test: 5 s recording, played back', async () => {
      await tap(page, 'TEST MICROPHONE');
      await seeText(page, 'Aufnahme läuft');
      await page.getByText(/The microphone works\.|Nothing could be heard/).first().waitFor({ timeout: 15000 });
    });

    await step('topic 2 chosen, notes typed, Bereit starts the exam (one speaking session)', async () => {
      await btn(page, 'DIESES THEMA WÄHLEN').first().click({ force: true }); // first card = topic 1
      await btn(page, 'THEMA 1 GEWÄHLT').waitFor();
      const second = btn(page, 'DIESES THEMA WÄHLEN');
      await second.click({ force: true });
      await btn(page, 'THEMA 2 GEWÄHLT').waitFor();
      await page.getByRole('textbox').first().click({ force: true });
      await page.keyboard.type('WG: billig, Streit');
      await tap(page, 'START EXAM');
      await page.waitForFunction(() => true);
      const t0 = Date.now();
      while (!log.partner.includes('start 2')) { if (Date.now() - t0 > 10000) throw new Error('not started'); await page.waitForTimeout(100); }
      assert.equal(sessionsUsed, 1);
    });

    await step('intro: Prüferin lines voiced by web-tts (files missing); nothing understood → asked once to repeat, then kept empty', async () => {
      await speak(page, 'intro_a');
      await seeText(page, 'Bitte wiederholen Sie', 15000);
      await speak(page, 'intro_a');
      assert.deepEqual(log.transcribe.slice(0, 2), ['intro_a', 'intro_a final']);
      assert.equal(current().transcript.turns.intro_a.text, '');
      assert.ok(log.tts.includes('line:begruessung') && log.tts.includes('line:nicht_verstanden'), log.tts.join(','));
      assert.ok(log.media.includes('pruefer_begruessung.m4a'), 'tried the file first');
    });

    await step('Vortrag: own topic card; stop before 2:00 asks first; stops by itself at 4:00 (scaled)', async () => {
      await seeText(page, 'IHR THEMA', 20000);
      await seeText(page, content.parts[0].topics[1].title);
      const mic = btn(page, 'Sprechen');
      const t0 = Date.now();
      while (!(await mic.count() && await mic.first().isEnabled().catch(() => false))) {
        if (Date.now() - t0 > 30000) throw new Error('no Vortrag turn');
        await page.waitForTimeout(150);
      }
      await mic.first().click({ force: true });
      await page.waitForTimeout(800);
      await shot(page, 'sprechen-vortrag-desktop');
      const n = log.transcribe.length;
      await btn(page, 'Stopp').click({ force: true });
      await seeText(page, 'Vortrag beenden?');
      await tap(page, 'Weiter sprechen');
      const t1 = Date.now();
      while (log.transcribe.length === n) { if (Date.now() - t1 > 20000) throw new Error('did not stop at 4:00'); await page.waitForTimeout(200); }
      assert.equal(log.transcribe.at(-1), 't1_vortrag');
      assert.ok(log.tts.includes('line:noch_30'), '"noch 30 Sekunden" was said');
      assert.ok(current().transcript.turns.t1_vortrag.sec >= 230, `recorded ${current().transcript.turns.t1_vortrag.sec}`);
    });

    await step('partner asks about the Vortrag (live TTS), user answers; Prüferin asks', async () => {
      await speak(page, 't1_p_frage_a');
      assert.ok(log.partner.includes('t1_p_frage'));
      assert.ok(log.tts.includes('stage:t1_p_frage'));
    });

    await step('the Prüferin asks; user answers', async () => {
      await speak(page, 't1_pr_frage_a');
      assert.ok(log.tts.includes('stage:t1_pr_frage'));
    });

    await step('partner presentation from the file (no TTS), partner topic card; question to the partner; TTS error → subtitle', async () => {
      await seeText(page, `VORTRAG VON ${content.parts[0].partner.name.toUpperCase()}`, 20000);
      await speak(page, 't1_a_frage');
      assert.ok(log.media.includes(PRESENTATION));
      assert.ok(!log.tts.includes(`asset:${PRESENTATION}`));
      await seeText(page, 'Wir haben uns an der Uni kennengelernt', 20000);
    });

    await step('Teil 2: question, discussion with partner turns, one partner timeout → fallback sentence, summary', async () => {
      await seeText(page, 'TEIL 2 · DISKUSSION', 20000);
      await shot(page, 'sprechen-teil2-desktop');
      for (let n = 1; n <= 6; n++) {
        await speak(page, '', 900, 40000).catch((e) => { throw e; });
        const last = log.transcribe.at(-1);
        if (last.startsWith('t2_schluss_a')) break;
      }
      if (!log.transcribe.at(-1).startsWith('t2_schluss_a')) await speak(page, 't2_schluss_a', 900);
      const t2 = log.transcribe.filter((x) => /^t2_a\d/.test(x)).length;
      assert.ok(t2 >= 4 && t2 <= 6, `${t2} user turns`);
      assert.ok(log.partner.includes('t2_p2 fallback'), log.partner.join(','));
      assert.ok(log.tts.includes('line:zum_schluss'));
    });

    await step('hand-in: Aussprache snippets (WAV), "Ihre Leistung wird bewertet", result with letters, tips and transcript', async () => {
      await seeText(page, 'Ihre Leistung wird bewertet', 40000);
      await page.waitForURL(/\/sprechen\/result/, { timeout: 30000 });
      const sub = log.submits.at(-1);
      assert.ok(sub.snippets.length >= 1, 'snippets sent');
      for (const s of sub.snippets) assert.ok(s.wav.startsWith('UklGR'), `${s.label} is a WAV`);
      assert.ok(log.partner.includes('t2_schluss_p'));
      await semantics(page);
      await seeText(page, 'Bewertung · Sprechen', 30000);
      await seeText(page, 'Teil 1 · Vortrag');
      await seeText(page, 'Teil 2 · Diskussion');
      await seeText(page, 'Aussprache');
      await seeText(page, 'Nutzen Sie Konnektoren.');
      await seeText(page, 'Your contributions (transcript)');
      await seeText(page, SAID.t2_a1);
      const a = Object.values(attempts).find((x) => x.status === 'scored');
      assert.equal(a.criteria.aussprache.source, 'audio');
      await shot(page, 'sprechen-result-desktop');
    });

    await step('phone layout: preparation and exam in one column', async () => {
      const phone = await newPage(browser, { ...devices['iPhone 13'] });
      await login(phone);
      await startExam(phone);
      await seeText(phone, 'MICROPHONE TEST');
      await shot(phone, 'sprechen-prep-phone');
      await phone.context().close();
      // leave the new attempt as it is (in preparation) for the next steps
    });

    await step('daily limit: remaining sessions shown; at 0 "LIMIT REACHED" and when it starts again; a 429 shows the same', async () => {
      sessionsUsed = SESSIONS_LIMIT - 1;
      await startExam(page);
      await seeText(page, `Remaining Quota: 1 / ${SESSIONS_LIMIT}`);
      assert.equal(sessionsUsed, SESSIONS_LIMIT - 1, 'opening the preparation takes no session (mobile: only START EXAM)');
      await leave(page);
      sessionsUsed = SESSIONS_LIMIT;
      await startExam(page);
      await seeText(page, `Remaining Quota: 0 / ${SESSIONS_LIMIT}`);
      await btn(page, 'LIMIT REACHED').waitFor();
      await seeText(page, 'Your quota renews');
      await shot(page, 'sprechen-limit');
      // Used up in another tab meanwhile: the server refuses the start (429).
      await leave(page);
      sessionsUsed = SESSIONS_LIMIT - 1;
      await startExam(page);
      await btn(page, 'DIESES THEMA WÄHLEN').first().click({ force: true });
      sessionsUsed = SESSIONS_LIMIT;
      await tap(page, 'START EXAM');
      await seeText(page, 'You have reached your daily speaking exam quota.');
      await seeText(page, 'Your quota renews');
    });

    await step('microphone refused: the exam does not start, "No microphone"', async () => {
      sessionsUsed = 0;
      const denied = await newPage(browser, {}, () => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
      });
      await login(denied);
      await startExam(denied);
      await btn(denied, 'DIESES THEMA WÄHLEN').first().click({ force: true });
      await tap(denied, 'START EXAM');
      await seeText(denied, 'No microphone');
      assert.equal(sessionsUsed, 0, 'no session taken');
      await denied.context().close();
    });

    await step('as in the mobile app: "Teil 2 ›" while Teil 1 runs, "Fertig ›" in Teil 2 → hand-in at once', async () => {
      await leave(page);
      sessionsUsed = 0;
      await startExam(page);
      await btn(page, 'DIESES THEMA WÄHLEN').first().click({ force: true });
      await tap(page, 'START EXAM');
      await btn(page, 'Teil 2 ›').waitFor({ timeout: 20000 });
      await shot(page, 'sprechen-nav-teil1');
      const before = log.transcribe.length;
      await tap(page, 'Teil 2 ›'); // while the Prüferin speaks
      await seeText(page, 'TEIL 2 · DISKUSSION', 20000);
      await btn(page, 'Fertig ›').waitFor({ timeout: 20000 });
      assert.equal(log.transcribe.length, before, 'nothing of Teil 1 transcribed after the skip');
      await shot(page, 'sprechen-nav-teil2');
      await tap(page, 'Fertig ›');
      await page.waitForURL(/\/sprechen\/result/, { timeout: 30000 });
      await semantics(page);
      await seeText(page, 'Bewertung · Sprechen', 30000);
      await shot(page, 'sprechen-nav-result');
    });

    await step('reload during the exam: nothing is resumed (as in the mobile app): exam list; the session stays used', async () => {
      await page.getByRole('button', { name: 'BACK TO MAIN MENU', exact: true }).click({ force: true });
      await page.waitForURL(BASE + '/app/');
      const used = sessionsUsed;
      await startExam(page);
      await btn(page, 'DIESES THEMA WÄHLEN').first().click({ force: true });
      await tap(page, 'START EXAM');
      await btn(page, 'Teil 2 ›').waitFor({ timeout: 20000 });
      assert.equal(sessionsUsed, used + 1);
      await page.reload();
      await page.waitForSelector('flutter-view', { state: 'attached' });
      await page.waitForURL(BASE + '/app/goethe/b2', { timeout: 15000 });
      await page.waitForTimeout(500);
      assert.equal(current(), undefined, 'unfinished attempt deleted');
      assert.equal(sessionsUsed, used + 1, 'the session is not given back');
    });
  } finally {
    await browser.close();
    srv.kill();
  }
  results.push([pictureRequests.length ? 'FAIL' : 'PASS', `no picture requests (${pictureRequests.length})`]);
  for (const [s, n] of results) console.log(s, n);
  console.log('tts', log.tts.length, 'partner', log.partner.join(' '));
  const failed = results.filter(([s]) => s === 'FAIL').length;
  console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
