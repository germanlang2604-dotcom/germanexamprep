// The mobile-style flow (home → format → level → exam list → countdown →
// Lesen → end of the free version → result) against a stubbed Supabase
// (REST, RPC, web-submit). As in the mobile app nothing is resumed: a
// reload or leaving ends the exam and deletes the unfinished attempt.
// Usage: node lesen.js <dist> <shots> <repo>
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const crypto = require('crypto');

const [DIST, SHOTS, REPO] = process.argv.slice(2);
const BASE = 'http://localhost:8080';
const content = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-lesen.content.json`, 'utf8'));
const solutions = JSON.parse(fs.readFileSync(`${REPO}/content-out/goethe-b2-exam1-lesen.solutions.json`, 'utf8'));
const MODULE_ID = '11111111-1111-4111-8111-111111111111';
const LOCKED_ID = '22222222-2222-4222-8222-222222222222';
const USER = { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'reader@example.com' };

let attempts = {};
let scoring;
// Test controls of the stub: answers web-submit scores instead of the sent
// ones (to test scoring without clicking 30 answers), and the start time of
// the next attempt (to test the time limit).
let forceAnswers = null;
let nextStartedAt = null;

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
  answers: a.answers, score: a.score ?? null, raw_score: a.raw_score ?? null, criteria: a.criteria ?? null, feedback: a.feedback ?? null });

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
  if (p === '/rest/v1/rpc/web_catalog') {
    const mine = Object.values(attempts).filter((a) => a.module_id === MODULE_ID).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const scored = mine.filter((a) => a.status === 'scored').sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
    return json(route, 200, [
      { provider: 'goethe', level: 'b2', exam_number: 1, module: 'lesen', is_free: true, locked: false, published: true,
        module_id: MODULE_ID, attempt_id: mine[0]?.id ?? null, attempt_status: mine[0]?.status ?? null,
        last_score: scored[0]?.score ?? null, last_scored_at: scored[0]?.submitted_at ?? null },
      { provider: 'goethe', level: 'b2', exam_number: 1, module: 'schreiben', is_free: false, locked: true, published: true,
        module_id: LOCKED_ID, attempt_id: null, attempt_status: null, last_score: null, last_scored_at: null },
      { provider: 'goethe', level: 'b2', exam_number: 2, module: 'lesen', is_free: false, locked: true, published: true,
        module_id: LOCKED_ID, attempt_id: null, attempt_status: null, last_score: null, last_scored_at: null },
    ]);
  }
  if (p === '/rest/v1/web_exam_modules') {
    const f = eqs(url);
    const rows = f.module === 'lesen' && f.exam_number === '1' ? [{ id: MODULE_ID, is_free: true, content }] : [];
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
      if (Object.values(attempts).some((a) => a.module_id === body.module_id && a.status === 'in_progress')) {
        return json(route, 409, { code: '23505', message: 'duplicate key value violates unique constraint' });
      }
      if (body.module_id !== MODULE_ID) return json(route, 403, { code: '42501', message: 'new row violates row-level security policy' });
      const a = { id: crypto.randomUUID(), user_id: USER.id, module_id: body.module_id, status: 'in_progress',
        started_at: nextStartedAt ?? new Date().toISOString(), answers: {} };
      nextStartedAt = null;
      attempts[a.id] = a;
      return json(route, 201, shape(req, [pub(a)]));
    }
    if (req.method() === 'PATCH') {
      const rows = Object.values(attempts).filter((a) => match(a) && a.status === 'in_progress');
      for (const a of rows) a.answers = body.answers;
      return json(route, 200, shape(req, rows.map(pub)));
    }
  }
  if (p === '/functions/v1/web-submit') {
    const a = attempts[body.attempt_id];
    if (!a) return json(route, 404, { error: 'attempt_not_found' });
    if (a.status !== 'in_progress') return json(route, 409, { error: 'already_submitted' });
    const overdue = scoring.isOverdue(a.started_at, 65);
    const given = forceAnswers ?? (overdue ? a.answers : body.answers);
    forceAnswers = null;
    const r = scoring.scoreLesen({ answers: given, solutions });
    Object.assign(a, { answers: r.answers, raw_score: r.raw, score: r.score, criteria: { ...r.criteria, overdue }, feedback: null,
      status: 'scored', submitted_at: new Date().toISOString() });
    return json(route, 200, { attempt: pub(a), overdue });
  }
  return json(route, 404, { message: 'stub: ' + req.method() + ' ' + p });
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
  await page.route('https://media.germanexamprep.org/**', (r) => r.fulfill({ status: 404, body: '' }));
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
async function seeText(page, text, timeout = 8000) { await page.getByText(text, { exact: false }).first().waitFor({ timeout }); }
async function shot(page, name, opts = {}) { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/${name}.png`, ...opts }); }
async function login(page) {
  await open(page, '/app/login/');
  await page.getByRole('textbox', { name: 'Email', exact: true }).click(); await page.keyboard.type(USER.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).click(); await page.keyboard.type('pw-12345678');
  await page.waitForTimeout(300);
  await btn(page, 'Log in').click();
  await page.waitForURL(BASE + '/app/');
  await semantics(page);
}
async function choose(page, box, key) {
  await page.getByRole('button', { name: box, exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: key, exact: true }).click();
  await page.waitForTimeout(300);
}
const inProgress = () => Object.values(attempts).find((a) => a.status === 'in_progress');

const inLesen = (page) => page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen', { timeout: 15000 });
async function next(page, times = 1) {
  for (let i = 0; i < times; i++) { await btn(page, 'FERTIG / NÄCHSTER TEIL').click(); await page.waitForTimeout(400); }
  await semantics(page);
}
// MODUL BEENDEN submits at once (no dialog, as in the mobile app).
async function finish(page) {
  await btn(page, 'MODUL BEENDEN / KEINE RÜCKKEHR').click();
}
// The exam list; the paywall sheet opens at once (as in the mobile app for
// users without access) and is closed.
async function toList(p) {
  await open(p, '/app/goethe/b2');
  await seeText(p, 'Unlock Premium Access');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  await semantics(p);
}
// Exam 1 from the list: always from Lesen.
async function startExam(p) {
  await toList(p);
  await btn(p, 'Exam 1: Access Granted').click();
  await p.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen/intro');
  await inLesen(p);
  await semantics(p);
}
// After Lesen (the stub has no Hören; Schreiben is locked): the end of the
// free version, then the result of this exam.
async function submitTo(p, score) {
  await seeText(p, 'You have reached the end of the free version.', 20000);
  await semantics(p);
  await btn(p, 'SHOW MY RESULT').click();
  await p.waitForURL(/\/app\/exam\/goethe\/b2\/1\/[a-z]+\/result$/, { timeout: 15000 });
  await semantics(p);
  await scoreCard(p, score).waitFor();
}
const nameOf = (l) => l.ariaSnapshot();
// A used option stays in the menu but cannot be chosen.
const isChoosable = (l) => l.evaluate((e) => e.hasAttribute('flt-tappable'));
const scoreCard = (page, score) => page.getByRole('progressbar', { name: new RegExp(`^Lesen ${score} von 100,`) }).first();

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

  await step('deep links to level and exam pages are served (200)', async () => {
    for (const p of ['/app/goethe/', '/app/telc/', '/app/goethe/b2/', '/app/telc/c1/', '/app/exam/goethe/b2/1/lesen/',
      '/app/exam/goethe/b2/1/lesen/intro/', '/app/exam/goethe/b2/5/sprechen/result/', '/app/pricing/']) {
      const r = await fetch(BASE + p); assert.equal(r.status, 200, p);
    }
  });

  await step('home: three formats; DTZ opens the store dialog', async () => {
    await login(page);
    await seeText(page, 'CHOOSE YOUR FORMAT');
    await shot(page, 'p3b-01-home');
    await btn(page, 'Exam Practice Compatible with DTZ standards ›').click();
    await seeText(page, 'DTZ is in our mobile app');
    await page.getByRole('link', { name: 'App Store' }).waitFor();
    await page.getByRole('link', { name: 'Google Play' }).waitFor();
    await btn(page, 'Close').click();
  });

  await step('Goethe levels: A1–B1 → store dialog, C1 → coming soon, B2 → exam list', async () => {
    await btn(page, 'Exam Practice Compatible with Goethe standards ›').click();
    await page.waitForURL(BASE + '/app/goethe');
    await semantics(page);
    await btn(page, 'C1 ADVANCED, coming soon').waitFor();
    await shot(page, 'p3b-02-goethe-levels');
    await btn(page, 'B1 INTERMEDIATE').click();
    await seeText(page, 'Goethe B1 is in our mobile app');
    await btn(page, 'Close').click();
    await page.waitForTimeout(300);
    await btn(page, 'C1 ADVANCED, coming soon').click();
    await page.waitForURL(BASE + '/app/goethe/c1');
    await semantics(page);
    await seeText(page, 'Coming Soon');
    await open(page, '/app/goethe');
    await btn(page, 'B2 UPPER INTERMEDIATE').click();
    await page.waitForURL(BASE + '/app/goethe/b2');
    await semantics(page);
  });

  await step('telc levels: B2 and C1 coming soon', async () => {
    await open(page, '/app/telc');
    await btn(page, 'B2 UPPER INTERMEDIATE, coming soon').waitFor();
    await btn(page, 'A2 ELEMENTARY').click();
    await seeText(page, 'telc A2 is in our mobile app');
    await btn(page, 'Close').click();
  });

  await step('exam list as in the mobile app: paywall at once; Exam 1 Access Granted, Exam 2 Premium Only, 3–5 Coming Soon', async () => {
    await open(page, '/app/goethe/b2');
    await seeText(page, 'Unlock Premium Access');
    await seeText(page, '$25');
    await seeText(page, '$40');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await semantics(page);
    await btn(page, 'Exam 1: Access Granted').waitFor();
    await seeText(page, 'Exam 3: Coming Soon');
    for (const t of ['Free Preview', 'In Progress']) assert.equal(await page.getByText(t).count(), 0, `no "${t}"`);
    await shot(page, 'p3b-03-list');
    await btn(page, 'Exam 2: Premium Only').click();
    await seeText(page, 'Unlock Premium Access');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  });

  await step('a module link without a started exam (bookmark) leads back to the exam list', async () => {
    await open(page, '/app/exam/goethe/b2/1/schreiben/intro');
    await page.waitForURL(BASE + '/app/goethe/b2');
  });

  await step('Exam 1 → countdown (Modul Lesen · 5 Teile · 65 Minuten) → Lesen Teil 1', async () => {
    await toList(page);
    await btn(page, 'Exam 1: Access Granted').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen/intro');
    await semantics(page);
    await seeText(page, 'Modul Lesen · 5 Teile · 65 Minuten');
    await shot(page, 'p3b-04-countdown');
    await inLesen(page);
    await semantics(page);
    await btn(page, 'Teil 1, 0 of 9 answered').waitFor();
    await page.getByText(/Restzeit 6\d:\d\d/).first().waitFor();
  });

  await step('Teil 1: answers, counter, autosave after ~1.5 s', async () => {
    await btn(page, 'Aufgabe 1: c').click();
    await btn(page, 'Aufgabe 2: a').click();
    await btn(page, 'Aufgabe 3: a').click();
    await btn(page, 'Teil 1, 3 of 9 answered').waitFor();
    await page.waitForTimeout(2500);
    assert.deepEqual(inProgress().answers, { 1: 'c', 2: 'a', 3: 'a' });
    await shot(page, 'p3b-05-teil1');
  });

  await step('Teil 2 (FERTIG / NÄCHSTER TEIL): a sentence can be used only once', async () => {
    await next(page);
    await btn(page, 'Teil 2, 0 of 6 answered').waitFor();
    await choose(page, 'Lücke 10: no answer', 'c');
    await btn(page, 'Lücke 10: c').waitFor();
    await btn(page, 'Lücke 11: no answer').click();
    await page.waitForTimeout(400);
    const used = page.getByRole('menuitem', { name: 'c, used in 10', exact: true });
    await used.waitFor();
    assert.equal(await isChoosable(used), false, 'used sentence cannot be chosen');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await choose(page, 'Lücke 11: no answer', 'a');
    await btn(page, 'Teil 2, 2 of 6 answered').waitFor();
    await shot(page, 'p3b-06-teil2');
  });

  await step('earlier Teil: answers can change, button reads BEREITS ABGESCHLOSSEN', async () => {
    await btn(page, 'Teil 1, 3 of 9 answered').click();
    await semantics(page);
    await btn(page, 'BEREITS ABGESCHLOSSEN').waitFor();
    await btn(page, 'Aufgabe 4: b').click();
    await seeText(page, 'Antwort gespeichert');
    await btn(page, 'Teil 1, 4 of 9 answered').waitFor();
    await btn(page, 'Teil 2, 2 of 6 answered').click();
    await semantics(page);
  });

  await step('Teil 3: one answer per question', async () => {
    await next(page);
    await btn(page, 'Aufgabe 16: a').click();
    await btn(page, 'Aufgabe 16: b').click();
    await btn(page, 'Teil 3, 1 of 6 answered').waitFor();
    await shot(page, 'p3b-07-teil3');
  });

  await step('Teil 4: an opinion only once', async () => {
    await next(page);
    await choose(page, 'Aufgabe 22: no answer', 'd');
    await btn(page, 'Aufgabe 23: no answer').click();
    await page.waitForTimeout(400);
    assert.equal(await isChoosable(page.getByRole('menuitem', { name: 'd, used in 22', exact: true })), false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await shot(page, 'p3b-08-teil4');
  });

  await step('Teil 5: headings once; last Teil shows MODUL BEENDEN', async () => {
    await next(page);
    await choose(page, '§ 28: no answer', 'c');
    await btn(page, '§ 29: no answer').click();
    await page.waitForTimeout(400);
    assert.equal(await isChoosable(page.getByRole('menuitem', { name: 'c, used in 28', exact: true })), false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await btn(page, 'MODUL BEENDEN / KEINE RÜCKKEHR').waitFor();
    await shot(page, 'p3b-09-teil5');
  });

  await step('reload: nothing is resumed (as in the mobile app): exam list, the unfinished attempt is deleted', async () => {
    await page.waitForTimeout(2200); // let autosave run
    assert.equal(Object.keys(inProgress().answers).length, 9);
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(BASE + '/app/goethe/b2', { timeout: 15000 });
    await page.waitForTimeout(500);
    assert.equal(inProgress(), undefined, 'unfinished attempt deleted');
    await startExam(page);
    await btn(page, 'Teil 1, 0 of 9 answered').waitFor();
  });

  await step('Textmarker: a selection becomes a highlight (kept per attempt)', async () => {
    await page.getByRole('switch', { name: 'Highlighter' }).click();
    await page.waitForTimeout(400);
    // Drag across the first line of the first forum post (left pane).
    await page.mouse.move(70, 431);
    await page.mouse.down();
    await page.mouse.move(700, 431, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    const marks = await page.evaluate((id) => localStorage.getItem('gep.marks.' + id), inProgress().id);
    assert.ok(marks && marks.includes('t1-a'), 'mark saved: ' + marks);
    await shot(page, 'p3b-10-textmarker', { clip: { x: 0, y: 0, width: 1440, height: 600 } });
  });

  await step('back button asks before leaving: "Ihre Antworten gehen verloren."', async () => {
    await btn(page, 'Back').click();
    await seeText(page, 'Prüfung verlassen?');
    await seeText(page, 'Ihre Antworten gehen verloren.');
    await btn(page, 'Abbrechen').click();
    await page.waitForTimeout(300);
  });

  await step('desktop: texts and tasks side by side, each scrolls on its own', async () => {
    const box = async (name) => (await btn(page, name).boundingBox());
    const task = await box('Aufgabe 1: a');
    assert.ok(task.x > 720, 'tasks on the right: x=' + task.x);
    await page.mouse.move(1000, 600);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(500);
    const after = await box('Aufgabe 1: a').catch(() => null);
    assert.ok(!after || after.y < task.y, 'task pane scrolled');
    await seeText(page, 'Lesen Teil 1'); // the text pane did not move
  });

  await step('MODUL BEENDEN submits at once; 30 correct → 100 (sehr gut); the free version ends; no solutions shown', async () => {
    forceAnswers = { ...solutions.answers }; // all correct, as if answered
    await next(page, 4);
    await finish(page);
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/schreiben/intro', { timeout: 15000 });
    await semantics(page);
    await seeText(page, 'You have reached the end of the free version.');
    await seeText(page, 'Unlock Premium Access');
    await shot(page, 'p3b-11-free-end');
    await submitTo(page, 100);
    await seeText(page, 'Prüfungsergebnis');
    assert.match(await nameOf(scoreCard(page, 100)), /sehr gut[\s\S]*Teil 2[\s\S]*6 \/ 6/);
    await seeText(page, 'This is a simulation');
    for (const t of ['Ihre Antwort', 'Richtig:', 'Lösungen', 'Belegen', 'RETAKE']) {
      assert.equal(await page.getByText(t, { exact: false }).count(), 0, `no "${t}" on the result`);
    }
    await shot(page, 'p3b-12-result-100');
  });

  await step('no history (as in the mobile app): BACK TO MAIN MENU; the list shows no score; a reload of the result leads home', async () => {
    await btn(page, 'BACK TO MAIN MENU').click();
    await page.waitForURL(BASE + '/app/');
    await toList(page);
    await btn(page, 'Exam 1: Access Granted').waitFor();
    assert.equal(await page.getByText(/Lesen 100/).count(), 0, 'no score on the card');
    await open(page, '/app/exam/goethe/b2/1/lesen/result');
    await page.waitForURL(BASE + '/app/', { timeout: 15000 });
  });

  async function runWith(answers, score) {
    await startExam(page);
    forceAnswers = answers;
    await next(page, 4);
    await finish(page);
    await submitTo(page, score);
  }

  await step('18 correct → 60 (bestanden, ausreichend)', async () => {
    const ids = Object.keys(solutions.answers);
    const a = Object.fromEntries(ids.map((id, i) => [id, i < 18 ? solutions.answers[id] : (solutions.answers[id] === 'a' ? 'b' : 'a')]));
    await runWith(a, 60);
    assert.match(await nameOf(scoreCard(page, 60)), /ausreichend/);
  });

  await step('nothing answered → 0 (nicht bestanden)', async () => {
    await runWith({}, 0);
    assert.match(await nameOf(scoreCard(page, 0)), /Lesen 0 von 100, nicht bestanden/);
    await shot(page, 'p3b-13-result-0');
  });

  await step('time runs out → submitted automatically', async () => {
    nextStartedAt = new Date(Date.now() - 65 * 60_000 + 8_000).toISOString(); // 8 s left
    forceAnswers = { 1: solutions.answers[1] };
    await startExam(page);
    await submitTo(page, 3);
  });

  await step('Verlassen: the exam is over, main menu, the unfinished attempt is deleted', async () => {
    await startExam(page);
    await btn(page, 'Aufgabe 1: c').click();
    await page.waitForTimeout(300);
    await btn(page, 'Back').click();
    await seeText(page, 'Ihre Antworten gehen verloren.');
    await btn(page, 'Verlassen').click();
    await page.waitForURL(BASE + '/app/', { timeout: 15000 });
    await page.waitForTimeout(800);
    assert.equal(inProgress(), undefined, 'unfinished attempt deleted');
  });

  const phone = await newPage(browser, { ...devices['iPhone 13'] });
  await step('phone: the mobile layout, one column; Lesen to result', async () => {
    await login(phone);
    await btn(phone, 'Exam Practice Compatible with Goethe standards ›').click();
    await phone.waitForURL(BASE + '/app/goethe');
    await semantics(phone);
    await btn(phone, 'B2 UPPER INTERMEDIATE').click();
    await phone.waitForURL(BASE + '/app/goethe/b2');
    await seeText(phone, 'Unlock Premium Access');
    await phone.keyboard.press('Escape');
    await phone.waitForTimeout(500);
    await semantics(phone);
    await btn(phone, 'Exam 1: Access Granted').click();
    await inLesen(phone);
    await semantics(phone);
    const head = await phone.getByText('Lesen Teil 1').first().boundingBox();
    const task = await btn(phone, 'Aufgabe 1: a').boundingBox().catch(() => null);
    assert.ok(!task || task.y > head.y, 'tasks below the texts');
    await btn(phone, 'Aufgabe 1: c').click();
    await next(phone, 4);
    await finish(phone);
    await submitTo(phone, 3);
    await shot(phone, 'p3b-15-phone-result');
  });

  await browser.close();
  srv.kill();
  results.push([pictureRequests.length ? 'FAIL' : 'PASS', `no picture requests (${pictureRequests.length})`]);
  for (const [s, n] of results) console.log(s, n);
  console.log(results.filter((r) => r[0] === 'PASS').length + '/' + results.length + ' passed');
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
})();
