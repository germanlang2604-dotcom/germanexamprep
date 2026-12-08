// Picks the converter for a source file and returns the database row.
import crypto from 'crypto';
import { convertLesen, validateLesen, answerKey } from './lesen.mjs';
import { convertHoeren, validateHoeren, hoerenAnswerKey } from './hoeren.mjs';
import { convertSchreiben, validateSchreiben, schreibenKey } from './schreiben.mjs';
import { convertSprechen, validateSprechen, sprechenKey } from './sprechen.mjs';

// Free previews: is_free is the only source of truth in the database; this
// table is where it is set when content is uploaded. Free version: Exam 1
// Lesen, Hören and Schreiben (Sprechen needs a plan).
const FREE = { 'goethe-b2-1-lesen': true, 'goethe-b2-1-hoeren': true, 'goethe-b2-1-schreiben': true };

const CONVERTERS = {
  lesen: { convert: convertLesen, validate: validateLesen, key: answerKey },
  hoeren: { convert: convertHoeren, validate: validateHoeren, key: hoerenAnswerKey },
  schreiben: { convert: convertSchreiben, validate: validateSchreiben, key: schreibenKey },
  sprechen: { convert: convertSprechen, validate: validateSprechen, key: sprechenKey },
};

/**
 * Media folder of one exam: "<provider>/<level>/<random>/". The random part
 * (32 URL-safe characters) keeps file URLs unguessable and does not show the
 * exam number. All modules of an exam share it; it is stored only in the
 * modules' content (never in the repository).
 */
export const newMediaFolder = (provider, level) =>
  `${provider}/${level}/${crypto.randomBytes(24).toString('base64url')}/`;
export const isMediaFolder = (p, provider, level) =>
  typeof p === 'string' && new RegExp(`^${provider}/${level}/[A-Za-z0-9_-]{32,}/$`).test(p);
export const commonFolder = (provider, level) => `${provider}/${level}/common/`;

export function answerKeyOf(module, solutions) {
  return CONVERTERS[module]?.key(solutions) ?? '';
}

export function convertModule(src, name = '', { provider = 'goethe', level = 'b2', published = true, mediaPath } = {}) {
  const c = CONVERTERS[src.module];
  if (!c) return { errors: [`${name}: module "${src.module}" has no converter yet`] };
  if (!Number.isInteger(src.exam) || src.exam < 1 || src.exam > 99) return { errors: [`${name}: exam must be 1–99`] };
  if (!isMediaFolder(mediaPath, provider, level)) return { errors: [`${name}: media folder must be ${provider}/${level}/<32+ random URL-safe chars>/`] };
  const meta = { provider, level, exam_number: src.exam, module: src.module,
    is_free: FREE[`${provider}-${level}-${src.exam}-${src.module}`] === true, published };
  const { content, solutions } = c.convert(src, { provider, level, mediaPath, commonPath: commonFolder(provider, level) });
  const errors = c.validate(src, { content, solutions });
  const bytes = Buffer.byteLength(JSON.stringify(content));
  return { meta, content, solutions, errors,
    summary: `${solutions.answers ? Object.keys(solutions.answers).length + ' items' : c.key(solutions)}, content ${Math.round(bytes / 1024)} KB, free=${meta.is_free}` };
}
