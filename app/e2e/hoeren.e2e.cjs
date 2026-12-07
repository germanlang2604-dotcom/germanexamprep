// Hören against a stubbed Supabase and stubbed media: one recording per Teil
// (horen_teil1…4.m4a, as in the mobile app; reading times, signals and
// repeats are inside the files), played once; the next Teil starts when it
// ends; check time and automatic submit; reload → the Teil's recording
// starts again; missing recordings.
// Needs an app build with --dart-define=TEST_TIME_SCALE=0.05 (check time
// × 0.05; the test recordings are 5 s long).
// Usage: node hoeren.e2e.cjs <dist> <shots> <repo>
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');

const [DIST, SHOTS, REPO] = process.argv.slice(2);
const BASE = 'http://localhost:8080';
const content = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-hoeren.content.json`, 'utf8'));
const solutions = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-hoeren.solutions.json`, 'utf8'));
const MODULE_ID = '33333333-3333-4333-8333-333333333333';
const USER = { id: 'aaaaaaaa-0000-4000-8000-000000000002', email: 'listener@example.com' };

let attempts = {};
let scoring;
let tester = true;
let missingMedia = new Set();
const mediaRequests = [];

// A WAV tone of [seconds] (8 kHz, 8 bit), served for every recording.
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
const RECORDING = wav(5.0);
const LONG = wav(12.0); // Teil 2: long enough to reload in the middle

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
  answers: a.answers, progress: a.progress, score: a.score ?? null, raw_score: a.raw_score ?? null, criteria: a.criteria ?? null, feedback: null });

// The database rule (migration 20261206090000): Teile only forward, answers
// of finished Teile unchanged.
function guard(a, next) {
  const oldTeil = a.progress?.teil ?? 1;
  const newTeil = next.progress?.teil ?? oldTeil;
  if (newTeil < oldTeil || newTeil > 4) return false;
  const answers = next.answers ?? a.answers;
  for (const [id, t] of Object.entries(content.itemTeil)) {
    if (t < oldTeil && (answers[id] ?? null) !== (a.answers[id] ?? null)) return false;
  }
  return true;
}
const patches = [];

async function supabase(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const url = new URL(req.url());
  const body = req.postDataJSON?.() ?? null;
  const p = url.pathname;
  if (p === '/auth/v1/token') return json(route, 200, session());
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
  if (p === '/rest/v1/rpc/web_my_access') return json(route, 200, { launched: !tester, tester, allowed: true });
  if (p === '/rest/v1/rpc/web_now') return json(route, 200, new Date().toISOString());
  if (p === '/rest/v1/rpc/web_catalog') {
    const mine = Object.values(attempts).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const scored = mine.filter((a) => a.status === 'scored');
    return json(route, 200, [
      { provider: 'goethe', level: 'b2', exam_number: 1, module: 'hoeren', is_free: true, locked: false, published: true,
        module_id: MODULE_ID, attempt_id: mine[0]?.id ?? null, attempt_status: mine[0]?.status ?? null,
        last_score: scored[0]?.score ?? null, last_scored_at: scored[0]?.submitted_at ?? null },
    ]);
  }
  if (p === '/rest/v1/web_exam_modules') {
    const f = eqs(url);
    const rows = f.module === 'hoeren' && f.exam_number === '1' ? [{ id: MODULE_ID, is_free: true, content }] : [];
    return json(route, 200, shape(req, rows));
  }
  if (p === '/rest/v1/web_attempts') {
    const f = eqs(url);
    const match = (a) => Object.entries(f).every(([k, v]) => String(a[k]) === v);
    if (req.method() === 'GET') {
      let rows = Object.values(attempts).filter(match);
      if (url.searchParams.get('order')?.startsWith('submitted_at.desc')) rows.sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
      if (url.searchParams.get('limit')) rows = rows.slice(0, Number(url.searchParams.get('limit')));
      return json(route, 200, shape(req, rows.map(pub)));
    }
    if (req.method() === 'POST') {
      if (Object.values(attempts).some((a) => a.status === 'in_progress')) return json(route, 409, { code: '23505', message: 'duplicate' });
      const a = { id: crypto.randomUUID(), module_id: body.module_id, status: 'in_progress', started_at: new Date().toISOString(), answers: {}, progress: {} };
      attempts[a.id] = a;
      return json(route, 201, shape(req, [pub(a)]));
    }
    if (req.method() === 'PATCH') {
      const rows = Object.values(attempts).filter((a) => match(a) && a.status === 'in_progress');
      for (const a of rows) {
        patches.push(body);
        if (!guard(a, body)) return json(route, 400, { code: '23514', message: 'Hören: answers of a finished Teil cannot change' });
        if (body.answers) a.answers = body.answers;
        if (body.progress) a.progress = body.progress;
      }
      return json(route, 200, shape(req, rows.map(pub)));
    }
  }
  if (p === '/functions/v1/web-submit') {
    const a = attempts[body.attempt_id];
    if (!a) return json(route, 404, { error: 'attempt_not_found' });
    if (a.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    const ids = Object.keys(solutions.answers);
    const saved = scoring.cleanAnswers(a.answers, ids);
    const given = scoring.keepFinishedTeile(scoring.cleanAnswers(body.answers, ids), saved, content.itemTeil, a.progress?.teil ?? 1);
    const r = scoring.scoreLesen({ answers: given, solutions });
    Object.assign(a, { answers: r.answers, raw_score: r.raw, score: r.score, criteria: { ...r.criteria, overdue: false },
      status: 'scored', submitted_at: new Date().toISOString() });
    return json(route, 200, { attempt: pub(a), overdue: false });
  }
  return json(route, 404, { message: 'stub: ' + req.method() + ' ' + p });
}

async function media(route) {
  const file = route.request().url().split('/').pop();
  mediaRequests.push(file);
  if (missingMedia.has(file) || file.endsWith('.jpg')) return route.fulfill({ status: 404, headers: cors, body: '' });
  return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'audio/wav' }, body: file === 'horen_teil2.m4a' ? LONG : RECORDING });
}

const fakeTurnstile = `window.turnstile = { render(el, o) { setTimeout(() => o.callback('tok'), 50); return 'w'; }, reset() {}, remove() {} };`;
// Goethe B2 shows no pictures: any picture request is a failure.
const pictureRequests = [];
async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('request', (r) => { if (r.url().startsWith('https://media.germanexamprep.org/') && /\.(jpe?g|png|webp)(\?|$)/i.test(r.url())) pictureRequests.push(r.url()); });
  await page.route('https://stub.supabase.test/**', supabase);
  await page.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: fakeTurnstile }));
  await page.route('https://media.germanexamprep.org/**', media);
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
// The page redraws all the time while timers and audio run; Playwright's
// "stable" check then never settles. Positions are fixed, so click directly.
const tap = async (page, name) => { const l = btn(page, name); await l.waitFor(); await l.click({ force: true }); await page.waitForTimeout(150); };
async function seeText(page, text, timeout = 15000) { await page.getByText(text, { exact: false }).first().waitFor({ timeout }); }
async function status(page, re, timeout = 30000) { await page.getByText(re).first().waitFor({ timeout }); }
async function shot(page, name) { await page.waitForTimeout(250); await page.screenshot({ path: `${SHOTS}/${name}.png` }); }
async function login(page) {
  await open(page, '/app/login/');
  await page.getByRole('textbox', { name: 'Email', exact: true }).click(); await page.keyboard.type(USER.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).click(); await page.keyboard.type('pw-12345678');
  await page.waitForTimeout(300);
  await tap(page, 'Log in');
  await page.waitForURL(BASE + '/app/');
  await semantics(page);
}
const current = () => Object.values(attempts).find((a) => a.status === 'in_progress');
const scoreCard = (page, score) => page.getByRole('progressbar', { name: new RegExp(`^Hören ${score} von 100,`) }).first();
const key = solutions.answers;

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); }
}

(async () => {
  scoring = await import(`${REPO}/supabase/functions/web-submit/scoring.js`);
  const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const page = await newPage(browser);
  const times = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) console.log('console:', m.text().slice(0, 160)); });

  await step('countdown: "Hören beginnt in...", Modul Hören · 4 Teile · ca. 40 Minuten', async () => {
    await login(page);
    await open(page, '/app/exam/goethe/b2/1/hoeren/intro');
    await seeText(page, 'Hören beginnt in...');
    await seeText(page, 'Modul Hören · 4 Teile · ca. 40 Minuten');
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/hoeren', { timeout: 15000 });
    await semantics(page);
  });

  await step('Teil 1: one recording (horen_teil1.m4a), downloaded first, played once; tasks open while it plays', async () => {
    await status(page, /^Teil 1 · 0:0\d$/);
    assert.deepEqual([...new Set(mediaRequests)].filter((f) => f.endsWith('.m4a')), ['horen_teil1.m4a'], mediaRequests.join(','));
    assert.ok(!mediaRequests.some((f) => /signal|_text\d/.test(f)), 'no signal or per-text files');
    await btn(page, 'Aufgabe 1: richtig').waitFor();
    await btn(page, 'Aufgabe 10: c').waitFor();
    await page.getByText('Teil 1, 0 of 10 answered, current', { exact: true }).first().waitFor();
    await seeText(page, 'Die Aufnahme läuft.');
    await tap(page, 'Aufgabe 1: falsch');       // while listening
    await tap(page, 'Aufgabe 2: b');
    await tap(page, 'Aufgabe 1: richtig');      // changed
    await shot(page, 'h-01-teil1');
  });

  await step('no pause, stop, seek or speed controls; volume only', async () => {
    const names = await page.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.textContent));
    assert.ok(!names.some((n) => /pause|stop|anhalten|vorspulen|zurückspulen|speed|tempo|wiederholen/i.test(n || '')), names.join(' | '));
    await page.getByRole('slider').first().waitFor();
  });

  await step('when the recording ends, Teil 2 starts by itself (progress saved; Teil 1 closed)', async () => {
    await status(page, /^Teil 2 · 0:\d\d$/, 20000);
    assert.equal(current().progress.teil, 2);
    await page.getByText('Teil 1, 2 of 10 answered, finished', { exact: true }).first().waitFor();
    await seeText(page, 'Sie hören diesen Teil zweimal.');
    await tap(page, 'Aufgabe 11: ' + key[11]);
    await shot(page, 'h-02-teil2');
  });

  await step('reload: the Teil 2 recording plays again from the start; answers kept; Teil 1 stays closed', async () => {
    for (let i = 0; i < 40 && current().answers['11'] !== key[11]; i++) await page.waitForTimeout(100);
    assert.equal(current().answers['11'], key[11], 'Teil 2 answer saved before the reload');
    const before = mediaRequests.filter((f) => f === 'horen_teil2.m4a').length;
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await semantics(page);
    await seeText(page, 'Hören Teil 2 beginnt von vorne');
    await page.getByText('Teil 2, 1 of 6 answered, current', { exact: true }).first().waitFor();
    await shot(page, 'h-03-resume');
    await tap(page, 'TEIL 2 STARTEN');
    await semantics(page);
    await status(page, /^Teil 2 · 0:1[012]$/);
    assert.ok(mediaRequests.filter((f) => f === 'horen_teil2.m4a').length > before, 'downloaded again');
    assert.equal(await page.getByRole('button', { name: 'Aufgabe 1: richtig' }).count(), 0, 'Teil 1 tasks are gone');
    const a = current();
    assert.equal(guard(a, { answers: { ...a.answers, 1: 'f' } }), false);
    assert.equal(guard(a, { progress: { teil: 1 } }), false);
  });

  await step('Teil 3: speakers (name, role) and who-said-what tasks', async () => {
    await status(page, /^Teil 3 · 0:0\d$/, 20000);
    await seeText(page, 'Personalberater');
    await tap(page, 'Aufgabe 17: a');
    await tap(page, 'Aufgabe 18: b');
    await shot(page, 'h-04-teil3');
  });

  await step('Teil 4, then 60 s check time (scaled), then automatic submit', async () => {
    await status(page, /^Teil 4 · 0:0\d$/, 20000);
    await tap(page, 'Aufgabe 23: ' + key[23]);
    await shot(page, 'h-05-teil4');
    await status(page, /^Kontrollzeit: [01]:\d\d$/, 20000);
    await btn(page, 'MODUL BEENDEN / KEINE RÜCKKEHR').waitFor();
    await shot(page, 'h-06-check');
    await page.waitForURL(/\/app\/exam\/goethe\/b2\/1\/hoeren\/result\?attempt=/, { timeout: 30000 });
    await semantics(page);
    // Each Teil's file once, plus Teil 2 again after the reload.
    const counts = Object.fromEntries([1, 2, 3, 4].map((n) => [n, mediaRequests.filter((f) => f === `horen_teil${n}.m4a`).length]));
    assert.deepEqual(counts, { 1: 1, 2: 2, 3: 1, 4: 1 });
  });

  await step('result: Hören score from web-submit, Teil counts, no solutions', async () => {
    const given = { 1: 'r', 2: 'b', 11: key[11], 17: 'a', 18: 'b', 23: key[23] };
    const want = scoring.scoreLesen({ answers: given, solutions });
    await scoreCard(page, want.score).waitFor({ timeout: 20000 });
    const name = await scoreCard(page, want.score).ariaSnapshot();
    for (const p of want.criteria.parts) assert.match(name, new RegExp(`Teil ${p.teil}[\\s\\S]*${p.correct} / ${p.total}`));
    for (const t of ['Ihre Antwort', 'Richtig:', 'Lösungen', 'Transkript']) assert.equal(await page.getByText(t, { exact: false }).count(), 0, t);
    await seeText(page, 'HÖREN WIEDERHOLEN');
    await shot(page, 'h-07-result');
  });

  await step('check time can be ended with MODUL BEENDEN', async () => {
    await tap(page, 'HÖREN WIEDERHOLEN');
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/hoeren', { timeout: 15000 });
    current().progress = { teil: 4 }; // jump to Teil 4 for this check
    await page.reload(); await page.waitForSelector('flutter-view', { state: 'attached' }); await semantics(page);
    await tap(page, 'TEIL 4 STARTEN');
    await status(page, /^Kontrollzeit/, 30000);
    await semantics(page);
    await tap(page, 'MODUL BEENDEN / KEINE RÜCKKEHR');
    await page.waitForURL(/result\?attempt=/, { timeout: 15000 });
  });

  await step('missing recording: "Audio not available yet"; testers skip it and continue when ready', async () => {
    missingMedia = new Set(['horen_teil3.m4a']);
    await open(page, '/app/exam/goethe/b2/1/hoeren/intro');
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/hoeren', { timeout: 15000 });
    current().progress = { teil: 3 };
    await page.reload(); await page.waitForSelector('flutter-view', { state: 'attached' }); await semantics(page);
    await tap(page, 'TEIL 3 STARTEN');
    await status(page, /^Audio not available yet$/);
    await seeText(page, 'horen_teil3.m4a');
    await tap(page, 'Skip audio (testers only)');
    await status(page, /^Teil 3 · ohne Audio$/);
    await tap(page, 'Aufgabe 17: b');          // tasks stay open
    await tap(page, 'WEITER ZU TEIL 4 (TESTER)');
    await status(page, /^Teil 4 · 0:0\d$/, 20000);
  });

  const phone = await newPage(browser, { ...devices['iPhone 13'] });
  await step('non-tester: no skip button, only "Erneut versuchen"', async () => {
    tester = false;
    attempts = {};
    missingMedia = new Set(['horen_teil1.m4a']);
    await login(phone);
    await open(phone, '/app/exam/goethe/b2/1/hoeren/intro');
    await phone.waitForURL(BASE + '/app/exam/goethe/b2/1/hoeren', { timeout: 15000 });
    await semantics(phone);
    await status(phone, /^Audio not available yet$/);
    assert.equal(await btn(phone, 'Skip audio (testers only)').count(), 0);
    await btn(phone, 'Erneut versuchen').waitFor();
    missingMedia = new Set();
    await tap(phone, 'Erneut versuchen');
    await status(phone, /^Teil 1 · 0:0\d$/);
    await shot(phone, 'h-08-phone-teil1');
  });

  await browser.close();
  srv.kill();
  results.push([pictureRequests.length ? 'FAIL' : 'PASS', `no picture requests (${pictureRequests.length})`]);
  for (const [s, n] of results) console.log(s, n);
  console.log(results.filter((r) => r[0] === 'PASS').length + '/' + results.length + ' passed');
  void times;
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
})();
