// Live check of the mobile app's navigation on the web: a local build wired
// to the real Supabase project and the real recordings, a throw-away tester
// with a manual 'all' grant, Exam 1 at normal speed:
// - Hören: "FERTIG / NÄCHSTER TEIL" while Teil 1's recording plays → Teil 2
//   starts at once; the circles open Teil 1 ("BEREITS ABGESCHLOSSEN"), its
//   answers still change; quickly through Teil 3 and 4; MODUL BEENDEN;
// - Schreiben: "BEREITS ABGESCHLOSSEN" on Teil 1 after FERTIG;
// - Sprechen: "Teil 2 ›" while the Prüferin speaks, "Fertig ›" in Teil 2 →
//   hand-in and evaluation.
// Desktop and phone screenshots. Everything is removed at the end.
//   NODE_USE_ENV_PROXY=1 node nav.live.mjs <dist-live> <shots> <speech.wav>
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
const sql = async (query) => {
  for (let i = 0; ; i++) {
    const r = await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = null; }
    if (Array.isArray(j)) return j;
    if (i >= 5) throw new Error(j?.message ?? `HTTP ${r.status}`);
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
  }
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: auth })).json();
const service = keys.find((k) => k.name === 'service_role').api_key;
const pub = keys.find((k) => k.type === 'publishable' && k.name === 'webb').api_key;
const adm = (method, path, body) => fetch(API + path, { method, headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const results = [];
const step = async (name, fn) => { const t = Date.now(); try { await fn(); results.push(['PASS', `${name} (${Math.round((Date.now() - t) / 1000)} s)`]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };
const email = `web-live-${tag}-nav-ui@example.com`;
let userId;
const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`, '--autoplay-policy=no-user-gesture-required'] });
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
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  const sem = async () => { await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(500); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const tap = async (name) => { const b = btn(name).first(); await b.waitFor({ timeout: 20000 }); await b.click({ force: true }); await page.waitForTimeout(300); };
  const circle = async (teil) => { await page.getByRole('button', { name: new RegExp(`^Teil ${teil}, `) }).first().click({ force: true }); await sem(); };
  const see = (t, timeout = 20000) => page.getByText(t, { exact: false }).first().waitFor({ timeout });
  const shots = async (name) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/${name}-desktop.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/${name}-phone.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1000);
    await sem();
  };
  const attempt = async (module) => (await sql(`select a.id, a.status, a.answers, a.progress, a.score from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${userId}' and m.module = '${module}' order by a.started_at desc limit 1`))[0];

  await step('Hören: Teil 1 recording plays; FERTIG / NÄCHSTER TEIL while it plays → Teil 2 starts at once', async () => {
    await page.goto(EXAM + '/hoeren/intro');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(EXAM + '/hoeren', { timeout: 30000 });
    await sem();
    await see('Teil 1: Die Aufnahme läuft.', 60000);
    await page.waitForTimeout(6000); // a few seconds into the recording
    await tap('Aufgabe 1: richtig');
    await shots('01-hoeren-teil1-laeuft');
    const t0 = Date.now();
    await tap('FERTIG / NÄCHSTER TEIL');
    await see('Teil 2: Die Aufnahme läuft.', 60000);
    console.log(`Teil 2 playing ${((Date.now() - t0) / 1000).toFixed(1)} s after FERTIG`);
    await page.waitForTimeout(3000);
    await shots('02-hoeren-teil2-sofort');
    const a = await attempt('hoeren');
    assert.equal(a.progress.teil, 2);
  });

  await step('Hören: circle Teil 1 → BEREITS ABGESCHLOSSEN, its answer still changes; quickly Teil 3, 4; MODUL BEENDEN', async () => {
    await circle(1);
    await btn('BEREITS ABGESCHLOSSEN').waitFor({ timeout: 10000 });
    await tap('Aufgabe 1: falsch');
    await page.waitForTimeout(3000);
    await shots('03-hoeren-teil1-zurueck');
    assert.equal((await attempt('hoeren')).answers['1'], 'f');
    await circle(2);
    await tap('FERTIG / NÄCHSTER TEIL');
    await see('Teil 3: Die Aufnahme läuft.', 60000);
    await page.waitForTimeout(2000);
    await shots('04-hoeren-teil3');
    await tap('FERTIG / NÄCHSTER TEIL');
    await see('Teil 4: Die Aufnahme läuft.', 60000);
    await tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    await page.waitForURL(EXAM + '/schreiben/intro', { timeout: 60000 });
    assert.equal((await attempt('hoeren')).status, 'scored');
  });

  await step('Schreiben: FERTIG → Teil 2; circle Teil 1 → BEREITS ABGESCHLOSSEN', async () => {
    await page.waitForURL(EXAM + '/schreiben', { timeout: 30000 });
    await sem();
    await see('Schreiben Teil 1 — Forumsbeitrag');
    await tap('FERTIG / NÄCHSTE AUFGABE');
    await see('Schreiben Teil 2');
    await page.getByRole('button', { name: /^Teil 1, / }).first().click({ force: true });
    await sem();
    await btn('BEREITS ABGESCHLOSSEN').waitFor({ timeout: 10000 });
    await shots('05-schreiben-teil1-zurueck');
  });

  await step('Sprechen: "Teil 2 ›" while the Prüferin speaks; "Fertig ›" in Teil 2 → hand-in and evaluation', async () => {
    await page.goto(EXAM + '/sprechen/intro');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(EXAM + '/sprechen', { timeout: 30000 });
    await sem();
    await tap('DIESES THEMA WÄHLEN');
    await tap('BEREIT – PRÜFUNG BEGINNEN');
    await btn('Teil 2 ›').waitFor({ timeout: 30000 });
    await page.waitForTimeout(2500);
    await shots('06-sprechen-teil1');
    await tap('Teil 2 ›');
    await see('TEIL 2 · DISKUSSION', 30000);
    await btn('Fertig ›').waitFor({ timeout: 30000 });
    await page.waitForTimeout(2500);
    await shots('07-sprechen-teil2');
    await tap('Fertig ›');
    await page.waitForURL(/\/sprechen\/result/, { timeout: 60000 });
    const start = Date.now();
    let a;
    for (;;) {
      a = (await sql(`select a.status, a.criteria from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id where a.user_id = '${userId}' and m.module = 'sprechen' order by a.started_at desc limit 1`))[0];
      if (a.status === 'scored' || a.criteria?.evaluationError) break;
      if (Date.now() - start > 180000) throw new Error('not scored');
      await page.waitForTimeout(3000);
    }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria)?.slice(0, 200));
    await sem();
    await see('Bewertung · Sprechen', 30000);
    await page.screenshot({ path: `${SHOTS}/08-sprechen-ergebnis-desktop.png` });
  });
} finally {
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
