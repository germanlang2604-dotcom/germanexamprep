// telc Deutsch B2 Schreiben evaluation with a fake model (no real content).
//   node --test supabase/functions/web-evaluate/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTelcSchreiben, telcResult, telcPrecheck, requiredPoints, pointsCap, telcCombine, telcNeedsThird, ownAspectAllowed,
  validateTelcGrader, TELC_SYSTEM_PROMPT, telcUserPrompt,
} from './telc_schreiben.js';

const task = (key) => ({
  key, type: key === 'A' ? 'Bitte um Informationen' : 'Beschwerde', intro: 'Sie haben eine Anzeige gelesen.',
  ad: { title: 'Sprachreise Malta', slogan: 'Lernen am Meer', body: 'Zwei Wochen Englischkurs mit Unterkunft', price: '990 €', email: 'info@example.org' },
  task: 'Schreiben Sie eine E-Mail an den Anbieter.', pointsRule: 'Wählen Sie dafür drei der vier Punkte aus.',
  points: ['Kursniveau', 'Unterkunft', 'Freizeitprogramm', 'Rabatt'], planning: 'Reihenfolge überlegen.', minWords: 150,
});
const content = {
  provider: 'telc', level: 'b2', module: 'schreiben', choice: true,
  tasks: [task('A'), task('B')],
  parts: [{ teil: 1, kind: 'write_letter_choice', targetWords: 150, targetMode: 'min', minWords: 150, maxWords: 500, maxChars: 4000 }],
};
const solutions = {
  expectations: { A: ['e1', 'e2', 'e3', 'e4'], B: ['b1', 'b2', 'b3', 'b4'] },
  situierungVerfehlt: { A: ['Brief an einen Freund'], B: ['Lob statt Beschwerde'] },
};
const letter = (n) => `Sehr geehrte Damen und Herren, ${Array.from({ length: n }, (_, i) => `wort${i}`).join(' ')} Mit freundlichen Grüßen`;
const grader = (over = {}) => ({
  leitpunkte: [{ bewertung: 'angemessen', zitat: 'a' }, { bewertung: 'angemessen', zitat: 'b' }, { bewertung: 'angemessen', zitat: 'c' }, { bewertung: 'fehlt', zitat: '' }],
  situierungVerfehlt: false, themaVerfehlt: false, sprache: 'deutsch',
  formalia: { betreff: true, anrede: true, schluss: true },
  I: 'A', II: 'B', III: 'B',
  begruendung: { I: 'gut', II: 'ordentlich', III: 'einige Fehler' },
  korrekturen: [{ original: 'wort1', korrigiert: 'Wort 1' }],
  ...over,
});
const fake = (answers) => {
  let n = 0;
  const seen = [];
  const fn = async (messages) => { seen.push(messages); const a = answers[Math.min(n, answers.length - 1)]; n++; return { content: JSON.stringify(a), usage: null }; };
  fn.seen = seen;
  return fn;
};

test('Leitpunkte: "drei der vier" -> 3, otherwise 4; the best ones cap I', () => {
  assert.equal(requiredPoints('Wählen Sie dafür drei der vier Punkte aus.'), 3);
  assert.equal(requiredPoints('Behandeln Sie alle vier Punkte.'), 4);
  assert.equal(pointsCap(['angemessen', 'angemessen', 'angemessen', 'fehlt'], 3), 'A');
  assert.equal(pointsCap(['angemessen', 'angemessen', 'angemessen', 'fehlt'], 4), 'B');
  assert.equal(pointsCap(['angemessen', 'teilweise', 'fehlt', 'fehlt'], 3), 'C');
  assert.equal(pointsCap(['fehlt', 'fehlt', 'teilweise', 'fehlt'], 3), 'D');
});

test('"zwei der Punkte und einen weiteren Aspekt": two Leitpunkte + an own aspect count like three', () => {
  const rule = 'Behandeln Sie darin entweder a) drei der folgenden Punkte oder b) zwei der folgenden Punkte und einen weiteren Aspekt Ihrer Wahl.';
  assert.equal(requiredPoints(rule), 3);
  assert.equal(ownAspectAllowed(rule), true);
  assert.equal(ownAspectAllowed('Wählen Sie dafür drei der vier Punkte aus.'), false);
  const two = ['angemessen', 'angemessen', 'fehlt', 'fehlt'];
  assert.equal(pointsCap(two, 3), 'B');
  assert.equal(pointsCap(two, 3, 'angemessen'), 'A');
  assert.equal(pointsCap(two, 3, 'fehlt'), 'B');
  const pre = { short: false };
  assert.equal(telcResult(grader({ leitpunkte: two.map((b) => ({ bewertung: b, zitat: '' })), eigenerAspekt: { bewertung: 'angemessen', zitat: 'x' } }), 3, pre, true).letters.I, 'A');
  assert.equal(telcResult(grader({ leitpunkte: two.map((b) => ({ bewertung: b, zitat: '' })), eigenerAspekt: { bewertung: 'angemessen', zitat: 'x' } }), 3, pre, false).letters.I, 'B');
  // Left out: counts as "fehlt" (see the test below); a wrong value is still refused.
  assert.match(validateTelcGrader(grader({ eigenerAspekt: { bewertung: 'ja' } }), true).join(), /eigenerAspekt/);
  assert.deepEqual(validateTelcGrader(grader({ eigenerAspekt: { bewertung: 'teilweise', zitat: 'y' } }), true), []);
});

test('letters to points: A 5, B 3, C 1, D 0, each × 3 (max 45)', () => {
  const pre = { short: false };
  const r = telcResult(grader({ I: 'A', II: 'A', III: 'A' }), 3, pre);
  assert.equal(r.total, 45);
  const r2 = telcResult(grader({ I: 'B', II: 'C', III: 'D' }), 3, pre);
  assert.deepEqual(r2.points, { I: 9, II: 3, III: 0 });
  assert.equal(r2.total, 12);
});

test('rules: Situierung verfehlt -> I = D; Thema verfehlt -> all D; no Betreff/Anrede/Schluss -> no A in II; under 150 words -> no A in I', () => {
  const pre = { short: false };
  assert.equal(telcResult(grader({ situierungVerfehlt: true }), 3, pre).letters.I, 'D');
  assert.deepEqual(telcResult(grader({ themaVerfehlt: true }), 3, pre).letters, { I: 'D', II: 'D', III: 'D' });
  assert.equal(telcResult(grader({ sprache: 'unsinnig' }), 3, pre).total, 0);
  assert.equal(telcResult(grader({ II: 'A', formalia: { betreff: false, anrede: true, schluss: true } }), 3, pre).letters.II, 'B');
  assert.equal(telcResult(grader({ II: 'A' }), 3, pre).letters.II, 'A');
  assert.equal(telcResult(grader({ I: 'A' }), 3, { short: true }).letters.I, 'B');
});

test('precheck: counted words without copies from the task; under half of 150 is not graded', () => {
  const p = telcPrecheck(content.parts[0], content.tasks[0], letter(160));
  assert.equal(p.short, false);
  assert.equal(p.task, 'A');
  const copy = telcPrecheck(content.parts[0], content.tasks[0], `${'Schreiben Sie eine E-Mail an den Anbieter. '.repeat(10)} ${letter(100)}`);
  assert.ok(copy.copied >= 60);
  assert.equal(copy.short, true);
  assert.equal(telcPrecheck(content.parts[0], content.tasks[0], letter(40)).underHalf, true);
});

test('combine: two evaluations averaged in half points; a third when they split or differ by 2 letters', () => {
  const e = (total, letters = { I: 'B', II: 'B', III: 'B' }) => ({ total, letters });
  assert.equal(telcCombine([e(33), e(30)]).score, 31.5);
  assert.equal(telcNeedsThird(e(30), e(24)), false); // average 27 passes
  assert.equal(telcNeedsThird(e(30), e(21)), true);
  assert.equal(telcNeedsThird(e(33, { I: 'A', II: 'B', III: 'B' }), e(33, { I: 'C', II: 'B', III: 'B' })), true);
  assert.equal(telcCombine([e(39), e(21), e(36)]).score, 37.5);
});

test('grader schema: letters only, formalia, four Leitpunkte; numbers refused', () => {
  assert.deepEqual(validateTelcGrader(grader()), []);
  assert.match(validateTelcGrader(grader({ I: 'E' })).join(), /I must be A–D/);
  assert.match(validateTelcGrader(grader({ formalia: { betreff: true } })).join(), /formalia/);
  assert.match(validateTelcGrader({ ...grader(), punkte: 12 }).join(), /unexpected keys|numbers/);
});

test('evaluation: the chosen task B is graded with its own expectations; score out of 45', async () => {
  const call = fake([grader({ I: 'A', II: 'A', III: 'B' })]);
  const r = await evaluateTelcSchreiben({ content, solutions, texts: { 1: letter(170) }, choice: 'B', callModel: call });
  assert.equal(r.score, 39);
  assert.equal(r.criteria.task, 'B');
  assert.equal(r.criteria.max, 45);
  assert.deepEqual(r.criteria.evaluations, [39, 39]);
  assert.equal(r.log.calls, 2);
  const prompt = call.seen[0][1].content;
  assert.match(prompt, /AUFGABE B – Beschwerde/);
  assert.match(prompt, /Erwartung: b1/);
  assert.match(prompt, /Lob statt Beschwerde/);
  assert.equal(prompt.includes('Erwartung: e1'), false);
  assert.match(TELC_SYSTEM_PROMPT, /telc Deutsch B2/);
  assert.equal(JSON.stringify(r.feedback).includes('b1'), false);
});

test('evaluation: a text under half the length scores 0 without asking a grader; a broken answer is repaired once', async () => {
  const none = fake([grader()]);
  const z = await evaluateTelcSchreiben({ content, solutions, texts: { 1: 'Zu kurz.' }, choice: 'A', callModel: none });
  assert.equal(z.score, 0);
  assert.equal(z.criteria.zero, 'textumfang');
  assert.equal(none.seen.length, 0);
  const repair = fake([{ I: 'A' }, grader(), grader()]);
  const r = await evaluateTelcSchreiben({ content, solutions, texts: { 1: letter(170) }, choice: 'A', callModel: repair });
  assert.equal(r.log.repairs.length >= 1, true);
  assert.equal(r.score, 33); // I A (cap A: 3 of 3 required), II B, III B = 15 + 9 + 9
});

test('user prompt holds the task, the Leitpunkte with expectations and the text between markers', () => {
  const pre = telcPrecheck(content.parts[0], content.tasks[0], letter(160));
  const p = telcUserPrompt(content.tasks[0], ['e1', 'e2', 'e3', 'e4'], ['Brief an einen Freund'], pre);
  assert.match(p, /<<<TEXT>>>[\s\S]*<<<ENDE_TEXT>>>/);
  assert.match(p, /drei der vier Punkte/);
});

test('own aspect allowed but left out by the model: counts as "fehlt", not as a broken answer', async () => {
  assert.deepEqual(validateTelcGrader(grader(), true), []);
  const g = grader();
  validateTelcGrader(g, true);
  assert.deepEqual(g.eigenerAspekt, { bewertung: 'fehlt', zitat: '' });
  assert.match(validateTelcGrader(grader({ eigenerAspekt: { bewertung: 'gut' } }), true).join(), /eigenerAspekt/);
  const own = { ...content, tasks: content.tasks.map((t) => ({ ...t, pointsRule: 'Behandeln Sie darin entweder a) drei der folgenden Punkte oder b) zwei der folgenden Punkte und einen weiteren Aspekt Ihrer Wahl.' })) };
  const call = fake([grader({ I: 'A', II: 'B', III: 'B' })]);
  const r = await evaluateTelcSchreiben({ content: own, solutions, texts: { 1: letter(170) }, choice: 'A', callModel: call });
  assert.equal(r.log.repairs.length, 0);
  assert.equal(r.criteria.ownAspect, 'fehlt');
  assert.equal(r.score, 33);
  assert.match(TELC_SYSTEM_PROMPT, /gibst du "eigenerAspekt" immer an/);
});
