// Runs web_rls_matrix.sql and checks every observation against the access
// rules, computed here independently of the SQL.
//
//   node web_rls_matrix.mjs           PGlite, after applying all migrations
//   node web_rls_matrix.mjs --live    the live project through the Supabase
//                                     Management API (needs SUPABASE_PROJECT_REF;
//                                     the token is added by the network proxy
//                                     or read from SUPABASE_ACCESS_TOKEN).
//                                     The SQL rolls itself back: nothing stays.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { createDb, migrate } from './supabase_stub.mjs';

const sql = fs.readFileSync(new URL('./web_rls_matrix.sql', import.meta.url), 'utf8');
const live = process.argv.includes('--live');

async function runMatrix() {
  let message;
  if (live) {
    const ref = process.env.SUPABASE_PROJECT_REF;
    if (!ref) throw new Error('set SUPABASE_PROJECT_REF');
    const token = process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy';
    const out = execFileSync('curl', ['-sS', '-X', 'POST',
      `https://api.supabase.com/v1/projects/${ref}/database/query`,
      '-H', `Authorization: Bearer ${token}`, '-H', 'Content-Type: application/json',
      '--data-binary', '@-'], { input: JSON.stringify({ query: sql, read_only: false }) }).toString();
    // The API answers {"message": "... MATRIX_RESULT {...}\nCONTEXT: ..."}.
    try { message = JSON.parse(out).message; } catch { message = out; }
  } else {
    const db = await createDb();
    await migrate(db);
    try { await db.exec(sql); } catch (e) { message = e.message; }
  }
  const line = String(message || '').split('\n').find((l) => l.includes('MATRIX_RESULT '));
  if (!line) throw new Error('no MATRIX_RESULT in: ' + String(message).slice(0, 800));
  return JSON.parse(line.slice(line.indexOf('MATRIX_RESULT ') + 'MATRIX_RESULT '.length));
}

// ------------------------------------------------------------ the rules
const users = {
  unverified:       { confirmed: false, tester: true,  access: [] },
  free_tester:      { confirmed: true,  tester: true,  access: [] },
  free_public:      { confirmed: true,  tester: false, access: [] },
  sub_b2_tester:    { confirmed: true,  tester: true,  access: ['b2'], subs: 1 },
  sub_b2_public:    { confirmed: true,  tester: false, access: ['b2'], subs: 1 },
  sub_all:          { confirmed: true,  tester: true,  access: ['b2', 'c1'], subs: 1 },
  trialing:         { confirmed: true,  tester: true,  access: ['b2'], subs: 1 },
  expired:          { confirmed: true,  tester: true,  access: [], subs: 1, scored: 1 },
  past_due_grace:   { confirmed: true,  tester: true,  access: ['b2'], subs: 1 },
  past_due_over:    { confirmed: true,  tester: true,  access: [], subs: 1 },
  cancel_scheduled: { confirmed: true,  tester: true,  access: ['b2'], subs: 1 },
  paused:           { confirmed: true,  tester: true,  access: [], subs: 1 },
  manual_b2:        { confirmed: true,  tester: true,  access: ['b2'] },
  manual_expired:   { confirmed: true,  tester: true,  access: [] },
  manual_c1:        { confirmed: true,  tester: true,  access: ['c1'] },
  goethe_all:       { confirmed: true,  tester: false, access: ['b2', 'c1'], subs: 1 },
  active_in_leeway: { confirmed: true,  tester: true,  access: ['b2'], subs: 1 },
  active_stale:     { confirmed: true,  tester: true,  access: [], subs: 1 },
};
// Fixture modules (exam 91+): level, key, free, published.
const modules = [
  { level: 'b2', key: 'b2:91:lesen', free: true, published: true },
  { level: 'b2', key: 'b2:91:hoeren', free: true, published: true },
  { level: 'b2', key: 'b2:91:schreiben', free: false, published: true },
  { level: 'b2', key: 'b2:92:lesen', free: true, published: false },
  { level: 'c1', key: 'c1:91:lesen', free: false, published: true },
];
const DENIED = '42501';

function expected(u, launched) {
  const gate = u.confirmed && (launched || u.tester);
  const can = (m) => m.free || u.access.includes(m.level);
  // Tester preview (20261214090000): unpublished modules are visible to testers only.
  const shown = (m) => m.published || u.tester;
  const visible = gate ? modules.filter((m) => shown(m) && can(m)).map((m) => m.key) : [];
  const catalog = gate ? modules.filter(shown).map((m) => m.key + (can(m) ? '' : ':locked')) : [];
  const e = {
    modules: visible.sort(), catalog: catalog.sort(),
    solutions: DENIED, grants: DENIED, webhooks: DENIED, has_access_direct: DENIED,
    subs_others: 0, subs_own: u.subs || 0, usage_others: 0, attempts_others: 0,
    own_scored_attempts: u.scored || 0, edit_scored_attempt: 0,
    attempt_free: gate ? 'ok' : DENIED,
    insert_with_score: DENIED,
    attempt_locked: gate && u.access.includes('b2') ? 'ok' : DENIED,
    attempt_unpublished: gate && u.tester ? 'ok' : DENIED,
  };
  if (gate) Object.assign(e, {
    second_in_progress: '23505', update_answers: 1,
    write_score: DENIED, write_status: DENIED, write_started_at: DENIED, write_user_id: DENIED,
  });
  return e;
}

// ------------------------------------------------------------ check
const res = await runMatrix();
let fails = 0, checks = 0;
function check(name, actual, want) {
  checks++;
  const a = Array.isArray(actual) ? [...actual].sort() : actual;
  if (JSON.stringify(a) !== JSON.stringify(want)) {
    fails++; console.log(`FAIL ${name}: got ${JSON.stringify(actual)}, want ${JSON.stringify(want)}`);
  }
}
check('content with answers is refused', res.guard_content_answers, 'rejected');
check('grants by email get user ids', res.grant_user_ids_filled, 3);
for (const k of ['modules', 'catalog', 'solutions', 'attempts', 'subscriptions']) check(`anon ${k}`, res.anon?.[k], DENIED);
for (const launched of [false, true]) {
  for (const [k, u] of Object.entries(users)) {
    const obs = res[`${launched ? 'launched' : 'prelaunch'}:${k}`];
    if (!obs) { fails++; console.log(`FAIL missing ${k}`); continue; }
    const want = expected(u, launched);
    for (const [field, w] of Object.entries(want)) check(`${launched ? 'launched' : 'prelaunch'} ${k} ${field}`, obs[field], w);
    for (const field of Object.keys(obs)) if (!(field in want)) check(`${k} unexpected ${field}`, obs[field], undefined);
  }
}
console.log(`${live ? 'live' : 'PGlite'}: ${checks - fails}/${checks} checks passed (${Object.keys(users).length} users × 2 launch states + anon)`);
process.exit(fails ? 1 : 0);
