// Live test of web-submit and the attempts rules on the real project.
//   SUPABASE_PROJECT_REF=<ref> NODE_USE_ENV_PROXY=1 node web_submit.live.mjs
// Uses the Management API (token from the network proxy or
// SUPABASE_ACCESS_TOKEN) to read the project's API keys at run time; keys are
// never printed. Creates throw-away users (…@example.com, no email is sent),
// a temporary locked module (exam 99), and removes all of it at the end,
// also when a check fails. No answer key is stored here: the right answers
// are read from web_solutions over the Management API (never printed).
import assert from 'node:assert/strict';

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) throw new Error('set SUPABASE_PROJECT_REF');
const API = `https://${ref}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${ref}`;
const mgmtAuth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const tag = Math.random().toString(36).slice(2, 8);
const ORIGIN = 'https://germanexamprep.org';

async function sql(query) {
  const r = await fetch(`${MGMT}/database/query`, {
    method: 'POST', headers: { ...mgmtAuth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, read_only: false }),
  });
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error('sql: ' + (j.message || JSON.stringify(j)));
  return j;
}

const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: mgmtAuth })).json();
const service = keys.find((k) => k.name === 'service_role')?.api_key;
const anon = keys.find((k) => k.type === 'publishable')?.api_key ?? keys.find((k) => k.name === 'anon')?.api_key;
if (!service || !anon) throw new Error('could not read the project API keys');

async function call(method, path, { token, body, headers = {}, apikey = anon } = {}) {
  const r = await fetch(API + path, {
    method,
    headers: { apikey, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json };
}
const admin = (method, path, body) => call(method, path, { token: service, apikey: service, body });

async function newUser(name, tester) {
  const email = `web-live-${tag}-${name}@example.com`;
  const u = await admin('POST', '/auth/v1/admin/users', { email, password: `pw-${tag}-${Math.random()}`, email_confirm: true });
  assert.equal(u.status, 200, 'create user: ' + JSON.stringify(u.json));
  if (tester) await sql(`insert into public.web_testers (email, note) values ('${email}', 'live test ${tag}')`);
  const link = await admin('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email });
  assert.equal(link.status, 200, 'generate_link: ' + JSON.stringify(link.json));
  const s = await call('POST', '/auth/v1/verify', { body: { type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token } });
  assert.equal(s.status, 200, 'verify: ' + JSON.stringify(s.json));
  return { id: u.json.id, email, token: s.json.access_token, session: s.json };
}

const submit = (token, attempt_id, answers) =>
  call('POST', '/functions/v1/web-submit', { token, body: { attempt_id, answers }, headers: { Origin: ORIGIN } });
const startAttempt = (token, module_id) =>
  call('POST', '/rest/v1/web_attempts?select=id,started_at', { token, body: { module_id }, headers: { Prefer: 'return=representation', Accept: 'application/vnd.pgrst.object+json' } });

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); }
}

const users = [];
let lockedId = null;
try {
  const A = await newUser('a', true); users.push(A);
  const B = await newUser('b', true); users.push(B);
  const C = await newUser('c', false); users.push(C);

  const [mod] = await sql(`select id from public.web_exam_modules where provider='goethe' and level='b2' and exam_number=1 and module='lesen'`);
  assert.ok(mod, 'Exam 1 Lesen is uploaded');
  const [sol] = await sql(`select solutions->'answers' as a from public.web_solutions where module_id='${mod.id}'`);
  const key = sol.a;
  assert.equal(Object.keys(key).length, 30, 'answer key has 30 items');
  const leaks = (x) => {
    const s = JSON.stringify(x);
    return /"(evidence|solutions|items|isCorrect)"|"correct":"/.test(s);
  };

  await check('tester reads the free module; content has no answers', async () => {
    const r = await call('GET', `/rest/v1/web_exam_modules?select=content&id=eq.${mod.id}`, { token: A.token });
    assert.equal(r.status, 200); assert.equal(r.json.length, 1);
    assert.ok(!/"(answer|answers|evidence|solutions)"/.test(JSON.stringify(r.json[0].content)));
  });

  await check('nobody can read web_solutions', async () => {
    for (const u of [A, C]) {
      const r = await call('GET', '/rest/v1/web_solutions?select=*', { token: u.token });
      assert.notEqual(r.status, 200, 'status ' + r.status);
    }
  });

  await check('nothing answered → 0, nicht bestanden; no right answers or evidence returned or stored', async () => {
    const a = await startAttempt(A.token, mod.id); assert.equal(a.status, 201, JSON.stringify(a.json));
    const r = await submit(A.token, a.json.id, {});
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.attempt.score, 0); assert.equal(r.json.attempt.criteria.passed, false);
    assert.deepEqual(Object.keys(r.json).sort(), ['attempt', 'overdue']);
    assert.deepEqual(Object.keys(r.json.attempt).sort(), ['criteria', 'id', 'raw_score', 'score', 'started_at', 'status', 'submitted_at']);
    assert.deepEqual(Object.keys(r.json.attempt.criteria).sort(), ['maxRaw', 'overdue', 'parts', 'passMark', 'passed', 'predicate', 'raw']);
    assert.ok(!leaks(r.json), 'response: ' + JSON.stringify(r.json).slice(0, 200));
    // What the user can read back from the attempt row.
    const row = await call('GET', `/rest/v1/web_attempts?select=*&id=eq.${a.json.id}`, { token: A.token });
    assert.equal(row.status, 200); assert.equal(row.json[0].feedback, null);
    assert.ok(!leaks(row.json), 'row: ' + JSON.stringify(row.json).slice(0, 200));
  });

  await check('a scored attempt cannot be submitted again (409)', async () => {
    const [row] = await sql(`select id from public.web_attempts where user_id='${A.id}' and status='scored' limit 1`);
    const r = await submit(A.token, row.id, key);
    assert.equal(r.status, 409);
  });

  await check('30 correct → 100, sehr gut', async () => {
    const a = await startAttempt(A.token, mod.id);
    const r = await submit(A.token, a.json.id, key);
    assert.equal(r.json.attempt.score, 100); assert.equal(r.json.attempt.criteria.predicate, 'sehr gut');
    assert.deepEqual(r.json.attempt.criteria.parts.map((p) => `${p.correct}/${p.total}`), ['9/9', '6/6', '6/6', '6/6', '3/3']);
  });

  await check('18 correct → 60, ausreichend, bestanden', async () => {
    const ids = Object.keys(key).sort((x, y) => x - y);
    const ans = Object.fromEntries(ids.map((id, i) => [id, i < 18 ? key[id] : (key[id] === 'a' ? 'b' : 'a')]));
    const a = await startAttempt(A.token, mod.id);
    const r = await submit(A.token, a.json.id, ans);
    assert.equal(r.json.attempt.raw_score, 18); assert.equal(r.json.attempt.score, 60);
    assert.equal(r.json.attempt.criteria.predicate, 'ausreichend'); assert.equal(r.json.attempt.criteria.passed, true);
  });

  await check('one attempt in progress per module', async () => {
    const a = await startAttempt(A.token, mod.id); assert.equal(a.status, 201);
    const b = await startAttempt(A.token, mod.id); assert.equal(b.status, 409, JSON.stringify(b.json));
  });

  await check('clients cannot write scores, status or start time', async () => {
    const [row] = await sql(`select id from public.web_attempts where user_id='${A.id}' and status='in_progress'`);
    for (const body of [{ score: 100 }, { status: 'scored' }, { started_at: '2020-01-01T00:00:00Z' }]) {
      const r = await call('PATCH', `/rest/v1/web_attempts?id=eq.${row.id}`, { token: A.token, body });
      assert.ok(r.status >= 400, `${JSON.stringify(body)} → ${r.status}`);
    }
    const ok = await call('PATCH', `/rest/v1/web_attempts?id=eq.${row.id}`, { token: A.token, body: { answers: { 1: key[1] } } });
    assert.ok(ok.status < 300, 'answers are writable: ' + ok.status);
  });

  await check("someone else's attempt cannot be submitted (404) or read", async () => {
    const [row] = await sql(`select id from public.web_attempts where user_id='${A.id}' and status='in_progress'`);
    const r = await submit(B.token, row.id, key);
    assert.equal(r.status, 404);
    const read = await call('GET', `/rest/v1/web_attempts?select=id&id=eq.${row.id}`, { token: B.token });
    assert.deepEqual(read.json, []);
  });

  await check('after the time limit only the saved answers count', async () => {
    const [row] = await sql(`select id from public.web_attempts where user_id='${A.id}' and status='in_progress'`);
    // Saved: only item 1 (correct). Make the attempt 70 minutes old.
    await sql(`update public.web_attempts set started_at = now() - interval '70 minutes' where id = '${row.id}'`);
    const r = await submit(A.token, row.id, key); // tries to send 30 correct answers
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.overdue, true);
    assert.equal(r.json.attempt.raw_score, 1); assert.equal(r.json.attempt.score, 3);
  });

  await check('a non-tester (launch gate closed) cannot open or start the module', async () => {
    const read = await call('GET', `/rest/v1/web_exam_modules?select=id&id=eq.${mod.id}`, { token: C.token });
    assert.deepEqual(read.json, []);
    const a = await startAttempt(C.token, mod.id);
    assert.ok(a.status >= 400, 'insert refused: ' + a.status);
  });

  await check('locked module: no content, no attempt; submit of a forced attempt → 403', async () => {
    const [lock] = await sql(`insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
      select provider, level, 99, module, false, true, content from public.web_exam_modules where id = '${mod.id}' returning id`);
    lockedId = lock.id;
    await sql(`insert into public.web_solutions (module_id, solutions) select '${lockedId}', solutions from public.web_solutions where module_id = '${mod.id}'`);
    const read = await call('GET', `/rest/v1/web_exam_modules?select=id&id=eq.${lockedId}`, { token: B.token });
    assert.deepEqual(read.json, []);
    const a = await startAttempt(B.token, lockedId);
    assert.ok(a.status >= 400, 'insert refused: ' + a.status);
    const [forced] = await sql(`insert into public.web_attempts (user_id, module_id) values ('${B.id}', '${lockedId}') returning id`);
    const r = await submit(B.token, forced.id, key);
    assert.equal(r.status, 403, JSON.stringify(r.json));
  });

  // ---- Hören (exam 1): order kept by the database and by web-submit.
  const [hmod] = await sql(`select m.id, s.solutions->'answers' as a from public.web_exam_modules m
    join public.web_solutions s on s.module_id = m.id
    where provider='goethe' and level='b2' and exam_number=1 and module='hoeren'`);
  const hkey = hmod?.a ?? {};
  let hid = null;

  await check('Hören: content has tasks and audio names, no answers or transcripts', async () => {
    assert.ok(hmod, 'Exam 1 Hören is uploaded');
    assert.equal(Object.keys(hkey).length, 30);
    const r = await call('GET', `/rest/v1/web_exam_modules?select=content&id=eq.${hmod.id}`, { token: A.token });
    const c = r.json[0].content;
    assert.equal(c.type, 'hoeren');
    assert.deepEqual(c.parts.map((p) => [p.readSec, p.plays, p.betweenSec]), [[15, 1, 0], [90, 2, 15], [60, 1, 0], [90, 2, 20]]);
    assert.match(c.mediaPath, /^goethe\/b2\/[A-Za-z0-9_-]{32,}\/$/);
    assert.ok(!/"(answer|answers|evidence|transcript|transcripts|gender|age|imageBrief|sfx)"/.test(JSON.stringify(c)));
  });

  await check('Hören: a finished Teil cannot be changed or reopened (database)', async () => {
    const a = await startAttempt(A.token, hmod.id); assert.equal(a.status, 201, JSON.stringify(a.json));
    hid = a.json.id;
    const patch = (body) => call('PATCH', `/rest/v1/web_attempts?id=eq.${hid}`, { token: A.token, body });
    assert.ok((await patch({ answers: { 1: hkey[1], 2: 'a' } })).status < 300, 'Teil 1 answers');
    assert.ok((await patch({ progress: { teil: 2 } })).status < 300, 'to Teil 2');
    assert.ok((await patch({ answers: { 1: hkey[1], 2: hkey[2] } })).status >= 400, 'Teil 1 change refused');
    assert.ok((await patch({ progress: { teil: 1 } })).status >= 400, 'back to Teil 1 refused');
    assert.ok((await patch({ answers: { 1: hkey[1], 2: 'a', 11: hkey[11] } })).status < 300, 'Teil 2 answer');
    const [row] = await sql(`select progress->>'teil' as teil, answers from public.web_attempts where id = '${hid}'`);
    assert.equal(row.teil, '2'); assert.deepEqual(row.answers, { 1: hkey[1], 2: 'a', 11: hkey[11] });
  });

  await check('Hören: web-submit keeps finished Teile as saved; no solutions returned', async () => {
    // Sends all 30 right answers while the attempt is in Teil 2: Teil 1 is
    // finished, so only its saved answers count (item 1 right, item 2 wrong,
    // 3–10 never answered); Teile 2–4 come from the request.
    const r = await submit(A.token, hid, hkey);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.attempt.criteria.parts.map((p) => `${p.correct}/${p.total}`), ['1/10', '6/6', '6/6', '8/8']);
    assert.equal(r.json.attempt.raw_score, 21); assert.equal(r.json.attempt.score, 70);
    assert.ok(!leaks(r.json), JSON.stringify(r.json).slice(0, 200));
    const [row] = await sql(`select feedback from public.web_attempts where id = '${hid}'`);
    assert.equal(row.feedback, null);
  });

  await check('Hören: time cap is 60 minutes (+2 grace), then only saved answers count', async () => {
    const a = await startAttempt(A.token, hmod.id); assert.equal(a.status, 201);
    await call('PATCH', `/rest/v1/web_attempts?id=eq.${a.json.id}`, { token: A.token, body: { answers: { 1: hkey[1] } } });
    await sql(`update public.web_attempts set started_at = now() - interval '61 minutes' where id = '${a.json.id}'`);
    let r = await submit(A.token, a.json.id, hkey);
    assert.equal(r.json.overdue, false, 'within 60 + 2 minutes');
    const b = await startAttempt(A.token, hmod.id); assert.equal(b.status, 201);
    await call('PATCH', `/rest/v1/web_attempts?id=eq.${b.json.id}`, { token: A.token, body: { answers: { 1: hkey[1] } } });
    await sql(`update public.web_attempts set started_at = now() - interval '63 minutes' where id = '${b.json.id}'`);
    r = await submit(A.token, b.json.id, hkey);
    assert.equal(r.json.overdue, true); assert.equal(r.json.attempt.raw_score, 1);
  });

  await check('CORS: other origins are refused', async () => {
    const r = await fetch(`${API}/functions/v1/web-submit`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(r.status, 403);
  });
} finally {
  // Clean up everything this run created.
  for (const u of users) {
    await admin('DELETE', `/auth/v1/admin/users/${u.id}`);
  }
  await sql(`delete from public.web_testers where note = 'live test ${tag}'`);
  if (lockedId) await sql(`delete from public.web_exam_modules where id = '${lockedId}'`);
  const [left] = await sql(`select
      (select count(*) from auth.users where email like 'web-live-${tag}-%') as users,
      (select count(*) from public.web_testers where note = 'live test ${tag}') as testers,
      (select count(*) from public.web_exam_modules where exam_number = 99) as modules,
      (select count(*) from public.web_attempts a where not exists (select 1 from auth.users u where u.id = a.user_id)) as orphan_attempts`);
  results.push([Object.values(left).every((n) => Number(n) === 0) ? 'PASS' : 'FAIL', `cleanup leaves nothing behind ${JSON.stringify(left)}`]);
}

for (const [s, n] of results) console.log(s, n);
const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`live web-submit: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
