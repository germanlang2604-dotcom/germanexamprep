// Live UI test: local build wired to the real Supabase project, a throw-away
// tester whose session is put into localStorage (no Turnstile in headless),
// the real Exam 1 Lesen and web-submit. Everything is removed at the end.
//   NODE_USE_ENV_PROXY=1 node live-ui.mjs <dist-live> <shots>
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import assert from 'node:assert/strict';

const [DIST, SHOTS] = process.argv.slice(2);
const REF = 'gudvvmtvguukmyodagnq';
const API = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const auth = { Authorization: 'Bearer injected-by-proxy' };
const BASE = 'http://localhost:8080';
const tag = Math.random().toString(36).slice(2, 8);

const sql = async (query) => {
  const j = await (await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, read_only: false }) })).json();
  if (!Array.isArray(j)) throw new Error(j.message); return j;
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: auth })).json();
const service = keys.find((k) => k.name === 'service_role').api_key;
const pub = keys.find((k) => k.type === 'publishable' && k.name === 'webb').api_key;
const adm = (method, path, body) => fetch(API + path, { method, headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const results = [];
const step = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };

const email = `web-live-${tag}-ui@example.com`;
let userId;
const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  const u = await adm('POST', '/auth/v1/admin/users', { email, password: `pw-${tag}-x1234567`, email_confirm: true });
  userId = u.json.id;
  await sql(`insert into public.web_testers (email, note) values ('${email}', 'live ui ${tag}')`);
  const link = await adm('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email });
  const s = await fetch(`${API}/auth/v1/verify`, { method: 'POST', headers: { apikey: pub, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token }) }).then((r) => r.json());
  assert.ok(s.access_token, 'session');

  await new Promise((r) => setTimeout(r, 800));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [`sb-${REF}-auth-token`, JSON.stringify(s)]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  const sem = async () => { await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(500); };
  const open = async (p) => { await page.goto(BASE + p); await page.waitForSelector('flutter-view', { state: 'attached' }); await sem(); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const see = (t) => page.getByText(t, { exact: false }).first().waitFor({ timeout: 15000 });

  await step('live panel: Exam 1 Lesen free, not started; others coming soon', async () => {
    await open('/app/');
    await btn('Exam 1 Lesen: Not started').waitFor({ timeout: 20000 });
    await btn('Exam 2 Lesen: Coming soon').waitFor().catch(async () => { await page.getByText('Exam 2 Lesen: Coming soon').first().waitFor(); });
    await page.screenshot({ path: `${SHOTS}/live-01-panel.png` });
  });

  await step('live: intro → start → answers saved on the server', async () => {
    await btn('Exam 1 Lesen: Not started').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen/intro');
    await sem();
    await btn('Start').click();
    await page.waitForURL(BASE + '/app/exam/goethe/b2/1/lesen');
    await sem();
    await btn('Aufgabe 1: c').click();
    await btn('Aufgabe 2: a').click();
    await page.waitForTimeout(3000);
    const [row] = await sql(`select answers, status from public.web_attempts where user_id = '${userId}'`);
    assert.deepEqual(row.answers, { 1: 'c', 2: 'a' }); assert.equal(row.status, 'in_progress');
  });

  await step('live: reload keeps answers and the server-based timer', async () => {
    await page.reload(); await page.waitForSelector('flutter-view', { state: 'attached' }); await sem();
    await btn('Teil 1, 2 of 9 answered').waitFor({ timeout: 20000 });
    const t = (await page.getByText(/Time left \d\d:\d\d/).first().textContent()).trim();
    const [m] = t.replace('Time left ', '').split(':').map(Number);
    assert.ok(m >= 63 && m <= 64, t);
  });

  await step('live: Teil 2 gap and submit → result from web-submit', async () => {
    await btn('Teil 2, 0 of 6 answered').click(); await sem();
    await btn('Lücke 10: no answer').click(); await page.waitForTimeout(400);
    await page.getByRole('menuitem', { name: 'c', exact: true }).click(); await page.waitForTimeout(400);
    await btn('Submit').click();
    await see('You answered 3 of 30 questions.');
    await page.getByRole('button', { name: 'Submit', exact: true }).last().click();
    await page.waitForURL(/result\?attempt=/, { timeout: 30000 }); await sem();
    await page.getByText('Score 10 of 100', { exact: true }).first().waitFor({ timeout: 20000 });
    await see('Nicht bestanden');
    await see('Teil 1: 2/9');
    await page.screenshot({ path: `${SHOTS}/live-02-result.png` });
  });

  await step('live: panel shows Done with the score', async () => {
    await open('/app/');
    await btn('Exam 1 Lesen: Done · 10/100').waitFor({ timeout: 20000 });
  });
} finally {
  await browser.close();
  srv.kill();
  if (userId) await adm('DELETE', `/auth/v1/admin/users/${userId}`);
  await sql(`delete from public.web_testers where note = 'live ui ${tag}'`);
  const [left] = await sql(`select (select count(*) from auth.users where email like 'web-live-${tag}-%') users,
    (select count(*) from public.web_testers where note like 'live ui ${tag}') testers,
    (select count(*) from public.web_attempts where user_id = '${userId}') attempts`);
  results.push([Object.values(left).every((n) => Number(n) === 0) ? 'PASS' : 'FAIL', `cleanup ${JSON.stringify(left)}`]);
  for (const [r, n] of results) console.log(r, n);
  console.log(`live UI: ${results.filter((r) => r[0] === 'PASS').length}/${results.length} passed`);
}
