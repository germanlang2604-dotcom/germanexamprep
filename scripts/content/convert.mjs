#!/usr/bin/env node
// Converts and checks an exam source file; writes content/solutions to
// content-out/ (gitignored). Nothing is uploaded.
//   node scripts/content/convert.mjs content-src/goethe-b2-exam1-lesen.json
import fs from 'fs';
import path from 'path';
import { convertModule } from './modules.mjs';

const file = process.argv[2];
if (!file) { console.error('usage: convert.mjs <source.json>'); process.exit(2); }
const src = JSON.parse(fs.readFileSync(file, 'utf8'));
const { meta, content, solutions, errors, summary } = convertModule(src, path.basename(file));
if (errors.length) {
  console.error(`${errors.length} problem(s) in ${file}:`); for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../../content-out');
fs.mkdirSync(out, { recursive: true });
const base = `${meta.provider}-${meta.level}-exam${meta.exam_number}-${meta.module}`;
fs.writeFileSync(path.join(out, `${base}.content.json`), JSON.stringify(content, null, 2));
fs.writeFileSync(path.join(out, `${base}.solutions.json`), JSON.stringify(solutions, null, 2));
console.log(`ok ${base}: ${summary}`);
