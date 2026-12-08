// node --test supabase/functions/web-evaluate/schreiben.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countWords, copiedWords, truncateWords, erfuellungFromPoints, teilResult, zeroTeil, evaluationTotal,
  needsThird, combine, roundScore, validateGrader, precheck, POINTS, worse,
} from './schreiben.js';

test('official word count: white space, numbers and abbreviations are one word, dashes are not words', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('Ich wohne seit 2019 in Köln.'), 6);
  assert.equal(countWords('z. B. das usw. und d.h. so'), 7);
  assert.equal(countWords('Hallo – wie geht’s? …'), 3);
  assert.equal(countWords('Sehr geehrter Herr Brandt,\n\nich schreibe Ihnen'), 7);
  assert.equal(countWords('E-Mail-Adresse 10:30 Uhr 5 %'), 4);
});

test('copied task sequences of 6+ words are not counted', () => {
  const task = 'Sie schreiben einen Forumsbeitrag zum Thema privates Silvesterfeuerwerk. Nennen Sie Gründe, warum viele Menschen Feuerwerk lieben.';
  assert.equal(copiedWords('Ich finde Feuerwerk schön, aber laut.', task), 0);
  // 8 copied words in a row (punctuation and case ignored)
  assert.equal(copiedWords('nennen sie gründe warum viele menschen feuerwerk lieben: weil es schön ist', task), 8);
  // 5 in a row is allowed
  assert.equal(copiedWords('Ich nenne Gründe, warum viele Menschen gern feiern.', task), 0);
  assert.equal(copiedWords('Gründe warum viele Menschen Feuerwerk lieben', task), 6);
});

test('graders read at most 400 / 300 words', () => {
  const t = Array.from({ length: 450 }, (_, i) => `w${i}`).join(' ');
  const cut = truncateWords(t, 400);
  assert.equal(countWords(cut.text), 400);
  assert.equal(cut.truncated, true);
  assert.equal(truncateWords('kurz – ok', 300).truncated, false);
});

test('Erfüllung from the four Inhaltspunkte: 8 A, 6–7 B, 4–5 C, 1–3 D, 0 E', () => {
  const r = (s) => s.split(',');
  assert.equal(erfuellungFromPoints(r('angemessen,angemessen,angemessen,angemessen')), 'A');
  assert.equal(erfuellungFromPoints(r('angemessen,angemessen,angemessen,teilweise')), 'B');
  assert.equal(erfuellungFromPoints(r('angemessen,angemessen,angemessen,fehlt')), 'B');
  assert.equal(erfuellungFromPoints(r('angemessen,angemessen,fehlt,fehlt')), 'C');
  assert.equal(erfuellungFromPoints(r('angemessen,teilweise,teilweise,fehlt')), 'C');
  assert.equal(erfuellungFromPoints(r('teilweise,teilweise,fehlt,fehlt')), 'D');
  assert.equal(erfuellungFromPoints(r('teilweise,fehlt,fehlt,fehlt')), 'D');
  assert.equal(erfuellungFromPoints(r('fehlt,fehlt,fehlt,fehlt')), 'E');
});

const ai = (o = {}) => ({
  inhaltspunkte: ['angemessen', 'angemessen', 'angemessen', 'angemessen'].map((b) => ({ bewertung: b, zitat: 'x' })),
  register: 'A', themaVerfehlt: false, sprache: 'deutsch', kohaerenz: 'A', wortschatz: 'A', strukturen: 'A',
  begruendung: { erfuellung: 'gut', kohaerenz: 'gut', wortschatz: 'gut', strukturen: 'gut' },
  korrekturen: [{ original: 'a', korrigiert: 'b' }], ...o,
});

test('register: the worse of points and register letter counts', () => {
  assert.equal(teilResult(2, ai({ register: 'C' })).letters.erfuellung, 'C');
  assert.equal(teilResult(2, ai({ register: 'A', inhaltspunkte: ai().inhaltspunkte.map((p, i) => ({ ...p, bewertung: i ? 'angemessen' : 'teilweise' })) })).letters.erfuellung, 'B');
  assert.equal(worse('B', 'D'), 'D');
});

test('off-topic, mostly non-German or nonsense: Erfüllung E and the Teil is 0', () => {
  for (const o of [{ themaVerfehlt: true }, { sprache: 'überwiegend nicht deutsch' }, { sprache: 'unsinnig' }]) {
    const r = teilResult(1, ai(o));
    assert.equal(r.total, 0); assert.equal(r.letters.erfuellung, 'E'); assert.ok(r.zero);
  }
});

test('points table T1 (60) and T2 (40)', () => {
  assert.equal(teilResult(1, ai()).total, 60);
  assert.equal(teilResult(2, ai()).total, 40);
  assert.equal(POINTS[1].erfuellung.B, 10.5); assert.equal(POINTS[1].wortschatz.C, 8); assert.equal(POINTS[2].strukturen.D, 2.5);
  const mixed = teilResult(1, ai({ kohaerenz: 'B', wortschatz: 'C', strukturen: 'D' }));
  assert.equal(mixed.total, 14 + 10.5 + 8 + 4);
  assert.equal(zeroTeil(1, 'textumfang').total, 0);
});

test('average and rounding: .5 up, below down', () => {
  assert.equal(roundScore(59.5), 60); assert.equal(roundScore(59.49), 59); assert.equal(roundScore(72.25), 72);
  const e = (t1, t2) => [{ teil: 1, total: t1, letters: { erfuellung: 'B', kohaerenz: 'B', wortschatz: 'B', strukturen: 'B' } },
    { teil: 2, total: t2, letters: { erfuellung: 'B', kohaerenz: 'B', wortschatz: 'B', strukturen: 'B' } }];
  assert.equal(combine([e(45, 30), e(42, 27.5)]).score, 72); // 75 and 69.5 → 72.25
  assert.equal(evaluationTotal(e(45, 30)), 75);
});

test('Drittbewertung: pass/fail split with failing average, or two letters apart', () => {
  const L = (c) => ({ erfuellung: c, kohaerenz: c, wortschatz: c, strukturen: c });
  const ev = (total, l = 'B') => [{ teil: 1, total, letters: L(l) }, { teil: 2, total: 0, letters: L(l) }];
  assert.equal(needsThird(ev(62), ev(50)), true);   // avg 56 < 60
  assert.equal(needsThird(ev(66), ev(56)), false);  // avg 61
  assert.equal(needsThird(ev(70, 'B'), ev(70, 'D')), true); // 2 letters apart
  assert.equal(needsThird(ev(70, 'B'), ev(70, 'C')), false);
  // third + closest of the first two
  const r = combine([ev(62), ev(50), ev(58)]);
  assert.equal(r.score, 60); // (58 + 62) / 2
  assert.equal(r.shown, 2);
});

test('grader schema: letters only, four points, register A–D, no numbers', () => {
  assert.deepEqual(validateGrader({ teile: { 1: ai(), 2: ai() } }, [1, 2]), []);
  assert.ok(validateGrader({ teile: { 1: ai({ kohaerenz: 'F' }) } }, [1]).length);
  assert.ok(validateGrader({ teile: { 1: ai({ register: 'E' }) } }, [1]).length);
  assert.ok(validateGrader({ teile: { 1: ai({ inhaltspunkte: [] }) } }, [1]).length);
  assert.ok(validateGrader({ teile: { 1: ai({ punkte: 12 }) } }, [1]).length);
  assert.ok(validateGrader({ teile: { 1: ai() } }, [1, 2]).length);
  assert.ok(validateGrader({ teile: { 1: ai(), score: 70 } }, [1]).length);
  assert.ok(validateGrader(null, [1]).length);
  assert.ok(validateGrader({ teile: { 1: ai({ korrekturen: [1, 2, 3, 4].map(() => ({ original: 'a', korrigiert: 'b' })) }) } }, [1]).length);
});

test('precheck: counted words, 50 % rule, graded text', () => {
  const part = { teil: 2, situation: 'Schreiben Sie eine Nachricht an den zuständigen Verwalter, Herrn Brandt.', points: ['Bitten Sie um eine Versammlung aller Mieter.'], minWords: 50 };
  const short = precheck(part, 'Sehr geehrter Herr Brandt, ich bitte um eine Versammlung. Mit freundlichen Grüßen');
  assert.equal(short.underHalf, true);
  const copied = 'Schreiben Sie eine Nachricht an den zuständigen Verwalter Herrn Brandt ' + Array.from({ length: 45 }, () => 'Wort').join(' ');
  const r = precheck(part, copied);
  assert.equal(r.words, 55); assert.equal(r.copied, 10); assert.equal(r.counted, 45); assert.equal(r.underHalf, true);
});

// ---------------------------------------------------------------- safety caps
import { SCHREIBEN_LIMITS, capText, limitsFor } from '../_shared/schreiben_limits.js';

test('limits per level and Teil: official targets, 50 % rule, caps about 3× the target', () => {
  assert.deepEqual(limitsFor('b2', 1), { targetWords: 150, targetMode: 'min', minWords: 75, maxWords: 500, maxChars: 4000 });
  assert.deepEqual(limitsFor('b2', 2), { targetWords: 100, targetMode: 'ca', minWords: 50, maxWords: 350, maxChars: 2800 });
  assert.deepEqual([limitsFor('c1', 1).targetWords, limitsFor('c1', 1).maxWords], [230, 700]);
  assert.deepEqual([limitsFor('c1', 2).targetWords, limitsFor('c1', 2).maxWords], [120, 400]);
  for (const lv of Object.values(SCHREIBEN_LIMITS)) {
    for (const l of Object.values(lv)) {
      assert.equal(l.minWords, l.targetWords / 2);
      assert.ok(l.maxWords >= 3 * l.targetWords - 10 && l.maxChars >= 7 * l.maxWords, JSON.stringify(l));
    }
  }
  assert.equal(limitsFor('b2', 1, { maxWords: 9 }).maxWords, 9, 'content wins');
});

test('capText: words and characters, line breaks kept, nothing cut below the cap', () => {
  const text = 'Erstens: gut.\n\nZweitens – sehr gut!  Drittens';
  assert.deepEqual(capText(text, { maxWords: 10, maxChars: 4000 }), { text, cut: false });
  assert.deepEqual(capText(text, { maxWords: 3, maxChars: 4000 }), { text: 'Erstens: gut.\n\nZweitens', cut: true });
  assert.deepEqual(capText('abc def', { maxWords: 10, maxChars: 5 }), { text: 'abc d', cut: true });
  assert.deepEqual(capText('eins zwei –', { maxWords: 2, maxChars: 100 }), { text: 'eins zwei –', cut: false }, 'a dash is no word');
});

test('precheck: a pasted book is cut to the cap before any grader', () => {
  const part = { teil: 2, minWords: 50, situation: 'S', points: [] };
  const book = Array.from({ length: 5000 }, (_, i) => `Wort${i}`).join(' ');
  const r = precheck(part, book, 'b2');
  assert.equal(r.words, 350);
  assert.equal(r.truncated, true);
  assert.ok(r.graded.length <= 2800);
  assert.equal(countWords(r.graded), 350);
  const short = precheck(part, Array.from({ length: 49 }, () => 'wort').join(' '), 'b2');
  assert.equal(short.underHalf, true, 'under 50 words (half of ca. 100): 0 points');
});
