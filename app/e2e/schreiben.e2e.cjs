// Schreiben against a stubbed Supabase: writing, umlaut buttons, paste
// blocked, autosave every 10 s, reload, the 50 % warning, evaluation
// ("Ihre Leistung wird bewertet" → result with criteria), daily quota,
// automatic hand-in when the time is up. The stub scores with the real
// grading code (supabase/functions/web-evaluate/grader.js) and a fake model.
// Usage: node schreiben.e2e.cjs <dist> <shots> <repo>
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');

const [DIST, SHOTS, REPO] = process.argv.slice(2);
const BASE = 'http://localhost:8080';
const content = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-schreiben.content.json`, 'utf8'));
const solutions = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-schreiben.solutions.json`, 'utf8'));
const MODULE_ID = '44444444-4444-4444-8444-444444444444';
const USER = { id: 'aaaaaaaa-0000-4000-8000-000000000003', email: 'writer@example.com' };

let attempts = {};
let used = 0;
// Schreiben has no visible daily limit; only a hidden safety cap (30 a day).
const LIMIT = 30;
let grader;
const submits = [];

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
  answers: {}, progress: {}, texts: a.texts ?? null, score: a.score ?? null, raw_score: null, criteria: a.criteria ?? null, feedback: a.feedback ?? null });

// A fake grader: letters depend on the length of the text.
const graderAnswer = (messages) => {
  const u = messages[1].content;
  const teile = {};
  for (const n of [1, 2]) {
    if (!u.includes(`<<<TEXT_TEIL_${n}>>>`)) continue;
    teile[n] = {
      inhaltspunkte: [1, 2, 3, 4].map((i) => ({ bewertung: i < 4 ? 'angemessen' : 'teilweise', zitat: 'Text' })),
      register: 'B', themaVerfehlt: false, sprache: 'deutsch', kohaerenz: 'B', wortschatz: 'C', strukturen: 'B',
      begruendung: { erfuellung: 'Drei Punkte sind gut behandelt, einer nur kurz.', kohaerenz: 'Klarer Aufbau mit Einleitung und Schluss.',
        wortschatz: 'Der Wortschatz ist eher einfach.', strukturen: 'Meist korrekt, einige Fehler bei Nebensätzen.' },
      korrekturen: [{ original: 'weil ich habe', korrigiert: 'weil ich … habe' }, { original: 'fur', korrigiert: 'für' }],
    };
  }
  return { content: JSON.stringify({ teile }), usage: { prompt_tokens: 1, completion_tokens: 1 } };
};

async function supabase(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const url = new URL(req.url());
  const body = req.postDataJSON?.() ?? null;
  const p = url.pathname;
  if (p === '/auth/v1/token') return json(route, 200, session());
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
  if (p === '/rest/v1/rpc/web_my_access') return json(route, 200, { launched: false, tester: true, allowed: true });
  if (p === '/rest/v1/rpc/web_now') return json(route, 200, new Date().toISOString());
  if (p === '/rest/v1/rpc/web_abandon_attempts') {
    const gone = Object.values(attempts).filter((a) => a.status === 'in_progress');
    for (const a of gone) delete attempts[a.id];
    return json(route, 200, gone.length);
  }
  if (p === '/rest/v1/rpc/web_my_usage') return json(route, 200, { evaluations: { used, limit: LIMIT }, speaking_sessions: { used: 0, limit: 3 } });
  if (p === '/rest/v1/rpc/web_catalog') {
    const mine = Object.values(attempts).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const scored = mine.filter((a) => a.status === 'scored');
    return json(route, 200, [{ provider: 'goethe', level: 'b2', exam_number: 1, module: 'schreiben', is_free: false, locked: false, published: true,
      module_id: MODULE_ID, attempt_id: mine[0]?.id ?? null, attempt_status: mine[0]?.status ?? null,
      last_score: scored[0]?.score ?? null, last_scored_at: scored[0]?.submitted_at ?? null }]);
  }
  if (p === '/rest/v1/web_exam_modules') {
    const f = eqs(url);
    return json(route, 200, shape(req, f.module === 'schreiben' ? [{ id: MODULE_ID, is_free: false, content }] : []));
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
      const a = { id: crypto.randomUUID(), module_id: MODULE_ID, status: 'in_progress', started_at: nextStartedAt ?? new Date().toISOString(), texts: null };
      nextStartedAt = null;
      attempts[a.id] = a;
      return json(route, 201, shape(req, [pub(a)]));
    }
    if (req.method() === 'PATCH') {
      const rows = Object.values(attempts).filter((a) => match(a) && a.status === 'in_progress');
      for (const a of rows) { if (body.texts) { a.texts = body.texts; a.saves = (a.saves ?? 0) + 1; } }
      return json(route, 200, shape(req, rows.map(pub)));
    }
  }
  if (p === '/functions/v1/web-submit') {
    const a = attempts[body.attempt_id];
    submits.push(body);
    if (!a) return json(route, 404, { error: 'attempt_not_found' });
    if (a.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    if (used >= LIMIT) return json(route, 429, { error: 'quota_exceeded', limit: LIMIT });
    used += 1;
    Object.assign(a, { texts: body.texts ?? a.texts, status: 'submitted', submitted_at: new Date().toISOString(), criteria: { pending: true } });
    // The evaluation finishes a little later (as web-evaluate does).
    setTimeout(async () => {
      const r = await grader.evaluateSchreiben({ content, solutions, texts: a.texts ?? {}, callModel: async (m) => graderAnswer(m) });
      Object.assign(a, { status: 'scored', score: r.score, criteria: r.criteria, feedback: r.feedback });
    }, 2500);
    return json(route, 202, { attempt: pub(a), pending: true });
  }
  return json(route, 404, { message: 'stub: ' + req.method() + ' ' + p });
}

// Start time of the next attempt (test of the time limit).
let nextStartedAt = null;
// As in the mobile app an exam starts from the exam list (here its only
// module is Schreiben), never from a link.
async function startExam(p) {
  await open(p, '/app/goethe/b2');
  await p.getByRole('button', { name: 'Exam 1: Access Granted', exact: true }).click({ force: true });
  await p.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben/intro', { timeout: 15000 });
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
  await page.route('https://media.germanexamprep.org/**', (r) => r.fulfill({ status: 404, headers: cors, body: '' }));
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
const current = () => Object.values(attempts).find((a) => a.status === 'in_progress');
const editor = (page, teil) => page.getByRole('textbox', { name: `Text Teil ${teil}` });
async function write(page, teil, text) {
  await editor(page, teil).click({ force: true });
  await page.waitForTimeout(200);
  await page.keyboard.type(text, { delay: 0 });
}
const T1 = 'Ich finde privates Feuerwerk an Silvester problematisch. Viele Menschen lieben die bunten Raketen, weil sie den Jahreswechsel feiern wollen und weil es eine alte Tradition ist. Aber das Feuerwerk macht viel Lärm, Tiere bekommen Angst und die Luft wird schmutzig. Außerdem gibt es jedes Jahr Verletzte. Besser wäre ein zentrales Feuerwerk der Stadt oder eine Lichtshow mit Drohnen, die alle gemeinsam ansehen können. Dann haben alle Spaß, aber es gibt weniger Müll auf den Straßen und die Tiere haben ihre Ruhe. Das wäre für mich die beste Lösung. ';
const T2 = 'Sehr geehrter Herr Brandt, ich nutze den Fahrradkeller jeden Tag. ';
const W1 = T1.trim().split(/\s+/).length + 1; // + "üßÄ"
const W2 = T2.trim().split(/\s+/).length;

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); }
}

(async () => {
  grader = await import(`${REPO}/supabase/functions/web-evaluate/grader.js`);
  const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const page = await newPage(browser);
  try {
    await step('countdown: Modul Schreiben · 2 Teile · 75 Minuten', async () => {
      await login(page);
      await startExam(page);
      await seeText(page, 'Modul Schreiben · 2 Teile · 75 Minuten');
      await page.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben', { timeout: 15000 });
      await semantics(page);
      await page.getByText(/^Restzeit 7[45]:\d\d$/).first().waitFor();
    });

    await step('Teil 1: task, points, hints, suggested time; typing updates the word counter', async () => {
      await seeText(page, 'Schreiben Teil 1 — Forumsbeitrag');
      await seeText(page, 'Denken Sie an eine Einleitung und einen Schluss.');
      await seeText(page, 'Empfohlene Zeit: ca. 50 Minuten · Ziel: mindestens 150 Wörter');
      await write(page, 1, T1);
      await seeText(page, `${T1.trim().split(/\s+/).length} / max. 500 Wörter`);
    });

    await step('umlaut buttons insert at the cursor', async () => {
    await tap(page, 'Insert ü');
    await tap(page, 'Insert ß');
    await tap(page, 'Insert Ä');
    await seeText(page, `${W1} / max. 500 Wörter`);
  });

  await step('pasting is blocked (paste event and a large insertion)', async () => {
      await page.evaluate(() => {
        const ta = document.querySelector('textarea');
        const dt = new DataTransfer(); dt.setData('text/plain', 'Kopierter Text aus dem Internet');
        ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await page.keyboard.insertText(' Das ist ein langer eingefügter Absatz aus einer anderen Quelle.');
      await page.waitForTimeout(500);
      await seeText(page, 'Pasting is not allowed in the exam.');
      const after = await page.evaluate(() => document.querySelector('textarea')?.value);
      assert.ok(after.endsWith('üßÄ') && !/Kopierter|eingefügter/.test(after), JSON.stringify(after.slice(-40)));
      await seeText(page, `${W1} / max. 500 Wörter`);
      const attrs = await page.evaluate(() => { const t = document.querySelector('textarea'); return [t.getAttribute('spellcheck'), t.getAttribute('autocorrect'), t.getAttribute('autocapitalize')]; });
      assert.deepEqual(attrs, ['false', 'off', 'off']);
      await shot(page, 's-01-teil1');
    });

    await step('draft saved within 10 s (the hand-in uses it if the browser is slow)', async () => {
      await page.waitForTimeout(11000);
      assert.ok(current().texts?.['1']?.startsWith('Ich finde privates Feuerwerk'), 'saved: ' + JSON.stringify(current().texts).slice(0, 80));
      await seeText(page, `${W1} / max. 500 Wörter`);
    });

    await step('Teil 2 (free switching, BEREITS ABGESCHLOSSEN on Teil 1): recipient, register hints; short text', async () => {
      await tap(page, 'FERTIG / NÄCHSTE AUFGABE');
      await seeText(page, 'An: Herr Brandt');
      await seeText(page, 'Vergessen Sie nicht Anrede und Gruß.');
      await write(page, 2, T2);
      await seeText(page, 'Achtung: Weniger als die Hälfte der Zielwortzahl');
      await shot(page, 's-02-teil2');
      await tap(page, `Teil 1, ${W1} Wörter`);
      await seeText(page, 'Schreiben Teil 1 — Forumsbeitrag');
      // As in the mobile app: on a Teil other than the one reached the button is closed.
      await btn(page, 'BEREITS ABGESCHLOSSEN').waitFor();
      await tap(page, `Teil 2, ${W2} Wörter`);
    });

    await step('hand-in under 50 %: warning "With this text length, Aufgabenerfüllung is scored 0 points."', async () => {
      await tap(page, 'MODUL BEENDEN / KEINE RÜCKKEHR');
      await seeText(page, 'With this text length, Aufgabenerfüllung is scored 0 points.');
      await seeText(page, `Teil 2: ${W2} of at least 50 words.`);
      await shot(page, 's-03-warning');
      await tap(page, 'Keep writing');
      assert.equal(submits.length, 0);
    });

    await step('hand in → "Ihre Leistung wird bewertet" → result with criteria and corrections', async () => {
      await tap(page, 'MODUL BEENDEN / KEINE RÜCKKEHR');
      await tap(page, 'Hand in anyway');
      await page.waitForURL(/\/schreiben\/result$/, { timeout: 15000 });
      await semantics(page);
      await seeText(page, 'Ihre Leistung wird bewertet');
      await shot(page, 's-04-pending');
      await seeText(page, 'Bewertung · Schreiben', 20000);
      // T1: B (3 angemessen + 1 teilweise = 7 → B; register B) 10.5, Koh B 10.5, WS C 8, Str B 12 = 41; T2 under 50 % → 0
      await page.getByRole('progressbar', { name: /^Schreiben 41 von 100, nicht bestanden/ }).first().waitFor();
      await seeText(page, 'Text under 50 % of the target length: this Teil was scored 0 points.');
      await seeText(page, 'Klarer Aufbau mit Einleitung und Schluss.');
      await seeText(page, 'Tips for improvement');
      assert.equal(used, 1);
      await shot(page, 's-05-result');
    });

    await step('hidden safety cap reached: the countdown says so (no number) and does not start', async () => {
      used = LIMIT;
      await startExam(page);
      await seeText(page, 'No more Schreiben evaluations are possible right now.');
      await page.waitForTimeout(6500);
      assert.equal(page.url(), BASE + '/app/exam/goethe/b2/1/schreiben/intro');
      assert.equal(current(), undefined);
      used = 1;
    });

    await step('time up: texts handed in automatically', async () => {
      nextStartedAt = new Date(Date.now() - 75 * 60_000 + 20_000).toISOString(); // 20 s left
      await startExam(page);
      await page.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben', { timeout: 15000 });
      await semantics(page);
      await write(page, 1, T1);
      await page.waitForURL(/\/schreiben\/result$/, { timeout: 40000 });
      assert.equal(submits.at(-1).texts['1'], T1);
    });

    await step('safety cap (B2 Teil 2: 350 words): typing stops there, red counter and warning', async () => {
      attempts = {}; used = 0;
      await startExam(page);
      await page.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben', { timeout: 15000 });
      await semantics(page);
      await tap(page, 'FERTIG / NÄCHSTE AUFGABE');
      await seeText(page, 'Ziel: ca. 100 Wörter');
      await write(page, 2, 'ab '.repeat(400));
      await seeText(page, '350 / max. 350 Wörter');
      await seeText(page, 'Das Wortlimit ist erreicht. Weiterer Text wird nicht übernommen.');
      await page.keyboard.type(' noch mehr', { delay: 0 });
      await page.waitForTimeout(11000);
      const saved = current().texts?.['2'] ?? '';
      assert.equal(saved.trim().split(/\s+/).length, 350, 'saved text stops at 350 words');
      await shot(page, 's-07-cap');
    });
  } finally {
    const phone = await newPage(browser, { ...devices['iPhone 13'] });
    await step('phone: mobile layout', async () => {
      await login(phone);
      attempts = {}; used = 0;
      await startExam(phone);
      await phone.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben', { timeout: 15000 });
      await semantics(phone);
      await write(phone, 1, 'Ich finde Feuerwerk schön. ');
      await shot(phone, 's-06-phone');
    });
    await browser.close();
    srv.kill();
  }
  results.push([pictureRequests.length ? 'FAIL' : 'PASS', `no picture requests (${pictureRequests.length})`]);
  for (const [s, n] of results) console.log(s, n);
  console.log(results.filter((r) => r[0] === 'PASS').length + '/' + results.length + ' passed');
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
})();
