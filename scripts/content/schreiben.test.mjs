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
