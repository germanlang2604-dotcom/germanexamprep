#!/usr/bin/env node
// Converts and checks an exam source file; writes content/solutions to
// content-out/ (gitignored). Nothing is uploaded. Without --media-path a new
// random media folder is used (the real one is chosen by upload.mjs).
//   node scripts/content/convert.mjs content-src/goethe-b2-exam1-lesen.json [--media-path=goethe/b2/<random>/]
// Provider and level come from the file name (goethe-<level>-exam<n>-<module>.json
// or telc_<level>_exam<n>_<module>.json).
import fs from 'fs';
import path from 'path';
import { convertModule, newMediaFolder, fileInfo, withFileInfo } from './modules.mjs';

const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
const mediaArg = process.argv.find((a) => a.startsWith('--media-path='))?.split('=')[1];
if (!file) { console.error('usage: convert.mjs <source.json>'); process.exit(2); }
const src = withFileInfo(JSON.parse(fs.readFileSync(file, 'utf8')), file);
const { provider, level } = fileInfo(file);
const { meta, content, solutions, errors, summary } =
  convertModule(src, path.basename(file), { provider, level, mediaPath: mediaArg ?? newMediaFolder(provider, level) });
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
