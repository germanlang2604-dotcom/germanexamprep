// Live test of Schreiben on the real project: two real AI evaluations
// (web-submit → web-evaluate), the daily quota and the protection of
// web-evaluate. Uses a throw-away tester with a manual 'all' grant (like
// the owner) and removes everything at the end.
//   SUPABASE_PROJECT_REF=<ref> NODE_USE_ENV_PROXY=1 node web_schreiben.live.mjs
import assert from 'node:assert/strict';

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) throw new Error('set SUPABASE_PROJECT_REF');
const API = `https://${ref}.supabase.co`;
const MGMT = `https://api.supabase.com/v1/projects/${ref}`;
const mgmtAuth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const tag = Math.random().toString(36).slice(2, 8);
const ORIGIN = 'https://germanexamprep.org';
const sql = async (query) => {
  const j = await (await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...mgmtAuth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, read_only: false }) })).json();
  if (!Array.isArray(j)) throw new Error('sql: ' + (j.message || JSON.stringify(j))); return j;
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: mgmtAuth })).json();
const service = keys.find((k) => k.name === 'service_role')?.api_key;
const anon = keys.find((k) => k.type === 'publishable')?.api_key ?? keys.find((k) => k.name === 'anon')?.api_key;
async function call(method, path, { token, body, headers = {}, apikey = anon } = {}) {
  const r = await fetch(API + path, { method, headers: { apikey, ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json };
}
const admin = (method, path, body) => call(method, path, { token: service, apikey: service, body });
const results = [];
const check = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', `${name} — ${e.message.split('\n')[0]}`]); } };

const GOOD = {
  1: 'Liebe Forumsmitglieder,\n\nzum Thema privates Silvesterfeuerwerk habe ich eine klare Meinung: Ich bin dagegen, dass jeder selbst Raketen zünden darf. Natürlich verstehe ich, warum so viele Menschen Feuerwerk lieben. Es gehört für viele einfach zur Tradition, man feiert gemeinsam mit Freunden den Beginn des neuen Jahres, und die bunten Farben am Himmel sind wirklich beeindruckend.\n\nTrotzdem überwiegen für mich die Probleme. In einer einzigen Nacht entsteht so viel Feinstaub wie sonst in mehreren Wochen. Viele Haustiere geraten in Panik, und jedes Jahr landen Menschen mit schweren Verletzungen an Händen und Augen im Krankenhaus. Am Neujahrsmorgen liegen außerdem überall Plastikreste und Kartons auf den Straßen.\n\nDeshalb schlage ich vor, dass Städte ein zentrales Feuerwerk oder eine Lichtshow mit Drohnen organisieren. So könnten alle zusammen feiern, ohne dass die Umwelt und die Tiere so stark belastet werden. Was haltet ihr davon?\n\nViele Grüße\nMaria',
  2: 'Sehr geehrter Herr Brandt,\n\nmit Bedauern habe ich gelesen, dass der Fahrradkeller ab nächstem Monat in private Lagerräume umgewandelt werden soll. Ich nutze den Keller seit drei Jahren täglich, weil ich mit dem Fahrrad zur Arbeit fahre und mein Rad in der Wohnung keinen Platz hat.\n\nWenn der Keller wegfällt, werden viele Nachbarn ihre Fahrräder und Kinderwagen im Treppenhaus abstellen. Dann ist der Fluchtweg versperrt, und es gibt sicher Streit um die wenigen Plätze.\n\nIch möchte deshalb eine andere Lösung vorschlagen: Man könnte nur die Hälfte des Kellers vermieten und im Hof überdachte Fahrradständer aufstellen.\n\nDa diese Entscheidung alle Bewohner betrifft, bitte ich Sie, eine Versammlung aller Mieterinnen und Mieter einzuberufen.\n\nMit freundlichen Grüßen\nMaria Keller',
};
const WEAK = {
  1: 'Hallo, ich denke feuerwerk ist gut und schlecht. Viele leute mogen feuerwerk weil es schön ist und bunt. Aber es ist laut und die hunde haben angst. Auch es gibt viel müll auf der strasse am morgen. Ich finde man kann auch andere sache machen zum beispiel party mit musik zu hause mit freunde. Das ist besser für die tiere und für die luft. Ich weiss nicht ob man feuerwerk verbieten soll. Vielleicht nur in die stadt nicht und auf dem land ja. Tschüss',
  2: 'Hallo Herr Brandt, ich habe gehört das der keller weg ist. Das ist nicht gut weil ich habe mein fahrad dort. Ich brauche keller fur fahrad jeden tag. Wenn keller weg dann fahrad in haus und das ist schlecht. Bitte du machst keller nicht weg. Vielleicht andere zimmer fur lager ist besser. Tschüss Anna',
};

let user = null;
const timings = [];
try {
  const email = `web-live-${tag}-schreiben@example.com`;
  const u = await admin('POST', '/auth/v1/admin/users', { email, password: `pw-${tag}-x1234567`, email_confirm: true });
  user = u.json;
  await sql(`insert into public.web_testers (email, note) values ('${email}', 'live test ${tag}');
             insert into public.web_manual_grants (email, user_id, product, note) values ('${email}', '${user.id}', 'all', 'live test ${tag}')`);
  const link = await admin('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email });
  const s = await call('POST', '/auth/v1/verify', { body: { type: 'magiclink', token_hash: link.json.hashed_token ?? link.json.properties?.hashed_token } });
  const token = s.json.access_token;
  const [mod] = await sql(`select id from public.web_exam_modules where provider='goethe' and level='b2' and exam_number=1 and module='schreiben'`);

  const start = async () => (await call('POST', '/rest/v1/web_attempts?select=id', { token, body: { module_id: mod.id }, headers: { Prefer: 'return=representation', Accept: 'application/vnd.pgrst.object+json' } })).json.id;
  const submit = (id, texts) => call('POST', '/functions/v1/web-submit', { token, body: { attempt_id: id, texts }, headers: { Origin: ORIGIN } });
  async function waitScored(id) {
    const t0 = Date.now();
    for (;;) {
      const [a] = await sql(`select status, score, criteria, feedback from public.web_attempts where id = '${id}'`);
      if (a.status === 'scored' || a.criteria?.evaluationError) return { ...a, seconds: Math.round((Date.now() - t0) / 1000) };
      if (Date.now() - t0 > 180_000) throw new Error('evaluation did not finish in 3 minutes');
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  const evals = [];
  for (const [label, texts] of [['good', GOOD], ['weak', WEAK]]) {
    await check(`real evaluation (${label} texts): submitted → scored, letters only from the model, points by code`, async () => {
      const id = await start();
      const r = await submit(id, texts);
      assert.equal(r.status, 202, JSON.stringify(r.json));
      assert.equal(r.json.attempt.status, 'submitted');
      const a = await waitScored(id);
      assert.equal(a.status, 'scored', JSON.stringify(a.criteria));
      assert.equal(a.criteria.teile.length, 2);
      for (const t of a.criteria.teile) for (const l of Object.values(t.letters)) assert.match(l, /^[A-E]$/);
      assert.ok(a.feedback.teile.every((t) => t.begruendung && Array.isArray(t.korrekturen)));
      evals.push({ label, score: a.score, teile: a.criteria.teile.map((t) => `T${t.teil} ${t.total}/${t.max} ${Object.values(t.letters).join('')} (${t.counted} W)`).join(' · '),
        evaluations: a.criteria.evaluations.join(' / '), third: a.criteria.third, usage: a.criteria.usage, seconds: a.seconds,
        sample: a.feedback.teile[1].begruendung?.erfuellung });
    });
  }
  await check('good texts score clearly higher than weak texts', async () => {
    assert.ok(evals.length === 2 && evals[0].score >= 60 && evals[1].score < 60 && evals[0].score - evals[1].score >= 25, JSON.stringify(evals.map((e) => e.score)));
  });

  await check('daily quota: when used up, web-submit answers 429; texts stay saved, attempt stays open', async () => {
    const [{ l }] = await sql(`select public.web_usage_limit('${user.id}', 'evaluations') as l`);
    await sql(`update public.web_usage set evaluations = ${l} where user_id = '${user.id}' and day = current_date`);
    const id = await start();
    const r = await submit(id, { 1: 'Ein kurzer Text.', 2: 'Noch einer.' });
    assert.equal(r.status, 429); assert.equal(r.json.error, 'quota_exceeded'); assert.equal(r.json.limit, l);
    const [a] = await sql(`select status, texts from public.web_attempts where id = '${id}'`);
    assert.equal(a.status, 'in_progress'); assert.equal(a.texts['1'], 'Ein kurzer Text.');
    const usage = await call('POST', '/rest/v1/rpc/web_my_usage', { token, body: {} });
    assert.equal(usage.json.evaluations.used, l);
  });

  await check('web-evaluate refuses users and unknown keys', async () => {
    const r1 = await call('POST', '/functions/v1/web-evaluate', { token, body: { attempt_id: 'x' } });
    assert.equal(r1.status, 401);
    const r2 = await call('POST', '/functions/v1/web-evaluate', { token: anon, body: { calibrate: {} } });
    assert.equal(r2.status, 401);
  });

  await check('users cannot take or give back quota themselves', async () => {
    const r = await call('POST', '/rest/v1/rpc/web_give_back_usage', { token, body: { p_user_id: user.id, p_kind: 'evaluations' } });
    assert.ok(r.status >= 400, String(r.status));
  });
  console.log(JSON.stringify(evals, null, 1));
} finally {
  if (user?.id) await admin('DELETE', `/auth/v1/admin/users/${user.id}`);
  await sql(`delete from public.web_testers where note = 'live test ${tag}'; delete from public.web_manual_grants where note = 'live test ${tag}'`);
  const [left] = await sql(`select (select count(*) from auth.users where email like 'web-live-${tag}-%') users,
    (select count(*) from public.web_manual_grants where note like 'live test ${tag}') grants,
    (select count(*) from public.web_testers where note like 'live test ${tag}') testers,
    (select count(*) from public.web_attempts a where not exists (select 1 from auth.users u where u.id = a.user_id)) orphan_attempts,
    (select count(*) from public.web_usage w where not exists (select 1 from auth.users u where u.id = w.user_id)) orphan_usage`);
  results.push([Object.values(left).every((n) => Number(n) === 0) ? 'PASS' : 'FAIL', `cleanup ${JSON.stringify(left)}`]);
}
for (const [s, n] of results) console.log(s, n);
console.log(`live Schreiben: ${results.filter((r) => r[0] === 'PASS').length}/${results.length} passed`);
process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
