// Picks the converter for a source file and returns the database row.
import { convertLesen, validateLesen } from './lesen.mjs';

// Free previews: is_free is the only source of truth in the database; this
// table is where it is set when content is uploaded.
const FREE = { 'goethe-b2-1-lesen': true, 'goethe-b2-1-hoeren': true };

export function convertModule(src, name = '', { provider = 'goethe', level = 'b2', published = true } = {}) {
  if (src.module !== 'lesen') return { errors: [`${name}: module "${src.module}" has no converter yet`] };
  if (!Number.isInteger(src.exam) || src.exam < 1 || src.exam > 99) return { errors: [`${name}: exam must be 1–99`] };
  const meta = { provider, level, exam_number: src.exam, module: src.module,
    is_free: FREE[`${provider}-${level}-${src.exam}-${src.module}`] === true, published };
  const mediaPath = `${provider}/${level}/exam${src.exam}/`;
  const { content, solutions } = convertLesen(src, { provider, level, mediaPath });
  const errors = validateLesen(src, { content, solutions });
  const bytes = Buffer.byteLength(JSON.stringify(content));
  return { meta, content, solutions, errors,
    summary: `${Object.keys(solutions.answers).length} items, content ${Math.round(bytes / 1024)} KB, free=${meta.is_free}` };
}
