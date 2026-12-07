// Schreiben text cap in the database (migration 20261207140000): autosaved
// texts above 40 000 bytes are refused; normal and capped texts are saved.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const uid = '00000000-0000-0000-0000-0000000000cc';
await db.exec(`
  insert into auth.users (id, email, email_confirmed_at) values ('${uid}', 's@example.com', now());
  insert into public.web_testers (email) values ('s@example.com');
  insert into public.web_exam_modules (provider, level, exam_number, module, published, is_free, content) values
    ('goethe','b2',1,'schreiben',true,true, '{"type":"schreiben"}');
  select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false);`);
async function asUser(sql, params = []) {
  await db.exec('set role authenticated');
  try { await db.query(sql, params); return 'ok'; } catch (e) { return e.code ?? e.message; } finally { await db.exec('reset role'); }
}
check('start', await asUser(`insert into public.web_attempts (module_id) select id from public.web_exam_modules`) === 'ok');
const save = (t1, t2) => asUser(`update public.web_attempts set texts = $1::jsonb`, [JSON.stringify({ 1: t1, 2: t2 })]);
const words = (n) => Array.from({ length: n }, (_, i) => `Wörterchen${i}`).join(' ');
check('normal texts (150 + 100 words)', await save(words(150), words(100)) === 'ok');
check('texts at the B2 caps (4000 + 2800 characters, umlauts)', await save('ä'.repeat(4000), 'ü'.repeat(2800)) === 'ok');
check('texts at the C1 caps (5600 + 3200 characters, umlauts)', await save('ö'.repeat(5600), 'ß'.repeat(3200)) === 'ok');
check('a pasted book is refused', await save('x'.repeat(100000), '') === '23514');
await db.exec(fs.readFileSync(`${root}/rollback/20261207140000_web_schreiben_text_cap.down.sql`, 'utf8'));
check('rollback removes the cap', await save('x'.repeat(100000), '') === 'ok');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
