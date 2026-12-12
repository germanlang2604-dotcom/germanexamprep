// Picks the converter for a source file and returns the database row.
import crypto from 'crypto';
import { convertLesen, validateLesen, answerKey } from './lesen.mjs';
import { convertHoeren, validateHoeren, hoerenAnswerKey } from './hoeren.mjs';
import { convertSchreiben, validateSchreiben, schreibenKey } from './schreiben.mjs';
import { convertSprechen, validateSprechen, sprechenKey } from './sprechen.mjs';
import { convertLesenC1, validateLesenC1, answerKeyC1 } from './lesen_c1.mjs';
import { convertHoerenC1, validateHoerenC1, hoerenC1AnswerKey } from './hoeren_c1.mjs';
import { convertTelcLesen, validateTelcLesen, telcLesenKey } from './telc_b2_lesen.mjs';
import { convertTelcSprachbausteine, validateTelcSprachbausteine, telcSprachbausteineKey } from './telc_b2_sprachbausteine.mjs';
import { convertTelcHoeren, validateTelcHoeren, telcHoerenKey } from './telc_b2_hoeren.mjs';
import { convertTelcSchreiben, validateTelcSchreiben, telcSchreibenKey } from './telc_b2_schreiben.mjs';
import { convertTelcSprechen, validateTelcSprechen, telcSprechenKey } from './telc_b2_sprechen.mjs';
import { convertTelcC1Lesen, validateTelcC1Lesen, telcC1LesenKey } from './telc_c1_lesen.mjs';
import { convertTelcC1Sprachbausteine, validateTelcC1Sprachbausteine, telcC1SprachbausteineKey } from './telc_c1_sprachbausteine.mjs';
import { convertTelcC1Hoeren, validateTelcC1Hoeren, telcC1HoerenKey } from './telc_c1_hoeren.mjs';
import { convertTelcC1Schreiben, validateTelcC1Schreiben, telcC1SchreibenKey } from './telc_c1_schreiben.mjs';
import { convertTelcC1Sprechen, validateTelcC1Sprechen, telcC1SprechenKey } from './telc_c1_sprechen.mjs';

// Free previews: is_free is the only source of truth in the database; this
// table is where it is set when content is uploaded. Free version: Exam 1
// Lesen, Hören and Schreiben (Sprechen needs a plan), for each level; telc
// B2 and C1 also the Sprachbausteine (one block with the Leseverstehen).
const FREE = {
  'goethe-b2-1-lesen': true, 'goethe-b2-1-hoeren': true, 'goethe-b2-1-schreiben': true,
  'goethe-c1-1-lesen': true, 'goethe-c1-1-hoeren': true, 'goethe-c1-1-schreiben': true,
  'telc-b2-1-lesen': true, 'telc-b2-1-sprachbausteine': true, 'telc-b2-1-hoeren': true, 'telc-b2-1-schreiben': true,
  'telc-c1-1-lesen': true, 'telc-c1-1-sprachbausteine': true, 'telc-c1-1-hoeren': true, 'telc-c1-1-schreiben': true,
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
// telc exams: a format of their own for every module.
const TELC = {
  b2: {
    lesen: { convert: convertTelcLesen, validate: validateTelcLesen, key: telcLesenKey },
    sprachbausteine: { convert: convertTelcSprachbausteine, validate: validateTelcSprachbausteine, key: telcSprachbausteineKey },
    hoeren: { convert: convertTelcHoeren, validate: validateTelcHoeren, key: telcHoerenKey },
    schreiben: { convert: convertTelcSchreiben, validate: validateTelcSchreiben, key: telcSchreibenKey },
    sprechen: { convert: convertTelcSprechen, validate: validateTelcSprechen, key: telcSprechenKey },
  },
  c1: {
    lesen: { convert: convertTelcC1Lesen, validate: validateTelcC1Lesen, key: telcC1LesenKey },
    sprachbausteine: { convert: convertTelcC1Sprachbausteine, validate: validateTelcC1Sprachbausteine, key: telcC1SprachbausteineKey },
    hoeren: { convert: convertTelcC1Hoeren, validate: validateTelcC1Hoeren, key: telcC1HoerenKey },
    schreiben: { convert: convertTelcC1Schreiben, validate: validateTelcC1Schreiben, key: telcC1SchreibenKey },
    sprechen: { convert: convertTelcC1Sprechen, validate: validateTelcC1Sprechen, key: telcC1SprechenKey },
  },
};
const converterOf = (level, module, provider = 'goethe') =>
  (provider === 'telc' ? TELC[level]?.[module] : BY_LEVEL[level]?.[module] ?? CONVERTERS[module]);
export const LEVELS = ['b2', 'c1'];
export const PROVIDER_LEVELS = { goethe: ['b2', 'c1'], telc: ['b2', 'c1'] };

/**
 * Provider, level, exam and module of a source file:
 * goethe-<level>-exam<n>-<module>.json or telc_<level>_exam<n>_<module>.json.
 */
export function fileInfo(file) {
  const name = String(file).split('/').pop();
  const m = /^(goethe|telc)[-_]([a-z0-9]+)[-_]exam(\d+)[-_]([a-z]+)\.json$/.exec(name);
  if (!m) return { provider: 'goethe', level: 'b2' };
  return { provider: m[1], level: m[2], exam: Number(m[3]), module: m[4] };
}

/** Level of a source file (default b2). */
export function levelOfFile(file) {
  return fileInfo(file).level;
}

/** The source with exam and module from the file name when it does not hold them (telc sources). */
export function withFileInfo(src, file) {
  const f = fileInfo(file);
  return { ...src, exam: src.exam ?? f.exam, module: src.module ?? f.module };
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

export function answerKeyOf(module, solutions, level = 'b2', provider = 'goethe') {
  return converterOf(level, module, provider)?.key(solutions) ?? '';
}

export function convertModule(src, name = '', { provider = 'goethe', level = 'b2', published = true, mediaPath, audioSeconds } = {}) {
  const levels = PROVIDER_LEVELS[provider] ?? [];
  if (!levels.includes(level)) return { errors: [`${name}: ${provider} level must be one of ${levels.join(', ') || '(none)'}`] };
  const c = converterOf(level, src.module, provider);
  if (!c) return { errors: [`${name}: module "${src.module}" has no converter yet`] };
  if (!Number.isInteger(src.exam) || src.exam < 1 || src.exam > 99) return { errors: [`${name}: exam must be 1–99`] };
  if (!isMediaFolder(mediaPath, provider, level)) return { errors: [`${name}: media folder must be ${provider}/${level}/<32+ random URL-safe chars>/`] };
  const meta = { provider, level, exam_number: src.exam, module: src.module,
    is_free: FREE[`${provider}-${level}-${src.exam}-${src.module}`] === true, published };
  const { content, solutions } = c.convert(src, { provider, level, mediaPath, commonPath: commonFolder(provider, level), audioSeconds });
  const errors = c.validate(src, { content, solutions });
  const bytes = Buffer.byteLength(JSON.stringify(content));
  return { meta, content, solutions, errors,
    summary: `${solutions.answers ? Object.keys(solutions.answers).length + ' items' : c.key(solutions)}, content ${Math.round(bytes / 1024)} KB, free=${meta.is_free}` };
}
