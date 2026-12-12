// telc Deutsch C1 Schreiben evaluation with a fake model (no real content).
//   node --test supabase/functions/web-evaluate/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTelcC1Schreiben, c1Result, c1Precheck, c1Combine, c1NeedsThird, validateC1Grader, chosenThema, C1_SYSTEM_PROMPT,
} from './telc_c1_schreiben.js';

const thema = (key) => ({
  key, textType: `Stellungnahme ${key}`, situation: `Situation ${key}: Soll man das tun?`,
  task: 'Führen Sie Argumente an, legen Sie Vor- und Nachteile dar und begründen Sie am Schluss Ihre eigene Position.',
  quotes: ['„Ja, unbedingt.“', '„Nein, auf keinen Fall.“'],
});
const content = {
  provider: 'telc', level: 'c1', module: 'schreiben', choice: true, themes: [thema('1'), thema('2')],
  parts: [{ teil: 1, kind: 'write_argument_choice', targetWords: 350, targetMode: 'ca', minWords: 175, maxWords: 800, maxChars: 6400 }],
};
const solutions = { expectations: { 1: ['e1', 'e2', 'e3'], 2: ['f1', 'f2', 'f3'] }, themaVerfehlt: { 1: ['Text über Erkältungen'], 2: ['Beschwerdebrief'] } };
const essay = (n) => Array.from({ length: n }, (_, i) => `wort${i}`).join(' ');
const grader = (over = {}) => ({
  inhalt: { argumente: 'angemessen', abwaegung: 'angemessen', position: 'angemessen' },
  themaVerfehlt: false, sprache: 'deutsch', aufgabe: 'A', korrektheit: 'B', repertoire: 'B', gestaltung: 'A',
  begruendung: { aufgabe: 'a', korrektheit: 'k', repertoire: 'r', gestaltung: 'g' },
  korrekturen: [{ original: 'wort1', korrigiert: 'Wort 1' }],
  ...over,
});
const fake = (answers) => {
  let n = 0;
  const fn = async (messages) => { fn.seen.push(messages); const a = answers[Math.min(n, answers.length - 1)]; n++; return { content: JSON.stringify(a), usage: null }; };
  fn.seen = [];
  return fn;
};

test('chosen theme: 1 or 2, 1 by default', () => {
  assert.equal(chosenThema(content, '2').key, '2');
  assert.equal(chosenThema(content, 'B').key, '1');
});

test('precheck: target 350, short under 263, under half under 175', () => {
  const p = content.parts[0];
  assert.equal(c1Precheck(p, thema('1'), essay(300)).short, false);
  assert.equal(c1Precheck(p, thema('1'), essay(250)).short, true);
  assert.equal(c1Precheck(p, thema('1'), essay(170)).underHalf, true);
});

test('result: 12/8/4/0 per criterion; Thema verfehlt all D; no position or short text: no A in Aufgabengerechtheit', () => {
  const pre = { short: false };
  assert.equal(c1Result(grader(), pre).total, 40);
  assert.equal(c1Result(grader({ themaVerfehlt: true }), pre).total, 0);
  assert.equal(c1Result(grader({ sprache: 'unsinnig' }), pre).zero, 'unsinnig');
  assert.equal(c1Result(grader({ inhalt: { argumente: 'angemessen', abwaegung: 'angemessen', position: 'fehlt' } }), pre).letters.aufgabe, 'B');
  assert.equal(c1Result(grader(), { short: true }).letters.aufgabe, 'B');
});

test('third grader and combining in half points', () => {
  const a = c1Result(grader(), { short: false });
  const b = c1Result(grader({ aufgabe: 'C', korrektheit: 'C', repertoire: 'C', gestaltung: 'C' }), { short: false });
  assert.equal(c1NeedsThird(a, b), true);
  assert.equal(c1NeedsThird(a, a), false);
  assert.equal(c1Combine([{ total: 40 }, { total: 36 }]).score, 38);
  assert.equal(c1Combine([{ total: 40 }, { total: 16 }, { total: 36 }]).score, 38);
});

test('grader schema: letters only, no numbers, known keys', () => {
  assert.deepEqual(validateC1Grader(grader()), []);
  assert.ok(validateC1Grader(grader({ aufgabe: 'E' })).length);
  assert.ok(validateC1Grader({ ...grader(), punkte: 12 }).length);
});

test('evaluate: two graders, the chosen theme in the prompt, the text between markers', async () => {
  const call = fake([grader(), grader({ korrektheit: 'A' })]);
  const r = await evaluateTelcC1Schreiben({ content, solutions, texts: { 1: essay(340) }, choice: '2', callModel: call });
  assert.equal(r.score, 42);
  assert.equal(r.criteria.task, '2');
  assert.equal(r.criteria.max, 48);
  assert.equal(call.seen.length, 2);
  assert.match(call.seen[0][1].content, /THEMA 2/);
  assert.match(call.seen[0][1].content, /<<<TEXT>>>/);
  assert.match(call.seen[0][0].content, /telc Deutsch C1/);
  assert.match(C1_SYSTEM_PROMPT, /KEINE Punkte/);
});

test('evaluate: a text under half the target is not graded (0, no model call)', async () => {
  const call = fake([grader()]);
  const r = await evaluateTelcC1Schreiben({ content, solutions, texts: { 1: essay(100) }, choice: '1', callModel: call });
  assert.equal(r.score, 0);
  assert.equal(r.criteria.zero, 'textumfang');
  assert.equal(call.seen.length, 0);
});
