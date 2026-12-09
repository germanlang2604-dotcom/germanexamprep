// Schreiben converter tests on a made-up exam (no real content in the repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertSchreiben, validateSchreiben } from './schreiben.mjs';

const mediaPath = 'goethe/b2/' + 'Z'.repeat(32) + '/';
const source = () => ({
  exam: 7, module: 'schreiben',
  teil1: { situation: 'Forum.', points: ['p1', 'p2', 'p3', 'p4'], expectations: ['e1', 'e2', 'e3', 'e4'] },
  teil2: { situation: 'Nachricht.', points: ['q1', 'q2', 'q3', 'q4'], expectations: ['f1', 'f2', 'f3', 'f4'],
    recipient: 'Frau X', register: 'formell' },
});
const run = (s) => { const o = convertSchreiben(s, { mediaPath, commonPath: 'goethe/b2/common/' }); return { ...o, errors: validateSchreiben(s, o) }; };

test('no picture needed: a source without imageBrief is valid and content names no image', () => {
  const { content, solutions, errors } = run(source());
  assert.deepEqual(errors, []);
  assert.equal(content.parts[0].image, undefined);
  assert.deepEqual(solutions.media, []);
});

test('B2 targets and safety caps per Teil (mindestens 150 / ca. 100 words; caps about 3×)', () => {
  const { content } = run(source());
  assert.deepEqual(content.parts.map((p) => [p.targetWords, p.targetMode, p.minWords, p.maxWords, p.maxChars]),
    [[150, 'min', 75, 500, 4000], [100, 'ca', 50, 350, 2800]]);
});

test('an old imageBrief in the source is ignored', () => {
  const s = source(); s.teil1.imageBrief = 'Bild';
  const { content, errors } = run(s);
  assert.deepEqual(errors, []);
  assert.ok(!JSON.stringify(content).includes('Bild'));
});

test('C1: ca. 230 / ca. 120 words, caps 700/5600 and 400/3200; title, question and "halbformell"', () => {
  const s = source();
  Object.assign(s.teil1, { title: 'Für immer?', question: 'Was meinen Sie?', targetWords: 230 });
  Object.assign(s.teil2, { register: 'halbformell', targetWords: 120 });
  const o = convertSchreiben(s, { level: 'c1', mediaPath: 'goethe/c1/' + 'Z'.repeat(32) + '/', commonPath: 'goethe/c1/common/' });
  assert.deepEqual(validateSchreiben(s, o), []);
  assert.deepEqual(o.content.parts.map((p) => [p.targetWords, p.targetMode, p.minWords, p.maxWords, p.maxChars]),
    [[230, 'ca', 115, 700, 5600], [120, 'ca', 60, 400, 3200]]);
  assert.equal(o.content.parts[0].title, 'Für immer?');
  assert.equal(o.content.parts[0].question, 'Was meinen Sie?');
  assert.equal(o.content.parts[1].register, 'halbformell');
});

test('B2 does not accept "halbformell"; a targetWords that differs from the table is an error', () => {
  const s = source(); s.teil2.register = 'halbformell';
  assert.match(run(s).errors.join(), /register/);
  const c = source(); c.teil1.targetWords = 200;
  const o = convertSchreiben(c, { level: 'c1', mediaPath: 'goethe/c1/' + 'Z'.repeat(32) + '/', commonPath: 'x' });
  assert.match(validateSchreiben(c, o).join(), /targetWords 200/);
});
