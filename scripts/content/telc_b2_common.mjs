// telc Deutsch B2: what all five converters share (item numbers, weights,
// the Lesen + Sprachbausteine time block, checks).
//
// Item numbers and points (telc Deutsch B2, Übungstest format):
//   Leseverstehen       1–20  Teil 1 (1–5) and Teil 2 (6–10) 5 points each,
//                             Teil 3 (11–20) 2.5 points each         = 75
//   Sprachbausteine    21–40  1.5 points each                         = 30
//   Hörverstehen       41–60  Teil 1 (41–45) 5, Teil 2 (46–55) 2.5,
//                             Teil 3 (56–60) 5 points each           = 75
//   Schriftlicher Ausdruck    I/II/III × A–D (5/3/1/0) × 3            = 45
//   Written exam 225 (pass from 135); Mündliche Prüfung 75 (pass from 45);
//   total 300.
// Source and output never go into the repository.

/** Lesen and Sprachbausteine are one 90-minute block, one clock for both. */
export const TELC_B2_BLOCK = { minutes: 90, modules: ['lesen', 'sprachbausteine'] };

export const TELC_B2_WEIGHTS = {
  lesen: [{ items: [1, 5], points: 5 }, { items: [6, 10], points: 5 }, { items: [11, 20], points: 2.5 }],
  sprachbausteine: [{ items: [21, 30], points: 1.5 }, { items: [31, 40], points: 1.5 }],
  hoeren: [{ items: [41, 45], points: 5 }, { items: [46, 55], points: 2.5 }, { items: [56, 60], points: 5 }],
};
export const TELC_B2_MAX = { lesen: 75, sprachbausteine: 30, hoeren: 75, schreiben: 45, sprechen: 75 };
export const TELC_B2_PASS = { written: 135, writtenMax: 225, oral: 45, oralMax: 75, total: 300 };

/** { "1": 5, …, "20": 2.5 } for a module. */
export function weightsOf(module) {
  const out = {};
  for (const r of TELC_B2_WEIGHTS[module] ?? []) {
    for (let i = r.items[0]; i <= r.items[1]; i++) out[String(i)] = r.points;
  }
  return out;
}

/** "1" … "20" (item numbers from..to as strings). */
export const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
export const keyed = (obj) => Object.entries(obj ?? {}).map(([key, text]) => ({ key, text }));
export const paragraphs = (text) => String(text ?? '').split('\n\n');
export const words = (text) => (String(text ?? '').match(/\S+/g) || []).length;
export const letters = (from, to) => {
  const out = [];
  for (let c = from.charCodeAt(0); c <= to.charCodeAt(0); c++) out.push(String.fromCharCode(c));
  return out;
};

/** Paths of forbidden keys anywhere in a value. */
export function findForbidden(value, keys, path = '') {
  if (Array.isArray(value)) return value.flatMap((v, i) => findForbidden(v, keys, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      [...(keys.includes(k) ? [`${path}.${k}`] : []), ...findForbidden(v, keys, `${path}.${k}`)]);
  }
  return [];
}

/** Items of one Teil, with string ids. */
export const itemsOf = (teil) => (teil?.items ?? []).map((i) => ({ ...i, id: String(i.id) }));

/** Checks that a Teil holds exactly the items from..to, in order. */
export function checkRange(fail, label, items, from, to) {
  const got = items.map((i) => i.id).join(',');
  const want = range(from, to).join(',');
  if (got !== want) fail(`${label} must hold items ${from}–${to} in order, got ${got || 'none'}`);
}

/** Checks each [id] marker occurs exactly once and no other marker does. */
export function checkMarkers(fail, label, text, ids) {
  for (const id of ids) {
    const n = String(text ?? '').split(`[${id}]`).length - 1;
    if (n !== 1) fail(`${label}: marker [${id}] appears ${n} times in the text`);
  }
  const extra = [...String(text ?? '').matchAll(/\[(\d+)\]/g)].map((m) => m[1]).filter((x) => !ids.includes(x));
  if (extra.length) fail(`${label}: unexpected markers ${extra.join(',')}`);
}

/** The content of every telc module must not say "Beispiel" as an example item. */
export const hasExample = (content) => /"example"/.test(JSON.stringify(content));
