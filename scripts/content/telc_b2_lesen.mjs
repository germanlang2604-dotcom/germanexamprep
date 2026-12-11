// telc Deutsch B2 Leseverstehen: source JSON (telc_b2_examN_lesen.json, with
// answers) -> content (sent to users, no answers) + solutions (server only),
// with the checks that must pass before anything is uploaded.
//
// Three Teile, items 1–20, in one 90-minute block with the Sprachbausteine:
//   Teil 1  1–5    ten headings (a–j) for five texts; each heading at most once
//   Teil 2  6–10   two articles, multiple choice (a–c)
//   Teil 3 11–20   ten situations, twelve ads (a–l); each ad at most once,
//                  "x" when no ad fits
// No example is shown. Source and output never go into the repository.
import { MEDIA_BASE, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';
import {
  TELC_B2_BLOCK, TELC_B2_MAX, weightsOf, keyed, paragraphs, words, letters, findForbidden,
  itemsOf, checkRange, hasExample,
} from './telc_b2_common.mjs';

export const TELC_LESEN_PARTS = [
  { teil: 1, kind: 'match_headings', items: [1, 5] },
  { teil: 2, kind: 'mc_articles', items: [6, 10] },
  { teil: 3, kind: 'match_ads', items: [11, 20] },
];
/** Teil 3: the key for "no ad fits". */
export const NO_AD = 'x';
const FORBIDDEN = [...FORBIDDEN_CONTENT_KEYS, 'trap', 'lure', 'structure'];
const HEADINGS = letters('a', 'j');
const ADS = letters('a', 'l');

export function convertTelcLesen(src, { provider = 'telc', level = 'b2', mediaPath }) {
  const { teil1: t1, teil2: t2, teil3: t3 } = src;
  const i1 = itemsOf(t1), i2 = itemsOf(t2), i3 = itemsOf(t3);
  const content = {
    type: 'lesen', provider, level, exam: src.exam, module: 'lesen',
    durationMinutes: TELC_B2_BLOCK.minutes, block: { ...TELC_B2_BLOCK }, itemCount: 20,
    maxPoints: TELC_B2_MAX.lesen,
    mediaBase: MEDIA_BASE, mediaPath,
    parts: [
      {
        teil: 1, kind: 'match_headings', rubric: t1.rubric ?? '',
        headings: keyed(t1.headings),
        texts: (t1.texts ?? []).map((x) => ({ id: String(x.id), paragraphs: paragraphs(x.text) })),
        items: i1.map((i) => ({ id: i.id })),
      },
      {
        teil: 2, kind: 'mc_articles', rubric: t2.rubricText ?? '', rubricItems: t2.rubricItems ?? '',
        articles: (t2.articles ?? []).map((a) => ({ title: a.title ?? '', paragraphs: paragraphs(a.text) })),
        items: i2.map((i) => ({ id: i.id, stem: i.stem, options: keyed(i.options) })),
      },
      {
        teil: 3, kind: 'match_ads', rubric: t3.rubric ?? '',
        situations: (t3.situations ?? []).map((s) => ({ id: String(s.id), text: s.text })),
        ads: Object.entries(t3.infoTexts ?? {}).map(([key, a]) => ({ key, title: a.title ?? '', text: a.text ?? '', contact: a.contact ?? '' })),
        noneKey: NO_AD,
        items: i3.map((i) => ({ id: i.id })),
      },
    ],
  };
  const all = [...i1.map((i) => ({ ...i, teil: 1 })), ...i2.map((i) => ({ ...i, teil: 2 })), ...i3.map((i) => ({ ...i, teil: 3 }))];
  const solutions = {
    answers: Object.fromEntries(all.map((i) => [i.id, String(i.answer ?? '').toLowerCase()])),
    evidence: Object.fromEntries(all.map((i) => [i.id, i.evidence || i.lure || ''])),
    teilOf: Object.fromEntries(all.map((i) => [i.id, i.teil])),
    weights: weightsOf('lesen'),
    maxPoints: TELC_B2_MAX.lesen,
    wordCounts: {
      teil1: (t1.texts ?? []).reduce((n, x) => n + words(x.text), 0),
      teil2: (t2.articles ?? []).reduce((n, a) => n + words(a.text), 0),
      teil3: Object.values(t3.infoTexts ?? {}).reduce((n, a) => n + words(`${a.title} ${a.text} ${a.contact}`), 0),
    },
    media: [],
  };
  return { content, solutions };
}

/** Every problem found; an empty list means the module may be uploaded. */
export function validateTelcLesen(src, { content, solutions }) {
  const errors = [];
  const fail = (m) => errors.push(m);
  const { teil1: t1, teil2: t2, teil3: t3 } = src;
  if (!t1?.items || !t2?.items || !t3?.items) return ['teil1, teil2 and teil3 with items must all exist'];
  if (src.teil4) fail('telc B2 Leseverstehen has three Teile: teil4 is not expected');
  const tm = src.timing;
  if (tm && (Number(tm.blockMinutes) !== TELC_B2_BLOCK.minutes || JSON.stringify(tm.block) !== JSON.stringify(TELC_B2_BLOCK.modules))) {
    fail(`timing must be {blockMinutes: 90, block: [lesen, sprachbausteine]}`);
  }
  const i1 = itemsOf(t1), i2 = itemsOf(t2), i3 = itemsOf(t3);
  checkRange(fail, 'Teil 1', i1, 1, 5);
  checkRange(fail, 'Teil 2', i2, 6, 10);
  checkRange(fail, 'Teil 3', i3, 11, 20);
  const needEvidence = (teil, i, text) => {
    if (!i.evidence) fail(`Teil ${teil} item ${i.id}: evidence missing`);
    else if (!String(text ?? '').includes(i.evidence)) fail(`Teil ${teil} item ${i.id}: evidence not found word for word in its text`);
    alsoIn(`Teil ${teil} item ${i.id}`, i.evidenceAlso, text);
  };
  // Extra quotes (evidenceAlso, lureAlso): optional, but when given they must be word for word too.
  const alsoIn = (where, list, text) => {
    for (const q of Array.isArray(list) ? list : []) if (!String(text ?? '').includes(q)) fail(`${where}: "${String(q).slice(0, 40)}…" not found word for word`);
  };

  // Teil 1: headings a–j, five texts (one per item), each heading at most once.
  if (Object.keys(t1.headings ?? {}).join('') !== HEADINGS.join('')) fail(`Teil 1: headings must be a–j, got ${Object.keys(t1.headings ?? {}).join('')}`);
  const texts = Object.fromEntries((t1.texts ?? []).map((x) => [String(x.id), x.text]));
  if (Object.keys(texts).join(',') !== i1.map((i) => i.id).join(',')) fail('Teil 1: one text per item (texts[].id = item ids 1–5)');
  for (const i of i1) {
    if (!HEADINGS.includes(i.answer)) fail(`Teil 1 item ${i.id}: answer "${i.answer}" is not one of a–j`);
    needEvidence(1, i, texts[i.id]);
  }
  const a1 = i1.map((i) => i.answer);
  if (new Set(a1).size !== a1.length) fail('Teil 1: each heading may be used only once');
  const unused1 = HEADINGS.filter((k) => !a1.includes(k));
  // Distractor headings: the lure (and lureAlso) stand in the text named by lureText.
  for (const [k, d] of Object.entries(t1.distractors ?? {})) {
    const lt = texts[String(d?.lureText ?? '')];
    if (d?.lureText != null && lt == null) fail(`Teil 1 distractor ${k}: lureText "${d.lureText}" is not a text`);
    if (lt != null && d?.lure && !lt.includes(d.lure)) fail(`Teil 1 distractor ${k}: lure not found word for word in text ${d.lureText}`);
    if (lt != null) alsoIn(`Teil 1 distractor ${k}`, d?.lureAlso, lt);
  }
  if (t1.distractors && Object.keys(t1.distractors).sort().join('') !== unused1.join('')) {
    fail(`Teil 1: distractors ${Object.keys(t1.distractors).sort().join('')} do not match the unused headings ${unused1.join('')}`);
  }

  // Teil 2: two articles; a–c; evidence in one of the articles.
  if ((t2.articles ?? []).length !== 2) fail(`Teil 2: two articles needed, got ${(t2.articles ?? []).length}`);
  for (const a of t2.articles ?? []) if (!a.text?.trim()) fail('Teil 2: article text missing');
  const articles = (t2.articles ?? []).map((a) => a.text ?? '').join('\n\n');
  for (const i of i2) {
    if (Object.keys(i.options ?? {}).join('') !== 'abc') fail(`Teil 2 item ${i.id}: options must be a–c`);
    if (!['a', 'b', 'c'].includes(i.answer)) fail(`Teil 2 item ${i.id}: answer "${i.answer}" is not one of a–c`);
    if (!i.stem?.trim()) fail(`Teil 2 item ${i.id}: stem missing`);
    needEvidence(2, i, articles);
    for (const [k, d] of Object.entries(i.distractors ?? {})) {
      if (d?.lure && !articles.includes(d.lure)) fail(`Teil 2 item ${i.id} option ${k}: lure not found word for word in the articles`);
      alsoIn(`Teil 2 item ${i.id} option ${k}`, d?.lureAlso, articles);
    }
  }

  // Teil 3: situations 11–20, ads a–l, answer an ad or x, each ad at most once.
  const sit = (t3.situations ?? []).map((s) => String(s.id)).join(',');
  if (sit !== i3.map((i) => i.id).join(',')) fail('Teil 3: one situation per item (situations[].id = item ids 11–20)');
  const ads = t3.infoTexts ?? {};
  if (Object.keys(ads).join('') !== ADS.join('')) fail(`Teil 3: infoTexts must be a–l, got ${Object.keys(ads).join('')}`);
  for (const [k, a] of Object.entries(ads)) if (!a?.text?.trim()) fail(`Teil 3 ad ${k}: text missing`);
  for (const i of i3) {
    const adText = (k) => (ads[k] ? `${ads[k].title ?? ''}\n${ads[k].text ?? ''}\n${ads[k].contact ?? ''}` : '');
    for (const e of Array.isArray(i.eliminated) ? i.eliminated : []) {
      if (!ADS.includes(e.ad)) fail(`Teil 3 item ${i.id}: eliminated ad "${e.ad}" is not one of a–l`);
      else alsoIn(`Teil 3 item ${i.id} eliminated ${e.ad}`, e.quotes, adText(e.ad));
    }
    if (i.answer === NO_AD) {
      if (i.evidence) fail(`Teil 3 item ${i.id}: an "x" answer has no evidence (put the misleading ad in lure)`);
      if (!i.lure) fail(`Teil 3 item ${i.id}: an "x" answer needs a lure`);
      else if (!Object.values(ads).some((a) => `${a.title}\n${a.text}\n${a.contact}`.includes(i.lure))) fail(`Teil 3 item ${i.id}: lure not found word for word in an ad`);
      const lureAd = Object.keys(ads).find((k) => adText(k).includes(i.lure ?? '\u0000'));
      if (lureAd) alsoIn(`Teil 3 item ${i.id} lureAlso`, i.lureAlso, adText(lureAd));
      continue;
    }
    if (!ADS.includes(i.answer)) fail(`Teil 3 item ${i.id}: answer "${i.answer}" is not one of a–l or x`);
    const a = ads[i.answer];
    needEvidence(3, i, a ? `${a.title ?? ''}\n${a.text ?? ''}\n${a.contact ?? ''}` : '');
  }
  const a3 = i3.map((i) => i.answer).filter((a) => a !== NO_AD);
  if (new Set(a3).size !== a3.length) fail('Teil 3: each ad may be used only once');
  const xs = i3.length - a3.length;
  if (xs > 3) fail(`Teil 3: at most 3 situations without an ad ("x"), got ${xs}`);
  const unused3 = ADS.filter((k) => !a3.includes(k));
  if (Array.isArray(t3.unused) && [...t3.unused].sort().join('') !== unused3.join('')) {
    fail(`Teil 3: unused ${[...t3.unused].sort().join('')} does not match the ads no item uses (${unused3.join('')})`);
  }

  // Output: no answer data and no example in content; 20 weighted answers.
  for (const p of findForbidden(content, FORBIDDEN)) fail(`content contains forbidden key ${p}`);
  if (hasExample(content)) fail('content must not hold an example');
  if (Object.keys(solutions.answers).length !== 20) fail('solutions must have 20 answers');
  const sum = Object.values(solutions.weights).reduce((a, b) => a + b, 0);
  if (sum !== TELC_B2_MAX.lesen) fail(`weights must add up to ${TELC_B2_MAX.lesen}, got ${sum}`);
  for (const [id, a] of Object.entries(solutions.answers)) if (!/^[a-lx]$/.test(a)) fail(`answer ${id} must be one letter a–l or x, got "${a}"`);
  return errors;
}

/** Answer key in item order, grouped by Teil. */
export function telcLesenKey(solutions) {
  return TELC_LESEN_PARTS.map((p) => {
    let s = '';
    for (let i = p.items[0]; i <= p.items[1]; i++) s += solutions.answers[String(i)];
    return s;
  }).join(' ');
}
