// Lesen flows against a stubbed Supabase (REST, RPC, web-submit).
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
  if (p === '/rest/v1/rpc/web_catalog') {
    const mine = Object.values(attempts).filter((a) => a.module_id === MODULE_ID).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const scored = mine.filter((a) => a.status === 'scored').sort((a, b) => (b.submitted_at || '').localeCompare(a.submitted_at || ''));
    return json(route, 200, [
      { provider: 'goethe', level: 'b2', exam_number: 1, module: 'lesen', is_free: true, locked: false, published: true,
        module_id: MODULE_ID, attempt_id: mine[0]?.id ?? null, attempt_status: mine[0]?.status ?? null,
        last_score: scored[0]?.score ?? null, last_scored_at: scored[0]?.submitted_at ?? null },
      { provider: 'goethe', level: 'b2', exam_number: 1, module: 'schreiben', is_free: false, locked: true, published: true,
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
        started_at: new Date().toISOString(), answers: {} };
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
    const r = scoring.scoreLesen({ answers: overdue ? a.answers : body.answers, solutions });
    Object.assign(a, { answers: r.answers, raw_score: r.raw, score: r.score, criteria: { ...r.criteria, overdue }, feedback: r.feedback,
      status: 'scored', submitted_at: new Date().toISOString() });
    return json(route, 200, { attempt: pub(a), overdue });
  }
  return json(route, 404, { message: 'stub: ' + req.method() + ' ' + p });
}

const fakeTurnstile = `window.turnstile = { render(el, o) { setTimeout(() => o.callback('tok'), 50); return 'w'; }, reset() {}, remove() {} };`;

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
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
  await btn(page, box, false).first().click();
  await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: key, exact: true }).click();
  await page.waitForTimeout(300);
}
const inProgress = () => Object.values(attempts).find((a) => a.status === 'in_progress');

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

  await step('deep links to exam pages are served (200)', async () => {
    for (const p of ['/app/exam/goethe/b2/1/lesen/', '/app/exam/goethe/b2/1/lesen/intro/', '/app/exam/goethe/b2/5/sprechen/result/', '/app/pricing/']) {
      const r = await fetch(BASE + p); assert.equal(r.status, 200, p);
    }
  });

  await step('panel: 5 exams × 4 modules, Lesen free/not started, Schreiben locked → pricing', async () => {
    await login(page);
    await seeText(page, 'Exam 5');
    await seeText(page, 'Free preview: Exam 1: Lesen');
    await btn(page, 'Exam 1 Lesen: Not started').waitFor();
    await shot(page, 'p3-01-panel');
    await btn(page, 'Exam 1 Schreiben: Locked').click();
    await page.waitForURL(BASE + '/app/pricing');
    await seeText(page, 'Subscriptions open soon');
  });

  await step('direct link to a locked module shows the lock', async () => {
    await open(page, '/app/exam/goethe/b2/1/schreiben/intro');
    await seeText(page, 'This module is locked');
  });

  await step('intro: 65 minutes, Teile with suggested times, Start', async () => {
    await open(page, '/app/exam/goethe/b2/1/lesen/intro');
    await seeText(page, '65 minutes · 30 questions · 5 Teile');
    await seeText(page, 'about 18 min');
    await seeText(page, 'It keeps running if you close the tab');
    await shot(page, 'p3-02-intro');
    await btn(page, 'Start').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    await semantics(page);
    await btn(page, 'Teil 1, 0 of 9 answered').waitFor();
  });

  await step('Teil 1: answers, counter, autosave after ~1.5 s', async () => {
    await btn(page, 'Aufgabe 1: c').click();
    await btn(page, 'Aufgabe 2: a').click();
    await btn(page, 'Aufgabe 3: a').click();
    await btn(page, 'Teil 1, 3 of 9 answered').waitFor();
    await page.waitForTimeout(2500);
    assert.deepEqual(inProgress().answers, { 1: 'c', 2: 'a', 3: 'a' });
    await shot(page, 'p3-03-teil1');
  });

  await step('Teil 2: gap picker; a sentence can be used only once', async () => {
    await btn(page, 'Teil 2, 0 of 6 answered').click();
    await semantics(page);
    await choose(page, 'Lücke 10: no answer', 'c');
    await btn(page, 'Lücke 10: c').waitFor();
    await btn(page, 'Lücke 11: no answer').click();
    await page.waitForTimeout(400);
    const used = page.getByRole('menuitem', { name: 'c, used in 10', exact: true });
    await used.waitFor();
    assert.equal(await used.isDisabled(), true, 'used sentence is disabled');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await choose(page, 'Lücke 11: no answer', 'a');
    await btn(page, 'Teil 2, 2 of 6 answered').waitFor();
    await shot(page, 'p3-04-teil2');
  });

  await step('Teil 3: one answer per question', async () => {
    await btn(page, 'Teil 3, 0 of 6 answered').click();
    await semantics(page);
    await btn(page, 'Aufgabe 16: a').click();
    await btn(page, 'Aufgabe 16: b').click();
    await btn(page, 'Teil 3, 1 of 6 answered').waitFor();
    await shot(page, 'p3-05-teil3');
  });

  await step('Teil 4: an opinion only once, one stays unused', async () => {
    await btn(page, 'Teil 4, 0 of 6 answered').click();
    await semantics(page);
    await choose(page, 'Aufgabe 22: no answer', 'd');
    await btn(page, 'Aufgabe 23: no answer').click();
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole('menuitem', { name: 'd, used in 22', exact: true }).isDisabled(), true);
    await page.keyboard.press('Escape');
    await shot(page, 'p3-06-teil4');
  });

  await step('Teil 5: headings once; contents list marks used ones', async () => {
    await btn(page, 'Teil 5, 0 of 3 answered').click();
    await semantics(page);
    await choose(page, '§ 28: no answer', 'c');
    await btn(page, '§ 29: no answer').click();
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole('menuitem', { name: 'c, used in 28', exact: true }).isDisabled(), true);
    await page.keyboard.press('Escape');
    await seeText(page, '→ § 28');
    await shot(page, 'p3-07-teil5');
  });

  await step('reload: answers and remaining time come back', async () => {
    await page.waitForTimeout(2200); // let autosave run
    const before = await page.evaluate(() => Date.now());
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await semantics(page);
    await btn(page, 'Teil 1, 3 of 9 answered').waitFor();
    await btn(page, 'Teil 2, 2 of 6 answered').waitFor();
    await btn(page, 'Teil 5, 1 of 3 answered').waitFor();
    const label = (await page.getByText(/Time left \d\d:\d\d/).first().textContent()).trim();
    const [mm, ss] = label.replace('Time left ', '').split(':').map(Number);
    assert.ok(mm * 60 + ss < 65 * 60 && mm * 60 + ss > 60 * 60, `timer continues, got ${label}`);
    assert.equal(Object.keys(inProgress().answers).length, 8);
    void before;
  });

  await step('highlighter: a selection becomes a highlight (kept per attempt)', async () => {
    await btn(page, 'Teil 1, 3 of 9 answered').click();
    await page.getByRole('switch', { name: 'Highlighter' }).click();
    await page.waitForTimeout(400);
    // Drag across the first line of the first forum post (left column).
    await page.mouse.move(52, 272);
    await page.mouse.down();
    await page.mouse.move(420, 272, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    const marks = await page.evaluate((id) => localStorage.getItem('gep.marks.' + id), inProgress().id);
    assert.ok(marks && marks.includes('t1-a'), 'mark saved: ' + marks);
    await shot(page, 'p3-08-highlight', { clip: { x: 0, y: 0, width: 1440, height: 600 } });
  });

  await step('submit dialog shows unanswered count; 30 correct → 100', async () => {
    inProgress().answers = { ...solutions.answers }; // all correct, as if answered
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await semantics(page);
    await btn(page, 'Teil 1, 9 of 9 answered').waitFor();
    await btn(page, 'Submit').click();
    await seeText(page, 'You answered 30 of 30 questions.');
    await shot(page, 'p3-09-submit-dialog');
    await page.getByRole('button', { name: 'Submit', exact: true }).last().click();
    await page.waitForURL(/\/app\/exam\/goethe\/b2\/1\/lesen\/result\?attempt=/);
    await semantics(page);
    await page.getByText('Score 100 of 100', { exact: true }).first().waitFor();
    await seeText(page, 'Bestanden');
    await seeText(page, 'sehr gut');
    await seeText(page, 'Teil 2: 6/6');
    await seeText(page, 'Dies ist eine Simulation');
    await shot(page, 'p3-10-result-100', { fullPage: false });
  });

  async function runWith(answers, expectScore, label) {
    await open(page, '/app/');
    await page.getByRole('button', { name: /Exam 1 Lesen: Done/ }).waitFor();
    await open(page, '/app/exam/goethe/b2/1/lesen/intro');
    await btn(page, 'Start').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    inProgress().answers = answers;
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await semantics(page);
    await btn(page, 'Submit').click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Submit', exact: true }).last().click();
    await page.waitForURL(/result\?attempt=/);
    await semantics(page);
    await page.getByText(`Score ${expectScore} of 100`, { exact: true }).first().waitFor();
    void label;
  }

  await step('18 correct → 60 (Bestanden, ausreichend)', async () => {
    const ids = Object.keys(solutions.answers);
    const a = Object.fromEntries(ids.map((id, i) => [id, i < 18 ? solutions.answers[id] : (solutions.answers[id] === 'a' ? 'b' : 'a')]));
    await runWith(a, 60);
    await seeText(page, 'ausreichend');
    await seeText(page, 'Bestanden');
  });

  await step('nothing answered → 0 (Nicht bestanden); dialog counts 30 open', async () => {
    await open(page, '/app/exam/goethe/b2/1/lesen/intro');
    await btn(page, 'Start').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    await semantics(page);
    await btn(page, 'Submit').click();
    await seeText(page, '30 questions have no answer.');
    await page.getByRole('button', { name: 'Submit', exact: true }).last().click();
    await page.waitForURL(/result\?attempt=/);
    await semantics(page);
    await page.getByText('Score 0 of 100', { exact: true }).first().waitFor();
    await seeText(page, 'Nicht bestanden');
    await shot(page, 'p3-11-result-0');
  });

  await step('result: evidence marked in the text', async () => {
    await page.getByText('Show the text with the evidence marked').first().click();
    await page.waitForTimeout(800);
    await shot(page, 'p3-12-evidence', { fullPage: false });
  });

  await step('time runs out → submitted automatically', async () => {
    await open(page, '/app/exam/goethe/b2/1/lesen/intro');
    await btn(page, 'Start').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    const a = inProgress();
    a.started_at = new Date(Date.now() - 65 * 60_000 + 6_000).toISOString(); // 6 s left
    a.answers = { 1: solutions.answers[1] };
    await page.reload();
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await semantics(page);
    await page.waitForURL(/result\?attempt=/, { timeout: 20000 });
    await semantics(page);
    await page.getByText('Score 3 of 100', { exact: true }).first().waitFor();
  });

  await step('panel shows Done with the last score', async () => {
    await open(page, '/app/');
    await page.getByRole('button', { name: /Exam 1 Lesen: Done · 3\/100/ }).waitFor();
  });

  const phone = await newPage(browser, { ...devices['iPhone 13'] });
  await step('narrow screen: one column', async () => {
    await login(phone);
    await open(phone, '/app/exam/goethe/b2/1/lesen/intro');
    await btn(phone, 'Start').click();
    await phone.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    await semantics(phone);
    await btn(phone, 'Teil 1, 0 of 9 answered').waitFor();
    await shot(phone, 'p3-13-phone');
  });

  await browser.close();
  srv.kill();
  for (const [s, n] of results) console.log(s, n);
  console.log(results.filter((r) => r[0] === 'PASS').length + '/' + results.length + ' passed');
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
})();
