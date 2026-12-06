// Live UI test of Sprechen: a local build wired to the real Supabase project,
// a throw-away tester with a manual 'all' grant (like the owner), Chromium's
// fake microphone playing a German WAV (voiced by TTS) for every turn, the
// real web-partner / web-transcribe / web-tts / web-submit / web-evaluate.
// Everything is removed at the end.
//   NODE_USE_ENV_PROXY=1 node sprechen.live.mjs <dist-live> <shots> <speech.wav>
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
const tag = Math.random().toString(36).slice(2, 8);
const sql = async (query) => {
  const j = await (await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })).json();
  if (!Array.isArray(j)) throw new Error(j.message); return j;
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: auth })).json();
const service = keys.find((k) => k.name === 'service_role').api_key;
const pub = keys.find((k) => k.type === 'publishable' && k.name === 'webb').api_key;
const adm = (method, path, body) => fetch(API + path, { method, headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const results = [];
const step = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };
const email = `web-live-${tag}-sprechen-ui@example.com`;
let userId;
const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`] });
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
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  const sem = async () => { await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(500); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const see = (t, timeout = 20000) => page.getByText(t, { exact: false }).first().waitFor({ timeout });
  const turns = async () => (await sql(`select transcript from public.web_attempts where user_id = '${userId}' and status = 'in_progress'`))[0]?.transcript?.turns ?? {};
  /** Waits for the user's turn, speaks [sec] seconds (the fake microphone plays the WAV), stops. */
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
      await page.waitForTimeout(1000);
    }
  }

  await step('live: preparation → Bereit (one speaking session)', async () => {
    await page.goto(BASE + '/app/exam/goethe/b2/1/sprechen/intro');
    await page.waitForSelector('flutter-view', { state: 'attached' });
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/sprechen', { timeout: 30000 });
    await sem();
    await see('MIKROFONTEST');
    await btn('DIESES THEMA WÄHLEN').first().click({ force: true });
    await btn('BEREIT – PRÜFUNG BEGINNEN').click({ force: true });
    const start = Date.now();
    while (!(await sql(`select speaking_sessions from public.web_usage where user_id = '${userId}'`))[0]?.speaking_sessions) {
      if (Date.now() - start > 20000) throw new Error('no session'); await page.waitForTimeout(500);
    }
  });
  await step('live: intro and Vortrag recorded in the browser, transcribed by gpt-transcribe', async () => {
    await speak(8);
    await speak(70, { confirm: true });
    const t = await turns();
    assert.ok(t.t1_vortrag.words > 100, `Vortrag ${t.t1_vortrag.words} words`);
    console.log('Vortrag transcript:', t.t1_vortrag.text.slice(0, 160), `… (${t.t1_vortrag.sec} s, pauses ${t.t1_vortrag.pauses})`);
  });
  await step('live: partner and Prüferin questions, partner presentation, question to the partner', async () => {
    await speak(10); // answer to the partner
    await speak(10); // answer to the Prüferin
    await speak(12); // feedback and question (after the ~2 min presentation)
    const t = await turns();
    console.log('partner question:', t.t1_p_frage.text, '| Prüferin:', t.t1_pr_frage.text);
  });
  await step('live: Teil 2 discussion and summary', async () => {
    for (let i = 0; i < 7; i++) {
      await speak(8);
      if ((await turns()).t2_schluss_a) break;
    }
    const t = await turns();
    assert.ok(t.t2_schluss_a, 'summary recorded');
    await page.screenshot({ path: `${SHOTS}/live-sprechen-teil2.png` });
  });
  await step('live: hand-in → evaluated with audio Aussprache → result page', async () => {
    await page.waitForURL(/\/sprechen\/result/, { timeout: 120000 });
    const start = Date.now();
    let a;
    for (;;) {
      [a] = await sql(`select status, score, criteria from public.web_attempts where user_id = '${userId}' order by started_at desc limit 1`);
      if (a.status === 'scored' || a.criteria?.evaluationError) break;
      if (Date.now() - start > 180000) throw new Error('not scored');
      await page.waitForTimeout(3000);
    }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria));
    await sem();
    await see('Bewertung · Sprechen', 30000);
    await page.screenshot({ path: `${SHOTS}/live-sprechen-result.png` });
    console.log(`score ${a.score} (${a.criteria.predicate}); Aussprache ${a.criteria.aussprache.letter} (${a.criteria.aussprache.source}); usage ${JSON.stringify(a.criteria.usage)}`);
  });
} finally {
  console.log(`duration ${Math.round((Date.now() - t0) / 1000)} s`);
  if (userId) {
    await sql(`delete from public.web_attempts where user_id = '${userId}'; delete from public.web_usage where user_id = '${userId}';
      delete from public.web_manual_grants where user_id = '${userId}'; delete from public.web_testers where email = '${email}'`);
    await adm('DELETE', `/auth/v1/admin/users/${userId}`);
  }
  await browser.close();
  srv.kill();
}
for (const [s, n] of results) console.log(s, n);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
