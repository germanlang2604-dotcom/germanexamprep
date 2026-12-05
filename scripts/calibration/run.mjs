#!/usr/bin/env node
// Schreiben calibration: runs the real evaluation (web-evaluate, calibrate
// mode: nothing is stored) on sample texts with expected point ranges and
// reports the deviation. Samples live in calibration-src/ (gitignored):
//
//   [{ "id": "t2-gut", "exam": 1, "teil": 2, "text": "...", "expected": [30, 40] }, ...]
//
// "expected" is the range of points for that Teil (T1 0–60, T2 0–40).
//   SUPABASE_PROJECT_REF=<ref> NODE_USE_ENV_PROXY=1 node scripts/calibration/run.mjs [calibration-src/file.json …]
// The Management API token comes from SUPABASE_ACCESS_TOKEN or the network proxy.
import fs from 'fs';
import path from 'path';

const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref) { console.error('set SUPABASE_PROJECT_REF'); process.exit(2); }
const MGMT = `https://api.supabase.com/v1/projects/${ref}`;
const auth = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN || 'injected-by-proxy'}` };
const files = process.argv.slice(2).length ? process.argv.slice(2)
  : fs.readdirSync('calibration-src').filter((f) => f.endsWith('.json')).map((f) => path.join('calibration-src', f));

const sql = async (query) => {
  const r = await (await fetch(`${MGMT}/database/query`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, read_only: true }) })).json();
  if (!Array.isArray(r)) throw new Error(r.message); return r;
};
const keys = await (await fetch(`${MGMT}/api-keys?reveal=true`, { headers: auth })).json();
const service = keys.find((k) => k.name === 'service_role')?.api_key;
if (!service) throw new Error('could not read the service key');

const samples = files.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const modules = {};
const rows = [];
let prompt = 0, completion = 0;
for (const s of samples) {
  if (!modules[s.exam]) {
    const [m] = await sql(`select m.content, so.solutions from public.web_exam_modules m join public.web_solutions so on so.module_id = m.id
      where m.provider = 'goethe' and m.level = 'b2' and m.exam_number = ${Number(s.exam)} and m.module = 'schreiben'`);
    if (!m) throw new Error(`exam ${s.exam}: no Schreiben module`);
    modules[s.exam] = m;
  }
  const { content, solutions } = modules[s.exam];
  const texts = { [s.teil]: s.text };
  const t0 = Date.now();
  const res = await fetch(`https://${ref}.supabase.co/functions/v1/web-evaluate`, {
    method: 'POST', headers: { Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ calibrate: { content, solutions, texts } }),
  });
  const r = await res.json();
  if (!res.ok) { rows.push({ id: s.id, error: r.error ?? res.status }); continue; }
  const t = r.criteria.teile.find((x) => x.teil === s.teil);
  const [lo, hi] = s.expected;
  const dev = t.total < lo ? t.total - lo : t.total > hi ? t.total - hi : 0;
  prompt += r.usage.prompt_tokens; completion += r.usage.completion_tokens;
  rows.push({ id: s.id, teil: s.teil, words: t.counted, points: t.total, expected: `${lo}–${hi}`, deviation: dev,
    letters: Object.values(t.letters).join(''), evaluations: r.criteria.evaluations.join(' / '), third: r.criteria.third,
    calls: r.usage.calls, seconds: Math.round((Date.now() - t0) / 1000) });
}
console.table(rows);
const devs = rows.filter((r) => typeof r.deviation === 'number');
console.log(`samples: ${rows.length}, inside range: ${devs.filter((r) => r.deviation === 0).length}, mean |deviation|: ${(devs.reduce((s, r) => s + Math.abs(r.deviation), 0) / Math.max(devs.length, 1)).toFixed(1)} points`);
console.log(`tokens: prompt ${prompt}, completion ${completion}`);
