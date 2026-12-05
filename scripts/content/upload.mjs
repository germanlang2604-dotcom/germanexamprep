#!/usr/bin/env node
// Converts, checks and uploads one exam module (upsert: safe to run again).
// Then reads it back and compares. Nothing is written if a check fails.
//   SUPABASE_PROJECT_REF=<ref> node scripts/content/upload.mjs content-src/<file>.json [--dry-run]
// The Management API token comes from SUPABASE_ACCESS_TOKEN or is added by
// the session's network proxy.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { convertModule } from './modules.mjs';
import { answerKey } from './lesen.mjs';

const [file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dry = process.argv.includes('--dry-run');
const ref = process.env.SUPABASE_PROJECT_REF;
if (!file || !ref) {
  console.error('usage: SUPABASE_PROJECT_REF=<ref> upload.mjs <source.json> [--dry-run]');
  process.exit(2);
}

const src = JSON.parse(fs.readFileSync(file, 'utf8'));
const { meta, content, solutions, errors, summary } = convertModule(src, path.basename(file));
if (errors.length) {
  console.error('not uploaded:');
  errors.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}

function sql(query, readOnly = false) {
  const out = execFileSync('curl', ['-sS', '-X', 'POST', `https://api.supabase.com/v1/projects/${ref}/database/query`,
    '-H', `Authorization: Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}`,
    '-H', 'Content-Type: application/json', '--data-binary', '@-'],
  { input: JSON.stringify({ query, read_only: readOnly }) }).toString();
  const res = JSON.parse(out);
  if (!Array.isArray(res)) throw new Error(res.message || out);
  return res;
}

// Dollar-quoted jsonb literal with a tag that does not occur in the text.
function lit(value) {
  const text = JSON.stringify(value);
  let tag;
  do { tag = 'j' + crypto.randomBytes(6).toString('hex'); } while (text.includes(tag));
  const quote = '$' + tag + '$';
  return quote + text + quote + '::jsonb';
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const where = `m.provider = ${q(meta.provider)} and m.level = ${q(meta.level)} and m.exam_number = ${meta.exam_number} and m.module = ${q(meta.module)}`;

console.log(`${meta.provider}/${meta.level}/exam ${meta.exam_number}/${meta.module}: ${summary}`);
if (dry) {
  console.log('dry run: nothing uploaded');
  process.exit(0);
}

sql(`begin;
with m as (
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content)
  values (${q(meta.provider)}, ${q(meta.level)}, ${meta.exam_number}, ${q(meta.module)}, ${meta.is_free}, ${meta.published}, ${lit(content)})
  on conflict (provider, level, exam_number, module)
  do update set is_free = excluded.is_free, published = excluded.published, content = excluded.content
  returning id)
insert into public.web_solutions (module_id, solutions)
select id, ${lit(solutions)} from m
on conflict (module_id) do update set solutions = excluded.solutions;
commit;`);

const [row] = sql(`select m.is_free, m.published, m.content = ${lit(content)} as content_same,
  s.solutions = ${lit(solutions)} as solutions_same, pg_column_size(m.content) as stored_bytes,
  (select count(*) from public.web_exam_modules x where x.provider = m.provider and x.level = m.level
     and x.exam_number = m.exam_number and x.module = m.module) as rows
  from public.web_exam_modules m join public.web_solutions s on s.module_id = m.id where ${where}`, true);
const ok = row && row.content_same && row.solutions_same && row.is_free === meta.is_free
  && row.published === meta.published && row.rows === 1;
console.log(`read back: content ${row?.content_same ? 'same' : 'DIFFERENT'}, solutions ${row?.solutions_same ? 'same' : 'DIFFERENT'}, `
  + `is_free=${row?.is_free}, published=${row?.published}, rows=${row?.rows}, stored ${row?.stored_bytes} bytes`);
const fp = crypto.createHash('sha256').update(answerKey(solutions)).digest('hex').slice(0, 12);
console.log(`answer key fingerprint (sha256, first 12): ${fp}`);
process.exit(ok ? 0 : 1);
