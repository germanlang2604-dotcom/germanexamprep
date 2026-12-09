// Picks the converter for a source file and returns the database row.
import crypto from 'crypto';
import { convertLesen, validateLesen, answerKey } from './lesen.mjs';
import { convertHoeren, validateHoeren, hoerenAnswerKey } from './hoeren.mjs';
import { convertSchreiben, validateSchreiben, schreibenKey } from './schreiben.mjs';
import { convertSprechen, validateSprechen, sprechenKey } from './sprechen.mjs';
import { convertLesenC1, validateLesenC1, answerKeyC1 } from './lesen_c1.mjs';
import { convertHoerenC1, validateHoerenC1, hoerenC1AnswerKey } from './hoeren_c1.mjs';

// Free previews: is_free is the only source of truth in the database; this
// table is where it is set when content is uploaded. Free version: Exam 1
// Lesen, Hören and Schreiben (Sprechen needs a plan), for each level.
const FREE = {
  'goethe-b2-1-lesen': true, 'goethe-b2-1-hoeren': true, 'goethe-b2-1-schreiben': true,
  'goethe-c1-1-lesen': true, 'goethe-c1-1-hoeren': true, 'goethe-c1-1-schreiben': true,
};

const CONVERTERS = {
  lesen: { convert: convertLesen, validate: validateLesen, key: answerKey },
  hoeren: { convert: convertHoeren, validate: validateHoeren, key: hoerenAnswerKey },
  schreiben: { convert: convertSchreiben, validate: validateSchreiben, key: schreibenKey },
  sprechen: { convert: convertSprechen, validate: validateSprechen, key: sprechenKey },
};
// Levels whose Lesen/Hören have a format of their own.
const BY_LEVEL = {
  c1: {
    lesen: { convert: convertLesenC1, validate: validateLesenC1, key: answerKeyC1 },
    hoeren: { convert: convertHoerenC1, validate: validateHoerenC1, key: hoerenC1AnswerKey },
  },
};
const converterOf = (level, module) => BY_LEVEL[level]?.[module] ?? CONVERTERS[module];
export const LEVELS = ['b2', 'c1'];

/** Level of a source file named goethe-<level>-exam<n>-<module>.json (default b2). */
export function levelOfFile(file) {
  const m = /goethe-([a-z0-9]+)-exam\d+-/.exec(String(file).split('/').pop());
  return m ? m[1] : 'b2';
}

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

export function answerKeyOf(module, solutions, level = 'b2') {
  return converterOf(level, module)?.key(solutions) ?? '';
}

export function convertModule(src, name = '', { provider = 'goethe', level = 'b2', published = true, mediaPath } = {}) {
  if (!LEVELS.includes(level)) return { errors: [`${name}: level must be one of ${LEVELS.join(', ')}`] };
  const c = converterOf(level, src.module);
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
