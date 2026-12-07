// Live UI test of a whole exam: a local build wired to the real Supabase
// project, a throw-away tester with a manual 'all' grant, Exam 1 from the
// first Lesen task to the Sprechen result: Lesen → Hören (the real recordings
// from R2, played at 16× so the run stays short) → Schreiben (real
// evaluation) → Sprechen (Chromium's fake microphone, real partner and
// evaluation). Desktop and phone screenshots of every screen that used to have
// a picture; the test fails on any picture request to the media host.
// Everything is removed at the end.
//   NODE_USE_ENV_PROXY=1 node exam.live.mjs <dist-live> <shots> <speech.wav>
import { createRequire } from 'module';
import { spawn } from 'child_process';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const [DIST, SHOTS, WAV] = process.argv.slice(2);
const REF = 'gudvvmtvguukmyodagnq';
const API = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const auth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const BASE = 'http://localhost:8080';
const EXAM = BASE + '/app/exam/goethe/b2/1';
const tag = Math.random().toString(36).slice(2, 8);
// The Management API sometimes answers with an HTML error page (rate limit):
// retry a few times before giving up.
const sql = async (query) => {
  for (let i = 0; ; i++) {
    const r = await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = null; }
    if (Array.isArray(j)) return j;
    if (i >= 5) throw new Error(j?.message ?? `HTTP ${r.status}: ${text.slice(0, 80)}`);
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
  }
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: auth })).json();
const service = keys.find((k) => k.name === 'service_role').api_key;
const pub = keys.find((k) => k.type === 'publishable' && k.name === 'webb').api_key;
const adm = (method, path, body) => fetch(API + path, { method, headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

// Made-up answers in plain German (not exam content).
const T1 = 'Zu diesem Thema habe ich eine klare Meinung. Einerseits verstehe ich die Menschen, die eine alte Tradition behalten möchten, '
  + 'weil sie Freude bringt und Familien und Freunde zusammenführt. Andererseits sehe ich auch die Nachteile: Es entstehen Kosten, '
  + 'viel Müll und Lärm, und nicht alle Nachbarn sind damit einverstanden. In meiner Stadt hat man deshalb einen Kompromiss gefunden, '
  + 'der gut funktioniert. Meiner Meinung nach sollte man die Regeln gemeinsam festlegen und alle Bewohner fragen. '
  + 'Wichtig ist auch, dass die Stadt genug Informationen gibt. Zum Schluss möchte ich sagen, dass Rücksicht für mich das Wichtigste ist. ';
const T2 = 'Sehr geehrte Damen und Herren, vielen Dank für Ihre Nachricht. Leider kann ich an dem vorgeschlagenen Termin nicht kommen, '
  + 'weil ich an diesem Tag arbeiten muss. Wäre es möglich, das Treffen auf die nächste Woche zu verschieben? '
  + 'Ich hätte am Dienstag oder Mittwoch ab 17 Uhr Zeit. Außerdem habe ich noch eine Frage zu den Unterlagen. '
  + 'Bitte geben Sie mir kurz Bescheid. Mit freundlichen Grüßen ';

const results = [];
const step = async (name, fn) => { const t = Date.now(); try { await fn(); results.push(['PASS', `${name} (${Math.round((Date.now() - t) / 1000)} s)`]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };
const email = `web-live-${tag}-exam-ui@example.com`;
const pictureRequests = [];
let userId;
const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`, '--autoplay-policy=no-user-gesture-required'] });
const t0 = Date.now();
try {
  const u = await adm('POST', '/auth/v1/admin/users', { email, password: `pw-${tag}-x1234567`, email_confirm: true });
  userId = u.json.id;
  await sql(`insert into public.web_testers (email, note) values ('${email}', 'live ui ${tag}');
             insert into public.web_manual_grants (email, user_id, product, note) values ('${email}', '${userId}', 'all', 'live ui ${tag}')`);
  const link = await adm('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email });
  const s = await fetch(`${API}/auth/v1/verify`, { method: 'POST', headers: { apikey: pub, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token }) }).then((r) => r.json());
  assert.ok(s.access_token, 'session');
  await new Promise((r) => setTimeout(r, 800));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ['microphone'] });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [`sb-${REF}-auth-token`, JSON.stringify(s)]);
  // Recordings at 16× speed: every Teil still plays to its end.
  await ctx.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { try { this.defaultPlaybackRate = 16; this.playbackRate = 16; } catch (_) {} return play.call(this); };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('request', (r) => { if (r.url().startsWith('https://media.germanexamprep.org/') && /\.(jpe?g|png|webp)(\?|$)/i.test(r.url())) pictureRequests.push(r.url()); });
  const sem = async () => { await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(500); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const tap = async (name) => { const b = btn(name).first(); await b.waitFor({ timeout: 20000 }); await b.click({ force: true }); await page.waitForTimeout(300); };
  const see = (t, timeout = 20000) => page.getByText(t, { exact: false }).first().waitFor({ timeout });
  /** Desktop (1440×900) and phone (390×844) screenshot of the current screen. */
  const shots = async (name) => {
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/${name}-desktop.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/${name}-phone.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1200);
    await sem();
  };
  const noPictureWidgets = async () => {
    const n = await page.evaluate(() => document.querySelectorAll('img[src*="media.germanexamprep.org"], flt-platform-view img').length);
    assert.equal(n, 0, 'picture elements on the page');
  };
  const attempt = async (module) => (await sql(`select a.status, a.score, a.criteria, a.progress from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${userId}' and m.module = '${module}' order by a.started_at desc limit 1`))[0];
  const turns = async () => (await sql(`select a.transcript from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${userId}' and m.module = 'sprechen' and a.status = 'in_progress'`))[0]?.transcript?.turns ?? {};
  async function speak(sec, { confirm = false } = {}) {
    const mic = btn('Sprechen');
    const start = Date.now();
    while (!(await mic.count() && await mic.first().isEnabled().catch(() => false))) {
      if (Date.now() - start > 180000) throw new Error('no turn');
      await page.waitForTimeout(300);
    }
    const before = Object.keys(await turns()).length;
    await mic.first().click({ force: true });
    await page.waitForTimeout(sec * 1000);
    await btn('Stopp').click({ force: true }).catch(() => {});
    if (confirm) await btn('Fertig').click({ force: true });
    const s2 = Date.now();
    while (Object.keys(await turns()).length <= before) {
      if (Date.now() - s2 > 60000) throw new Error('turn not stored');
      await page.waitForTimeout(2500);
    }
  }

  // ---------- Lesen ----------
  await step('Lesen Teil 1–3 without pictures (desktop + phone), Teil 4–5, hand-in → Hören', async () => {
    await page.goto(EXAM + '/lesen/intro');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(EXAM + '/lesen', { timeout: 30000 });
    await sem();
    await see('Lesen Teil 1');
    await tap('Aufgabe 1: a');
    await noPictureWidgets();
    await shots('01-lesen-teil1');
    await tap('FERTIG / NÄCHSTER TEIL'); await sem();
    await see('Lesen Teil 2');
    await shots('02-lesen-teil2');
    await tap('FERTIG / NÄCHSTER TEIL'); await sem();
    await see('Lesen Teil 3');
    await shots('03-lesen-teil3');
    for (const t of [4, 5]) { await tap('FERTIG / NÄCHSTER TEIL'); await sem(); await see(`Lesen Teil ${t}`); }
    await tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    await page.waitForURL(EXAM + '/hoeren/intro', { timeout: 30000 });
    assert.equal((await attempt('lesen')).status, 'scored');
  });

  // ---------- Hören ----------
  await step('Hören: real recordings play Teil 1→4 by themselves; Teil 3 speakers without pictures; check time; → Schreiben', async () => {
    await page.waitForURL(EXAM + '/hoeren', { timeout: 30000 });
    await sem();
    await page.getByText(/^Teil 1 · \d:\d\d$/).first().waitFor({ timeout: 60000 });
    await tap('Aufgabe 1: richtig');
    await page.getByText(/^Teil 2 · \d:\d\d$/).first().waitFor({ timeout: 180000 });
    await page.getByText(/^Teil 3 · \d:\d\d$/).first().waitFor({ timeout: 240000 });
    await sem();
    await noPictureWidgets();
    await shots('04-hoeren-teil3');
    await page.getByText(/^Teil 4 · \d:\d\d$/).first().waitFor({ timeout: 180000 });
    await page.getByText(/^Kontrollzeit: [01]:\d\d$/).first().waitFor({ timeout: 240000 });
    await page.waitForURL(EXAM + '/schreiben/intro', { timeout: 120000 });
    const a = await attempt('hoeren');
    assert.equal(a.status, 'scored');
  });

  // ---------- Schreiben ----------
  await step('Schreiben: Teil 1 without picture (desktop + phone), Teil 2, hand-in → real evaluation', async () => {
    await page.waitForURL(EXAM + '/schreiben', { timeout: 30000 });
    await sem();
    await see('Schreiben Teil 1 — Forumsbeitrag');
    await page.getByRole('textbox', { name: 'Text Teil 1' }).click({ force: true });
    await page.keyboard.type(T1, { delay: 0 });
    await noPictureWidgets();
    await shots('05-schreiben-teil1');
    await tap('FERTIG / NÄCHSTE AUFGABE');
    await page.getByRole('textbox', { name: 'Text Teil 2' }).click({ force: true });
    await page.keyboard.type(T2, { delay: 0 });
    await page.waitForTimeout(500);
    await tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    if (await btn('Trotzdem abgeben').count()) await tap('Trotzdem abgeben');
    if (await btn('Abgeben').count()) await tap('Abgeben');
    await page.waitForURL(/\/schreiben\/result\?attempt=/, { timeout: 30000 });
    await sem();
    await see('Bewertung · Schreiben', 120000);
    await page.screenshot({ path: `${SHOTS}/06-schreiben-result-desktop.png` });
    const a = await attempt('schreiben');
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria)?.slice(0, 200));
    console.log(`Schreiben score ${a.score}`);
  });

  // ---------- Sprechen ----------
  await step('Sprechen: preparation with the Teil 2 card without pictures (desktop + phone) → Bereit', async () => {
    await page.goto(EXAM + '/sprechen/intro');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(EXAM + '/sprechen', { timeout: 30000 });
    await sem();
    await see('MIKROFONTEST');
    await see('TEIL 2 · DISKUSSION');
    await noPictureWidgets();
    await shots('07-sprechen-vorbereitung');
    await tap('DIESES THEMA WÄHLEN');
    await tap('BEREIT – PRÜFUNG BEGINNEN');
  });
  await step('Sprechen Teil 1: intro, Vortrag, questions, partner presentation', async () => {
    await speak(8);
    await speak(70, { confirm: true });
    await speak(10);
    await speak(10);
    await speak(12);
  });
  await step('Sprechen Teil 2: discussion (screen without pictures) and summary', async () => {
    let shot = false;
    for (let i = 0; i < 7; i++) {
      await speak(8);
      if (!shot) { await noPictureWidgets(); await shots('08-sprechen-teil2'); shot = true; }
      if ((await turns()).t2_schluss_a) break;
    }
    assert.ok((await turns()).t2_schluss_a, 'summary recorded');
  });
  await step('Sprechen hand-in → evaluated → result page', async () => {
    await page.waitForURL(/\/sprechen\/result/, { timeout: 120000 });
    const start = Date.now();
    let a;
    for (;;) {
      a = await attempt('sprechen');
      if (a.status === 'scored' || a.criteria?.evaluationError) break;
      if (Date.now() - start > 180000) throw new Error('not scored');
      await page.waitForTimeout(3000);
    }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria)?.slice(0, 200));
    await sem();
    await see('Bewertung · Sprechen', 30000);
    await page.screenshot({ path: `${SHOTS}/09-sprechen-result-desktop.png` });
    console.log(`Sprechen score ${a.score}`);
  });
  await step('exam overview lists all four results', async () => {
    await page.goto(BASE + '/app/goethe/b2');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await sem();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}/10-uebersicht-desktop.png` });
    const rows = await sql(`select m.module, a.status from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id where a.user_id = '${userId}'`);
    assert.deepEqual([...new Set(rows.filter((r) => r.status === 'scored').map((r) => r.module))].sort(), ['hoeren', 'lesen', 'schreiben', 'sprechen']);
  });
  results.push([pictureRequests.length ? 'FAIL' : 'PASS', `no picture requests to the media host (${pictureRequests.length})`]);
} finally {
  console.log(`duration ${Math.round((Date.now() - t0) / 1000)} s`);
  if (userId) {
    await sql(`delete from public.web_attempts where user_id = '${userId}'; delete from public.web_usage where user_id = '${userId}';
      delete from public.web_manual_grants where user_id = '${userId}'; delete from public.web_testers where email = '${email}'`);
    await adm('DELETE', `/auth/v1/admin/users/${userId}`);
    const [left] = await sql(`select (select count(*) from auth.users where id = '${userId}') users,
      (select count(*) from public.web_attempts where user_id = '${userId}') attempts,
      (select count(*) from public.web_usage where user_id = '${userId}') usage,
      (select count(*) from public.web_manual_grants where user_id = '${userId}') grants,
      (select count(*) from public.web_testers where email = '${email}') testers`);
    results.push([Object.values(left).every((n) => Number(n) === 0) ? 'PASS' : 'FAIL', `cleanup ${JSON.stringify(left)}`]);
  }
  await browser.close();
  srv.kill();
}
for (const [s, n] of results) console.log(s, n);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
