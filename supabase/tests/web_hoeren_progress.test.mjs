// Phase 4 migration: Hören progress on the attempt; the database keeps the
// official order (Teile only forward, finished Teile unchanged). Lesen
// attempts are not affected; web-submit's scoring update is not blocked.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const uid = '00000000-0000-0000-0000-0000000000bb';
const content = { type: 'hoeren', parts: [{}, {}, {}, {}], itemTeil: { 1: 1, 2: 1, 11: 2, 17: 3, 23: 4 } };

await db.exec(`
  insert into auth.users (id, email, email_confirmed_at) values ('${uid}', 'h@example.com', now());
  insert into public.web_testers (email) values ('h@example.com');
  insert into public.web_exam_modules (provider, level, exam_number, module, published, is_free, content) values
    ('goethe','b2',1,'hoeren',true,true, '${JSON.stringify(content)}'),
    ('goethe','b2',1,'lesen',true,true, '{"type":"lesen"}');
  select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false);`);

// Runs a statement as the signed-in user; returns 'ok' or the SQLSTATE.
async function asUser(sql) {
  await db.exec('set role authenticated');
  try { await db.exec(sql); return 'ok'; } catch (e) { return e.code ?? e.message; } finally { await db.exec('reset role'); }
}
const attemptOf = (module) => `(select id from public.web_attempts where module_id = (select id from public.web_exam_modules where module = '${module}'))`;

check('user starts a Hören attempt (progress defaults to {})',
  await asUser(`insert into public.web_attempts (module_id) select id from public.web_exam_modules where module = 'hoeren'`) === 'ok');
let rows = await one(`select progress from public.web_attempts`);
check('progress is {} at the start', JSON.stringify(rows[0].progress) === '{}');

check('Teil 1: answers can change', await asUser(`update public.web_attempts set answers = '{"1":"r","2":"a"}' where id = ${attemptOf('hoeren')}`) === 'ok');
check('Teil 1: answers can change again', await asUser(`update public.web_attempts set answers = '{"1":"f","2":"a"}' where id = ${attemptOf('hoeren')}`) === 'ok');
check('move to Teil 2', await asUser(`update public.web_attempts set progress = '{"teil":2}' where id = ${attemptOf('hoeren')}`) === 'ok');
check('Teil 1 answer cannot change any more',
  await asUser(`update public.web_attempts set answers = '{"1":"r","2":"a"}' where id = ${attemptOf('hoeren')}`) === '23514');
check('Teil 1 answer cannot be removed',
  await asUser(`update public.web_attempts set answers = '{"2":"a"}' where id = ${attemptOf('hoeren')}`) === '23514');
check('Teil 2 answer can be added (Teil 1 kept)',
  await asUser(`update public.web_attempts set answers = '{"1":"f","2":"a","11":"c"}' where id = ${attemptOf('hoeren')}`) === 'ok');
check('cannot go back to Teil 1', await asUser(`update public.web_attempts set progress = '{"teil":1}' where id = ${attemptOf('hoeren')}`) === '23514');
check('no Teil 5', await asUser(`update public.web_attempts set progress = '{"teil":5}' where id = ${attemptOf('hoeren')}`) === '23514');
check('progress must be {"teil": n}', await asUser(`update public.web_attempts set progress = '{"teil":"x"}' where id = ${attemptOf('hoeren')}`) === '22023');
check('progress and answers in one update: Teil 3 plus a last Teil 2 change',
  await asUser(`update public.web_attempts set progress = '{"teil":3}', answers = '{"1":"f","2":"a","11":"a"}' where id = ${attemptOf('hoeren')}`) === 'ok');
rows = await one(`select progress->>'teil' as teil, answers->>'11' as a11 from public.web_attempts where id = ${attemptOf('hoeren')}`);
// The guard compares with the row before the update: Teil 2 was still open, so this change was allowed.
check('a change made in the same update that leaves the Teil is allowed (Teil was open)', rows[0].teil === '3' && rows[0].a11 === 'a');
check('…but afterwards Teil 2 is closed',
  await asUser(`update public.web_attempts set answers = '{"1":"f","2":"a","11":"b"}' where id = ${attemptOf('hoeren')}`) === '23514');
check('users still cannot write status or scores', await asUser(`update public.web_attempts set score = 100 where id = ${attemptOf('hoeren')}`) !== 'ok');

// Server (web-submit) scoring update: status changes to scored, answers cleaned.
await db.exec(`update public.web_attempts set status = 'scored', score = 3, answers = '{"1":"f"}' where id = ${attemptOf('hoeren')}`);
rows = await one(`select status from public.web_attempts where id = ${attemptOf('hoeren')}`);
check('scoring update is not blocked', rows[0].status === 'scored');

// Lesen attempts: no order rules.
await asUser(`insert into public.web_attempts (module_id) select id from public.web_exam_modules where module = 'lesen'`);
check('Lesen: progress is free', await asUser(`update public.web_attempts set progress = '{"teil":4}' where id = ${attemptOf('lesen')}`) === 'ok');
check('Lesen: progress back is free', await asUser(`update public.web_attempts set progress = '{}' where id = ${attemptOf('lesen')}`) === 'ok');

// Rollback removes exactly the phase 4 objects.
await db.exec(fs.readFileSync(`${root}/rollback/20261206090000_web_hoeren_progress.down.sql`, 'utf8'));
rows = await one(`select count(*)::int as n from information_schema.columns where table_name = 'web_attempts' and column_name = 'progress'`);
check('rollback drops the progress column', rows[0].n === 0);
rows = await one(`select count(*)::int as n from pg_proc where proname = 'web_attempts_keep_hoeren_order'`);
check('rollback drops the trigger function', rows[0].n === 0);
rows = await one(`select count(*)::int as n from public.web_attempts`);
check('rollback keeps the attempts', rows[0].n === 2);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
