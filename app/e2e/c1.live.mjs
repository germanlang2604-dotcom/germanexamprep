// Live UI test of Goethe C1: a local build wired to the real Supabase
// project and two throw-away testers, removed at the end.
// - free tester: C1 on the level page, the C1 list (Exam 1 open, 2–5
//   Premium Only), Exam 1 Lesen (gap options, no example boxes, "0" in
//   Teil 4) → Hören (the four recordings, played at 16× to their ends;
//   Teil 1 as horen_teil1.m4a?v=2, Abschnitte in Teil 3) → Schreiben (C1 topic, real
//   evaluation) → end of the free version before Sprechen → result.
// - tester with an 'all' grant: Exam 1 Sprechen C1 (topic texts, Teil 2
//   newspaper text, agreement; Chromium's fake microphone, real partner and
//   evaluation); Lesen Teil 1 of Exams 2–5 opens.
// The recordings are served from a local folder (<media>/exam1/horen_teilN.m4a)
// so the test does not depend on the upload to the media host.
//   NODE_USE_ENV_PROXY=1 node c1.live.mjs <dist> <shots> <media> <speech.wav>
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const [DIST, SHOTS, MEDIA, WAV] = process.argv.slice(2);
const REF = 'gudvvmtvguukmyodagnq';
const API = `https://${REF}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${REF}`;
const auth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const BASE = 'http://localhost:8080';
const APP = BASE + '/app';
const EXAM = APP + '/exam/goethe/c1/1';
const tag = Math.random().toString(36).slice(2, 8);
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

// Made-up texts in plain German (not exam content), long enough for C1.
const T1 = Array.from({ length: 3 }, () => 'Viele Menschen entscheiden sich heute bewusst für einen Neuanfang in einem anderen Land, '
  + 'weil sie dort bessere berufliche Chancen sehen oder einfach neugierig auf eine andere Kultur sind. '
  + 'Vor dem Umzug stellt man sich das Leben oft leichter vor, als es im Alltag tatsächlich ist: Die Sprache, die Bürokratie '
  + 'und ein neuer Freundeskreis kosten Zeit und Kraft. Meiner Meinung nach darf man seine Familie durchaus zurücklassen, '
  + 'solange man den Kontakt pflegt und für sie erreichbar bleibt. Deshalb rate ich allen, sich gründlich vorzubereiten. ').join('');
const T2 = 'Sehr geehrter Herr Dahl, leider kann ich den neuen Termin nicht wahrnehmen, weil ich zu dieser Zeit bereits ein Praktikum '
  + 'in einer anderen Stadt begonnen habe. Die Prüfung ist für mich in diesem Semester sehr wichtig, da ich sonst mein Studium '
  + 'nicht rechtzeitig abschließen kann. Gibt es vielleicht die Möglichkeit, die Prüfung vorher oder online abzulegen? '
  + 'Ich wäre Ihnen sehr dankbar, wenn Sie mir eine Ersatzlösung schriftlich bestätigen könnten. Mit freundlichen Grüßen ';

const results = [];
const step = async (name, fn) => { const t = Date.now(); try { await fn(); results.push(['PASS', `${name} (${Math.round((Date.now() - t) / 1000)} s)`]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };
const users = [];
const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`, '--autoplay-policy=no-user-gesture-required'] });
const t0 = Date.now();

async function account(name, grant) {
  const email = `web-live-${tag}-${name}@example.com`;
  const u = await adm('POST', '/auth/v1/admin/users', { email, password: `pw-${tag}-x1234567`, email_confirm: true });
  const id = u.json.id;
  users.push({ id, email });
  await sql(`insert into public.web_testers (email, note) values ('${email}', 'live c1 ${tag}')`);
  if (grant) await sql(`insert into public.web_manual_grants (email, user_id, product, note) values ('${email}', '${id}', 'all', 'live c1 ${tag}')`);
  const link = await adm('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email });
  const s = await fetch(`${API}/auth/v1/verify`, { method: 'POST', headers: { apikey: pub, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token }) }).then((r) => r.json());
  assert.ok(s.access_token, 'session');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ['microphone'] });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [`sb-${REF}-auth-token`, JSON.stringify(s)]);
  await ctx.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { try { this.defaultPlaybackRate = 16; this.playbackRate = 16; } catch (_) {} return play.call(this); };
  });
  // The C1 recordings from the local folder.
  await ctx.route(/\/audios\/goethe\/c1\/[A-Za-z0-9_-]{32,}\/horen_teil[1-4]\.m4a(\?v=\d+)?$/, (route) => {
    const file = route.request().url().split('/').pop().split('?')[0];
    route.fulfill({ status: 200, contentType: 'audio/mp4', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(`${MEDIA}/exam1/${file}`) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`pageerror (${name}):`, e.message));
  const sem = async () => { await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click()); await page.waitForTimeout(500); };
  const btn = (n) => page.getByRole('button', { name: n, exact: true });
  const tap = async (n, timeout = 30000) => { const b = btn(n).first(); await b.waitFor({ timeout }); await b.click({ force: true }); await page.waitForTimeout(400); };
  const see = (t, timeout = 30000) => page.getByText(t, { exact: false }).first().waitFor({ timeout });
  const shots = async (n) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}/${n}-desktop.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/${n}-phone.png` });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1200);
    await sem();
  };
  const go = async (path) => { await page.goto(APP + path); await page.waitForSelector('flutter-view', { state: 'attached' }); await sem(); };
  const attempt = async (module, exam = 1) => (await sql(`select a.status, a.score, a.criteria, a.answers from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${id}' and m.level = 'c1' and m.exam_number = ${exam} and m.module = '${module}' order by a.started_at desc limit 1`))[0];
  return { id, page, sem, btn, tap, see, shots, go, attempt };
}

try {
  const f = await account('free', false);
  await step('levels: Goethe C1 is open; C1 list: Exam 1 free, Exams 2–5 Premium Only, paywall', async () => {
    await f.go('/goethe');
    await f.page.waitForTimeout(1500);
    await f.page.screenshot({ path: `${SHOTS}/01-levels-desktop.png` });
    await f.go('/goethe/c1');
    await f.see('Unlock Premium Access');
    await f.see('Free preview: Exam 1 Lesen, Hören and Schreiben (with automatic scoring, 2 Schreiben evaluations per day).');
    await f.page.keyboard.press('Escape'); await f.page.waitForTimeout(600); await f.sem();
    await f.see('Exam 1');
    for (const n of [2, 3, 4, 5]) await f.btn(`Exam ${n}: Premium Only`).first().waitFor({ timeout: 10000 });
    await f.shots('02-c1-list');
  });
  await step('Lesen C1: gap options without example boxes, article, sentences, who says it with "0"; score from the answers', async () => {
    await f.tap('Exam 1: Access Granted');
    await f.page.waitForURL(EXAM + '/lesen', { timeout: 60000 }); await f.sem();
    await f.see('Lesen Teil 1');
    assert.equal(await f.page.getByText('Beispiel', { exact: true }).count(), 0, 'no example box');
    await f.tap('Lücke 1: c');
    await f.shots('03-lesen-teil1');
    await f.tap('FERTIG / NÄCHSTER TEIL'); await f.sem();
    await f.see('Lesen Teil 2');
    await f.tap('Aufgabe 9: c');
    await f.shots('04-lesen-teil2');
    await f.tap('FERTIG / NÄCHSTER TEIL'); await f.sem();
    await f.see('Lesen Teil 3');
    assert.equal(await f.page.getByText('Beispiel', { exact: true }).count(), 0, 'no example box');
    await f.shots('05-lesen-teil3');
    await f.tap('FERTIG / NÄCHSTER TEIL'); await f.sem();
    await f.see('Lesen Teil 4');
    await f.tap('Aufgabe 25: 0');
    await f.shots('06-lesen-teil4');
    await f.tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    await f.page.waitForURL(EXAM + '/hoeren/intro', { timeout: 30000 });
    const a = await f.attempt('lesen');
    assert.equal(a.status, 'scored');
    assert.deepEqual(a.answers, { 1: 'c', 9: 'c', 25: '0' });
    assert.equal(Number(a.score), 10, `score ${a.score}`); // 3 of 30 right
  });
  await step('Hören C1: four recordings to their ends (16×); no example box, three options in Teil 2, Abschnitte in Teil 3', async () => {
    await f.page.waitForURL(EXAM + '/hoeren', { timeout: 60000 }); await f.sem();
    await f.see('Teil 1: Die Aufnahme läuft.', 60000);
    assert.equal(await f.page.getByText('Beispiel', { exact: true }).count(), 0, 'no example box');
    await f.tap('Aufgabe 1: b');
    await f.shots('07-hoeren-teil1');
    for (const t of [1, 2, 3, 4]) {
      await f.see(`Teil ${t}: Die Aufnahme ist zu Ende.`, 300000);
      if (t === 2) { await f.sem(); await f.tap('Aufgabe 7: a'); await f.shots('08-hoeren-teil2'); }
      if (t === 3) { await f.sem(); await f.shots('09-hoeren-teil3'); }
      await f.tap(t < 4 ? 'FERTIG / NÄCHSTER TEIL' : 'MODUL BEENDEN / KEINE RÜCKKEHR');
    }
    await f.page.waitForURL(EXAM + '/schreiben/intro', { timeout: 120000 });
    const a = await f.attempt('hoeren');
    assert.equal(a.status, 'scored');
    assert.equal(Number(a.score), 7, `score ${a.score}`); // 2 of 30 right
  });
  await step('Schreiben C1: forum topic shown, ca. 230 / ca. 120 words, real evaluation; then the end of the free version before Sprechen and the result', async () => {
    await f.page.waitForURL(EXAM + '/schreiben', { timeout: 60000 }); await f.sem();
    await f.see('Schreiben Teil 1 — Forumsbeitrag');
    await f.see('ca. 230');
    await f.page.getByRole('textbox', { name: 'Text Teil 1' }).click({ force: true });
    await f.page.keyboard.type(T1, { delay: 0 });
    await f.shots('10-schreiben-teil1');
    await f.tap('FERTIG / NÄCHSTE AUFGABE');
    await f.page.getByRole('textbox', { name: 'Text Teil 2' }).click({ force: true });
    await f.page.keyboard.type(T2, { delay: 0 });
    await f.page.waitForTimeout(600);
    await f.tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    if (await f.btn('Hand in anyway').count()) await f.tap('Hand in anyway');
    await f.page.waitForURL(EXAM + '/sprechen/intro', { timeout: 30000 }); await f.sem();
    await f.see('You have reached the end of the free version.');
    await f.shots('11-free-end-before-sprechen');
    await f.tap('SHOW MY RESULT');
    await f.see('Prüfungsergebnis', 180000);
    await f.page.waitForTimeout(2000);
    await f.shots('12-free-result');
    let a;
    for (let i = 0; i < 40; i++) { a = await f.attempt('schreiben'); if (a.status === 'scored') break; await f.page.waitForTimeout(3000); }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria)?.slice(0, 200));
    const t = a.criteria.teile;
    assert.deepEqual(t.map((x) => x.minWords), [115, 60]);
    console.log(`Schreiben C1 score ${a.score}, words ${t.map((x) => x.words)}`);
  });

  const p = await account('premium', true);
  async function speak(sec, { confirm = false } = {}) {
    const turns = async () => (await sql(`select a.transcript from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${p.id}' and m.level = 'c1' and m.module = 'sprechen' and a.status = 'in_progress'`))[0]?.transcript?.turns ?? {};
    const mic = p.btn('Sprechen');
    const start = Date.now();
    while (!(await mic.count() && await mic.first().isEnabled().catch(() => false))) {
      if (Date.now() - start > 180000) throw new Error('no turn');
      await p.page.waitForTimeout(300);
    }
    const before = Object.keys(await turns()).length;
    await mic.first().click({ force: true });
    await p.page.waitForTimeout(sec * 1000);
    await p.btn('Stopp').click({ force: true }).catch(() => {});
    if (confirm) await p.btn('Fertig').click({ force: true });
    const s2 = Date.now();
    while (Object.keys(await turns()).length <= before) {
      if (Date.now() - s2 > 60000) throw new Error('turn not stored');
      await p.page.waitForTimeout(2500);
    }
    return turns();
  }
  // An exam starts from the list (as in the mobile app); the list ends a run.
  const start = async (n) => {
    await p.go('/goethe/c1');
    await p.tap(`Exam ${n}: Access Granted`);
    await p.page.waitForURL(`${APP}/exam/goethe/c1/${n}/lesen`, { timeout: 60000 }); await p.sem();
  };
  await step('Lesen Teil 1 of Exams 2–5 opens (premium)', async () => {
    for (const n of [2, 3, 4, 5]) {
      await start(n);
      await p.see('Lesen Teil 1');
      assert.equal(await p.page.getByText('Beispiel', { exact: true }).count(), 0, 'no example box');
    }
  });
  await step('Sprechen C1: topics with their short texts, Teil 2 newspaper text and "einigen" (desktop + phone)', async () => {
    // Through Lesen, Hören and Schreiben without answers to reach Sprechen in the same run.
    await start(1);
    for (let i = 0; i < 3; i++) await p.tap('FERTIG / NÄCHSTER TEIL');
    await p.tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    await p.page.waitForURL(EXAM + '/hoeren', { timeout: 60000 }); await p.sem();
    await p.see('Teil 1: Die Aufnahme läuft.', 60000);
    for (let i = 0; i < 3; i++) await p.tap('FERTIG / NÄCHSTER TEIL');
    await p.tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    await p.page.waitForURL(EXAM + '/schreiben', { timeout: 60000 }); await p.sem();
    await p.tap('FERTIG / NÄCHSTE AUFGABE');
    await p.tap('MODUL BEENDEN / KEINE RÜCKKEHR');
    if (await p.btn('Hand in anyway').count()) await p.tap('Hand in anyway');
    await p.page.waitForURL(EXAM + '/sprechen', { timeout: 90000 }); await p.sem();
    await p.see('TEIL 2 · DISKUSSION');
    await p.see('Am Ende sollen Sie sich gemeinsam einigen.');
    const [m] = await sql(`select content->'parts'->0->>'talkSec' t from public.web_exam_modules where level = 'c1' and exam_number = 1 and module = 'sprechen'`);
    assert.equal(Number(m.t), 300, 'Vortrag ca. 5 minutes');
    await p.shots('13-sprechen-vorbereitung');
    await p.tap('DIESES THEMA WÄHLEN');
    await p.tap('START EXAM');
  });
  let transcript;
  await step('Sprechen C1 Teil 1 and Teil 2 with the real partner', async () => {
    await speak(8);
    await speak(70, { confirm: true });
    await speak(10);
    await speak(10);
    await speak(12);
    for (let i = 0; i < 8; i++) {
      transcript = await speak(8);
      if (i === 0) await p.shots('14-sprechen-teil2');
      if (transcript.t2_schluss_a) break;
    }
    assert.ok(transcript.t2_schluss_a, 'summary recorded');
  });
  await step('Sprechen C1 evaluated; the partner spoke as a C1 candidate and closed with an agreement', async () => {
    await p.page.waitForURL(/\/sprechen\/result/, { timeout: 180000 });
    let a;
    const start = Date.now();
    for (;;) {
      a = await p.attempt('sprechen');
      if (a.status === 'scored' || a.criteria?.evaluationError) break;
      if (Date.now() - start > 240000) throw new Error('not scored');
      await p.page.waitForTimeout(3000);
    }
    assert.equal(a.status, 'scored', JSON.stringify(a.criteria)?.slice(0, 200));
    assert.equal(a.criteria.folien?.length, 4, 'four points rated');
    assert.deepEqual(a.criteria.max, { vortrag: 40, fragen: 12, diskussion: 32, aussprache: 16 }); // C1: 52 / 32 / 16
    await p.see('von 40 Punkten', 60000);
    await p.see('von 32 Punkten');
    await p.sem();
    await p.see('Bewertung · Sprechen', 60000);
    await p.page.screenshot({ path: `${SHOTS}/15-sprechen-result-desktop.png` });
    const [row] = await sql(`select a.transcript from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id
      where a.user_id = '${p.id}' and m.level = 'c1' and m.module = 'sprechen' order by a.started_at desc limit 1`);
    console.log(`Sprechen C1 score ${a.score}; partner close: ${row.transcript.turns.t2_schluss_p?.text}`);
  });
} finally {
  console.log(`duration ${Math.round((Date.now() - t0) / 1000)} s`);
  for (const u of users) {
    await sql(`delete from public.web_attempts where user_id = '${u.id}'; delete from public.web_usage where user_id = '${u.id}';
      delete from public.web_manual_grants where user_id = '${u.id}'; delete from public.web_testers where email = '${u.email}'`);
    await adm('DELETE', `/auth/v1/admin/users/${u.id}`);
    const [left] = await sql(`select (select count(*) from auth.users where id = '${u.id}') users, (select count(*) from public.web_attempts where user_id = '${u.id}') attempts,
      (select count(*) from public.web_usage where user_id = '${u.id}') usage, (select count(*) from public.web_manual_grants where user_id = '${u.id}') grants,
      (select count(*) from public.web_testers where email = '${u.email}') testers`);
    results.push([Object.values(left).every((n) => Number(n) === 0) ? 'PASS' : 'FAIL', `cleanup ${JSON.stringify(left)}`]);
  }
  await browser.close();
  srv.kill();
}
for (const [s, n] of results) console.log(s, n);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
