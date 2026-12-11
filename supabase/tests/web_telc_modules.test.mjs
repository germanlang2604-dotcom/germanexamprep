// telc Deutsch B2 (migration 20261213090000): the Sprachbausteine module and
// the catalog order Lesen, Sprachbausteine, Hören, Schreiben, Sprechen.
import { createDb, migrate } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const err = async (sql) => { try { await db.exec(sql); return null; } catch (e) { return e.code; } };
const ins = (provider, module, n = 1) => `insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values ('${provider}', 'b2', ${n}, '${module}', true, true, '{"type": "${module}"}'::jsonb)`;

check('a telc Sprachbausteine module can be stored', await err(ins('telc', 'sprachbausteine')) === null);
check('unknown modules are still refused', await err(ins('telc', 'grammatik')) === '23514');
for (const m of ['sprechen', 'schreiben', 'hoeren', 'lesen']) await db.exec(ins('telc', m));
await db.exec(`update public.web_config set value = 'true'::jsonb where key = 'launched'`);
const U = '00000000-0000-0000-0000-0000000000e1';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${U}', 'u@example.com', now())`);
await db.exec(`select set_config('request.jwt.claims', '{"sub": "${U}", "role": "authenticated"}', false)`);
const rows = (await db.query(`select module from public.web_catalog() where provider = 'telc'`)).rows.map((r) => r.module);
check(`catalog order: ${rows.join(', ')}`, rows.join(',') === 'lesen,sprachbausteine,hoeren,schreiben,sprechen');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
