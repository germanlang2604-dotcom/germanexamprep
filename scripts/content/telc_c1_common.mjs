// telc Deutsch C1: what all five converters share (item numbers, weights,
// the Lesen + Sprachbausteine time block with the pause after it, checks).
//
// Item numbers and points (telc Deutsch C1, Übungstest format):
//   Leseverstehen       1–24  Teil 1 (1–6), Teil 2 (7–12), Teil 3 (13–23)
//                             and the heading 24: 2 points each       = 48
//   Sprachbausteine    25–46  1 point each                            = 22
//   Hörverstehen       47–74  Teil 1 (47–54) 1, Teil 2 (55–64) 2,
//                             Teil 3 (65–74) notes 2/1/0             = 48
//   Schriftlicher Ausdruck    4 criteria × A–D (12/8/4/0)             = 48
//   Written exam 166 (pass from 99); Mündliche Prüfung 48 (pass from 29);
//   total 214 (pass from 128 and both parts).
// Source and output never go into the repository.
import { range } from './telc_b2_common.mjs';

/** Lesen and Sprachbausteine are one 90-minute block; a 20-minute pause follows. */
export const TELC_C1_BLOCK = { minutes: 90, modules: ['lesen', 'sprachbausteine'] };
// The source format still names the 20-minute pause after the block; the web
// exam has none (a module that ends leads straight to the next one).
export const TELC_C1_SOURCE_PAUSE = 20;

export const TELC_C1_WEIGHTS = {
  lesen: [{ items: [1, 6], points: 2 }, { items: [7, 12], points: 2 }, { items: [13, 23], points: 2 }, { items: [24, 24], points: 2 }],
  sprachbausteine: [{ items: [25, 46], points: 1 }],
  hoeren: [{ items: [47, 54], points: 1 }, { items: [55, 64], points: 2 }, { items: [65, 74], points: 2 }],
};
export const TELC_C1_MAX = { lesen: 48, sprachbausteine: 22, hoeren: 48, schreiben: 48, sprechen: 48 };
export const TELC_C1_PASS = { written: 99, writtenMax: 166, oral: 29, oralMax: 48, total: 128, totalMax: 214 };

/** { "1": 2, …, "24": 2 } for a module. */
export function c1WeightsOf(module) {
  const out = {};
  for (const r of TELC_C1_WEIGHTS[module] ?? []) {
    for (const id of range(r.items[0], r.items[1])) out[id] = r.points;
  }
  return out;
}

export const AGES = ['jung', 'mittel', 'älter'];

/**
 * An age as a voice group: "jung"/"mittel"/"älter" as they are; a number of
 * years (34, "34") as jung (under 35), mittel (35–54) or älter (55 and over),
 * as the C1 content format says.
 */
export function ageGroup(age) {
  if (AGES.includes(age)) return age;
  const n = Number(age);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 35 ? 'jung' : n < 55 ? 'mittel' : 'älter';
}

/**
 * Answer spread (format rule 11): in a lettered Teil no letter answers more
 * than half of the items, and the same answer at most twice in a row.
 */
export function checkSpread(fail, label, answers, { half = true, run = 2 } = {}) {
  const count = {};
  for (const a of answers) count[a] = (count[a] ?? 0) + 1;
  if (half) for (const [a, n] of Object.entries(count)) if (n > answers.length / 2) fail(`${label}: answer "${a}" is used ${n} of ${answers.length} times (at most half)`);
  let same = 1;
  for (let k = 1; k < answers.length; k++) {
    same = answers[k] === answers[k - 1] ? same + 1 : 1;
    if (same > run) { fail(`${label}: the same answer "${answers[k]}" more than ${run} times in a row`); break; }
  }
}

/** Keys of an object in order, as one string ("abcdefgh"). */
export const keysOf = (o) => Object.keys(o ?? {}).join('');
