#!/usr/bin/env node
// Converts, checks and uploads one exam module (upsert: safe to run again).
// Then reads it back and compares. Nothing is written if a check fails.
//   SUPABASE_PROJECT_REF=<ref> node scripts/content/upload.mjs content-src/<file>.json [--dry-run] [--media-folder-file=<path>] [--unpublished]
// Provider and level come from the file name (goethe-<level>-exam<n>-<module>.json
// or telc_<level>_exam<n>_<module>.json; telc sources take exam and module from it).
// The Management API token comes from SUPABASE_ACCESS_TOKEN or is added by
// the session's network proxy.
//
// Media folder: all modules of an exam share one unguessable folder
// (<provider>/<level>/<random>/). The first upload of an exam creates it;
// later uploads reuse it. It is kept only in the modules' content and is
// never printed or written to a file. When the recordings already exist
// (their folders chosen when they were made), --media-folder-file names a
// file outside the repository with one line "<exam number> <folder>" per
// exam; it is used for the first upload of that exam.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { convertModule, newMediaFolder, isMediaFolder, answerKeyOf, fileInfo, withFileInfo } from './modules.mjs';

const [file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dry = process.argv.includes('--dry-run');
// --unpublished: stored with published = false (visible to testers only, tester preview).
const unpublished = process.argv.includes('--unpublished');
const ref = process.env.SUPABASE_PROJECT_REF;
if (!file || !ref) {
  console.error('usage: SUPABASE_PROJECT_REF=<ref> upload.mjs <source.json> [--dry-run]');
  process.exit(2);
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

const src = withFileInfo(JSON.parse(fs.readFileSync(file, 'utf8')), file);
const { provider, level } = fileInfo(file);
const folderFile = process.argv.find((a) => a.startsWith('--media-folder-file='))?.split('=')[1];
const givenFolder = folderFile ? fs.readFileSync(folderFile, 'utf8').split('\n').map((l) => l.trim().split(/\s+/))
  .find(([n]) => Number(n) === Number(src.exam))?.[1] : undefined;
const folders = sql(`select distinct content->>'mediaPath' as p from public.web_exam_modules
  where provider = ${q(provider)} and level = ${q(level)} and exam_number = ${Number(src.exam)}`, true)
  .map((r) => r.p).filter((p) => isMediaFolder(p, provider, level));
if (folders.length > 1) { console.error('not uploaded: the exam has more than one media folder'); process.exit(1); }
const given = givenFolder ? `${provider}/${level}/${givenFolder}/` : undefined;
if (given && !isMediaFolder(given, provider, level)) { console.error('not uploaded: the given media folder is not valid'); process.exit(1); }
if (given && folders.length && folders[0] !== given) { console.error('not uploaded: the exam already has another media folder'); process.exit(1); }
const mediaPath = folders[0] ?? given ?? newMediaFolder(provider, level);
// telc Hören: length of the exam's recordings in seconds, one line "<exam> <seconds>"
// per exam (the module clock is that plus a few seconds).
const secondsFile = process.argv.find((a) => a.startsWith('--audio-seconds-file='))?.split('=')[1];
const audioSeconds = secondsFile ? Number(fs.readFileSync(secondsFile, 'utf8').split('\n').map((l) => l.trim().split(/\s+/))
  .find(([n]) => Number(n) === Number(src.exam))?.[1]) || undefined : undefined;
console.log(`media folder: ${folders.length ? 'existing' : given ? 'given' : 'new'}`);

const { meta, content, solutions, errors, summary } = convertModule(src, path.basename(file), { provider, level, mediaPath, audioSeconds, published: !unpublished });
if (errors.length) {
  console.error('not uploaded:');
  errors.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}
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
const fp = crypto.createHash('sha256').update(answerKeyOf(meta.module, solutions, meta.level, meta.provider)).digest('hex').slice(0, 12);
console.log(`answer key fingerprint (sha256, first 12): ${fp}`);
process.exit(ok ? 0 : 1);
