// node --test supabase/functions/web-submit/scoring.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreLesen, predicate, isOverdue, cleanAnswers, LESEN_TABLE } from './scoring.js';

// A made-up 30-item key (not a real exam).
const ids = Array.from({ length: 30 }, (_, i) => String(i + 1));
const key = Object.fromEntries(ids.map((id, i) => [id, 'abcd'[i % 4]]));
const teilOf = Object.fromEntries(ids.map((id) => [id, Number(id) <= 9 ? 1 : Number(id) <= 15 ? 2 : Number(id) <= 21 ? 3 : Number(id) <= 27 ? 4 : 5]));
const solutions = { answers: key, evidence: Object.fromEntries(ids.map((id) => [id, `Beleg ${id}`])), teilOf };
const withCorrect = (n) => Object.fromEntries(ids.map((id, i) => [id, i < n ? key[id] : 'x']));

test('30 correct -> 100, sehr gut, passed', () => {
  const r = scoreLesen({ answers: withCorrect(30), solutions });
  assert.equal(r.raw, 30); assert.equal(r.score, 100);
  assert.equal(r.criteria.predicate, 'sehr gut'); assert.equal(r.criteria.passed, true);
});
test('18 correct -> 60, ausreichend, passed', () => {
  const r = scoreLesen({ answers: withCorrect(18), solutions });
  assert.equal(r.score, 60); assert.equal(r.criteria.predicate, 'ausreichend'); assert.equal(r.criteria.passed, true);
});
test('17 correct -> 57, not passed', () => {
  const r = scoreLesen({ answers: withCorrect(17), solutions });
  assert.equal(r.score, 57); assert.equal(r.criteria.passed, false); assert.equal(r.criteria.predicate, 'nicht bestanden');
});
test('nothing answered -> 0', () => {
  const r = scoreLesen({ answers: {}, solutions });
  assert.equal(r.raw, 0); assert.equal(r.score, 0);
});
test('conversion table as specified', () => {
  const spec = { 30: 100, 29: 97, 28: 93, 27: 90, 26: 87, 25: 83, 24: 80, 23: 77, 22: 73, 21: 70, 20: 67, 19: 63,
    18: 60, 17: 57, 16: 53, 15: 50, 14: 47, 13: 43, 12: 40, 11: 37, 10: 33, 9: 30, 8: 27, 7: 23, 6: 20, 5: 17, 4: 13,
    3: 10, 2: 7, 1: 3, 0: 0 };
  for (const [raw, pts] of Object.entries(spec)) assert.equal(LESEN_TABLE[raw], pts, `raw ${raw}`);
});
test('predicate bands', () => {
  assert.deepEqual([100, 90, 89, 80, 79, 70, 69, 60, 59, 0].map(predicate),
    ['sehr gut', 'sehr gut', 'gut', 'gut', 'befriedigend', 'befriedigend', 'ausreichend', 'ausreichend', 'nicht bestanden', 'nicht bestanden']);
});
test('per-Teil counts; the result holds no right answers or evidence', () => {
  const r = scoreLesen({ answers: { 1: key[1], 10: key[10], 11: 'z' }, solutions });
  assert.deepEqual(r.criteria.parts.map((p) => `${p.teil}:${p.correct}/${p.total}`), ['1:1/9', '2:1/6', '3:0/6', '4:0/6', '5:0/3']);
  assert.deepEqual(Object.keys(r).sort(), ['answers', 'criteria', 'raw', 'score']);
  assert.deepEqual(r.answers, { 1: key[1], 10: key[10], 11: 'z' }); // the user's own answers only
  assert.ok(!/Beleg|correct"\s*:\s*"|evidence/.test(JSON.stringify(r)), JSON.stringify(r));
});
test('unknown ids and odd values are ignored', () => {
  assert.deepEqual(cleanAnswers({ 1: 'A', 2: 3, 99: 'a', 3: 'toolong', 4: '' }, ['1', '2', '3', '4']), { 1: 'a' });
  assert.deepEqual(cleanAnswers(['a'], ['1']), {});
  assert.deepEqual(cleanAnswers(null, ['1']), {});
});
test('time limit: 65 min + 2 min grace', () => {
  const start = new Date('2026-12-05T10:00:00Z');
  assert.equal(isOverdue(start, 65, new Date('2026-12-05T11:06:59Z')), false);
  assert.equal(isOverdue(start, 65, new Date('2026-12-05T11:07:01Z')), true);
});

// ---------------------------------------------------------------- free text (copied from the mobile app)
import { normalizeAnswer, normalizeZahl, akzeptiert, smartMatch, matchFreeText, freeTextIds, FREE_TEXT_MAX } from './scoring.js';

test('normalizeAnswer / normalizeZahl as goetheA1Normalize / goetheA1NormalizeZahl', () => {
  assert.equal(normalizeAnswer('  Berlin  Mitte. '), 'berlin mitte');
  assert.equal(normalizeAnswer('Ja!?'), 'ja');
  assert.equal(normalizeZahl('Drei Kinder'), '3 kinder');
  assert.equal(normalizeZahl('ein Kind'), '1 kind');
  assert.equal(normalizeZahl('zwölf'), '12');
  assert.equal(normalizeZahl('funf'), '5');
  assert.equal(normalizeZahl('dreizehn'), 'dreizehn', 'only 0–12, as in the mobile app');
});

test('akzeptiert: one of the accepted answers; number words; empty always wrong', () => {
  assert.equal(akzeptiert('drei', ['3']), true);
  assert.equal(akzeptiert('3', ['drei']), true);
  assert.equal(akzeptiert(' Bahnhof. ', ['bahnhof', 'Hauptbahnhof']), true);
  assert.equal(akzeptiert('Flughafen', ['bahnhof']), false);
  assert.equal(akzeptiert('', ['']), false);
  assert.equal(akzeptiert('   ', ['bahnhof']), false);
});

test('smartMatch as _smartMatch (telc A1/A2 gaps); empty answers are wrong (mobile counted them right)', () => {
  assert.equal(smartMatch('47 21 93', '472193'), true, 'phone number with spaces');
  assert.equal(smartMatch('12 €', '12 euro'), true);
  assert.equal(smartMatch('am Montag', 'Montag'), true, 'leading preposition');
  assert.equal(smartMatch('der Bahnhof', 'Bahnhof'), true);
  assert.equal(smartMatch('Hauptbahnhof', 'bahnhof'), true, 'one contains the other');
  assert.equal(smartMatch('Dienstag', 'Montag'), false);
  assert.equal(smartMatch('', 'Montag'), false);
  assert.equal(smartMatch('Montag', ''), false);
});

test('matchFreeText: goethe (default) = akzeptiert + phone numbers + €; telc = smartMatch', () => {
  assert.equal(matchFreeText('0171 23 45 67', ['0171234567']), true);
  assert.equal(matchFreeText('zehn Euro', ['10 €']), true);
  assert.equal(matchFreeText('Hauptbahnhof', ['bahnhof']), false, 'no containment in goethe mode');
  assert.equal(matchFreeText('Hauptbahnhof', { accept: ['bahnhof'], match: 'telc' }), true);
  assert.equal(matchFreeText('', ['']), false);
});

test('scoring with free-text items (C1-ready): kept as written, matched flexibly; keys unchanged', () => {
  const solutions = { answers: { 1: ['drei', '3'], 2: 'b', 3: { accept: ['0171234567'] } }, teilOf: { 1: 1, 2: 1, 3: 1 } };
  assert.deepEqual([...freeTextIds(solutions)].sort(), ['1', '3']);
  const r = scoreLesen({ answers: { 1: ' 3. ', 2: 'B', 3: '0171 234567' }, solutions });
  assert.equal(r.raw, 3);
  assert.deepEqual(r.answers, { 1: ' 3. ', 2: 'b', 3: '0171 234567' });
  const long = scoreLesen({ answers: { 1: 'x'.repeat(FREE_TEXT_MAX + 1), 2: 'toolong' }, solutions });
  assert.equal(long.raw, 0);
  assert.deepEqual(long.answers, {});
});

// ------------------------------------------------------------ telc Deutsch B2
import { telcB2Result, telcGrade } from './scoring.js';

// A made-up 20-item telc Leseverstehen key with the official weights.
const tIds = Array.from({ length: 20 }, (_, i) => String(i + 1));
const tSolutions = {
  answers: Object.fromEntries(tIds.map((id, i) => [id, i === 11 ? 'x' : 'abcdefghijkl'[i % 12]])),
  teilOf: Object.fromEntries(tIds.map((id) => [id, Number(id) <= 5 ? 1 : Number(id) <= 10 ? 2 : 3])),
  weights: Object.fromEntries(tIds.map((id) => [id, Number(id) <= 10 ? 5 : 2.5])),
  maxPoints: 75,
};

test('telc: weighted points per item (5 / 5 / 2.5), score = points out of 75, "x" counts as an answer', () => {
  const all = scoreLesen({ answers: tSolutions.answers, solutions: tSolutions });
  assert.equal(all.score, 75);
  assert.equal(all.criteria.maxPoints, 75);
  assert.equal(all.criteria.weighted, true);
  assert.equal(all.criteria.passMark, undefined);
  assert.deepEqual(all.criteria.parts.map((p) => [p.teil, p.points, p.maxPoints]), [[1, 25, 25], [2, 25, 25], [3, 25, 25]]);
  const some = scoreLesen({ answers: { 1: tSolutions.answers['1'], 12: 'x', 13: 'z' }, solutions: tSolutions });
  assert.equal(some.score, 7.5);
  assert.equal(some.raw, 2);
  assert.equal(JSON.stringify(some.criteria).includes('"answers"'), false);
});

test('telc B2 result: written ≥ 135 of 225 and oral ≥ 45 of 75, each; grade from the total', () => {
  const r = telcB2Result({ lesen: 60, sprachbausteine: 24, hoeren: 52.5, schreiben: 33, sprechen: 60 });
  assert.equal(r.written, 169.5);
  assert.equal(r.total, 229.5);
  assert.equal(r.passed, true);
  assert.equal(r.grade, 'befriedigend');
  assert.equal(r.complete, true);
  // Good written part but the oral part under 60 %: not passed.
  const oralFail = telcB2Result({ lesen: 75, sprachbausteine: 30, hoeren: 75, schreiben: 45, sprechen: 44.5 });
  assert.equal(oralFail.oralPassed, false);
  assert.equal(oralFail.grade, 'nicht bestanden');
  // Written under 135 even with a full oral part.
  const writtenFail = telcB2Result({ lesen: 45, sprachbausteine: 15, hoeren: 45, schreiben: 29.5, sprechen: 75 });
  assert.equal(writtenFail.written, 134.5);
  assert.equal(writtenFail.passed, false);
  assert.equal(telcB2Result({ lesen: 75 }).complete, false);
  assert.deepEqual([300, 270, 269.5, 240, 239.5, 210, 209.5, 180, 179.5].map(telcGrade),
    ['sehr gut', 'sehr gut', 'gut', 'gut', 'befriedigend', 'befriedigend', 'ausreichend', 'ausreichend', 'nicht bestanden']);
  // Points outside a module's range are clamped.
  assert.equal(telcB2Result({ lesen: 500, sprachbausteine: 30, hoeren: 75, schreiben: 45, sprechen: 75 }).total, 300);
});
