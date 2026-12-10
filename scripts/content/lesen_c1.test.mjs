// Goethe C1 Lesen converter tests on a made-up exam (no real content in the repo).
//   node --test scripts/content/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertLesenC1, validateLesenC1, answerKeyC1 } from './lesen_c1.mjs';
import { convertModule } from './modules.mjs';

const mediaPath = 'goethe/c1/' + 'Z'.repeat(32) + '/';
const opts = (n) => Object.fromEntries('abcd'.slice(0, n).split('').map((k) => [k, `Wort ${k}`]));

export function sourceC1() {
  const t1Gaps = ['0', ...Array.from({ length: 8 }, (_, i) => String(i + 1))];
  const t3Gaps = ['0', ...Array.from({ length: 8 }, (_, i) => String(16 + i))];
  const t3Answers = 'dgfjeaic'.split('');
  const t4Answers = ['a', '0', 'c', '0', 'a', 'c', 'b'];
  const texts = ['a', 'b', 'c'].map((k) => ({ key: k, name: `Name ${k}`, role: `Rolle ${k}`, text: `Text ${k} eins. Text ${k} zwei.` }));
  return {
    exam: 7, module: 'lesen',
    teil1: { situation: 'Situation 1. Wählen Sie.', rubric: 'RUBRIK', title: 'Titel 1', lead: 'Lead 1',
      text: t1Gaps.map((g) => `Satz mit [${g}] Lücke.`).join(' ') + '\n\nEnde.',
      example: { id: '0', options: opts(4), answer: 'b', evidence: 'Satz mit [0] Lücke.' },
      items: t1Gaps.slice(1).map((g, i) => ({ id: g, options: opts(4), answer: 'abcd'[i % 4], evidence: `Satz mit [${g}] Lücke.`, trap: 't' })) },
    teil2: { situation: 'Situation 2.', overline: 'NATUR', title: 'Titel 2', text: 'Absatz eins.\n\nAbsatz zwei.',
      items: Array.from({ length: 7 }, (_, i) => ({ id: String(9 + i), stem: `Frage ${i}`, options: { a: 'A', b: 'B', c: 'C' },
        answer: 'abc'[i % 3], evidence: i % 2 ? 'Absatz zwei.' : 'Absatz eins.', trap: 't' })) },
    teil3: { situation: 'Situation 3.', title: 'Titel 3', text: t3Gaps.map((g) => `Vor ${g}. [${g}] Nach ${g}.`).join('\n\n'),
      sentences: Object.fromEntries(['0', ...'abcdefghij'].map((k) => [k, `Satz ${k}.`])),
      example: { id: '0', answer: '0', evidence: 'Vor 0. [0] Nach 0.' },
      items: t3Answers.map((a, i) => ({ id: String(16 + i), answer: a, evidence: `Vor ${16 + i}. [${16 + i}] Nach ${16 + i}.` })),
      distractors: ['b', 'h'] },
    teil4: { situation: 'Situation 4. Markieren Sie 0.', overline: 'FORUM', title: 'Titel 4', texts,
      example: { id: '0', statement: 'Beispiel.', answer: 'b', evidence: 'Text b eins.' },
      items: t4Answers.map((a, i) => ({ id: String(24 + i), statement: `Aussage ${i}.`, answer: a,
        evidence: a === '0' ? '' : `Text ${a} zwei.`, ...(a === '0' ? { lure: 'Text a eins.' } : {}) })) },
  };
}
const run = (src) => {
  const out = convertLesenC1(src, { mediaPath });
  return { ...out, errors: validateLesenC1(src, out) };
};

test('a valid C1 source converts: four Teile, 30 items, no example shown (Teil 1/3 gap 0 filled as text)', () => {
  const { content, solutions, errors } = run(sourceC1());
  assert.deepEqual(errors, []);
  assert.deepEqual(content.parts.map((p) => p.kind), ['gap_options', 'mc_article', 'gap_sentences', 'match_persons']);
  assert.equal(content.durationMinutes, 65);
  assert.deepEqual(content.parts.map((p) => p.recommendedMinutes), [10, 20, 20, 15]); // Goethe C1 Modellsatz
  assert.equal(content.level, 'c1');
  assert.equal(JSON.stringify(content).includes('"example"'), false);
  // Teil 1: gap 0 holds the example's word (b) as plain text, gaps 1–8 remain.
  assert.equal(content.parts[0].paragraphs[0][0].text, 'Satz mit Wort b Lücke. Satz mit ');
  assert.deepEqual(content.parts[0].paragraphs.flat().filter((x) => x.gap).map((x) => x.gap), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.equal(content.parts[0].items[0].options.length, 4);
  assert.equal(content.parts[0].overline, 'RUBRIK');
  // Teil 3: the example sentence stands in the text, not among the choices.
  assert.deepEqual(content.parts[2].sentences.map((s) => s.key).join(''), 'abcdefghij');
  assert.equal(content.parts[2].paragraphs[0].map((x) => x.text ?? `[${x.gap}]`).join(''), 'Vor 0. Satz 0. Nach 0.');
  assert.equal(content.parts[3].nobodyKey, '0');
  assert.equal(content.parts[3].persons[0].role, 'Rolle a');
  assert.equal(Object.keys(solutions.answers).length, 30);
  assert.equal(solutions.evidence['25'], 'Text a eins.');
  assert.equal(answerKeyC1(solutions), 'abcdabcd abcabca dgfjeaic a0c0acb');
});

test('scoring stays at 30 items (examples are never scored)', () => {
  const { solutions } = run(sourceC1());
  assert.equal(Object.keys(solutions.answers).length, 30);
  assert.equal(solutions.answers['0'], undefined);
});

test('content holds no answers or evidence keys', () => {
  const { content } = run(sourceC1());
  const cj = JSON.stringify(content);
  for (const k of ['"answer"', '"answers"', '"evidence"', '"distractors"', '"trap"', '"lure"']) assert.ok(!cj.includes(k), k);
  assert.ok(!/\[\d+\]/.test(JSON.stringify(content.parts[0].paragraphs)));
});

test('wrong item ranges, answers, evidence and markers are found', () => {
  const s = sourceC1();
  s.teil1.items[0].answer = 'e';
  s.teil2.items[0].evidence = 'nicht im Text';
  s.teil3.items[1].answer = s.teil3.items[0].answer; // used twice
  s.teil3.text = s.teil3.text.replace('[18]', '');
  s.teil4.items[0].answer = '0'; // three "0"
  const e = run(s).errors.join('\n');
  assert.match(e, /Teil 1 item 1: answer "e"/);
  assert.match(e, /Teil 2 item 9: evidence not found/);
  assert.match(e, /Teil 3: each sentence may be used only once/);
  assert.match(e, /marker \[18\] appears 0 times/);
  assert.match(e, /exactly 2 statements must be "0"/);
});

test('a missing example and wrong option keys are found', () => {
  const s = sourceC1();
  delete s.teil1.example;
  s.teil2.items[0].options = { a: 'A', b: 'B' };
  s.teil4.texts.pop();
  const e = run(s).errors.join('\n');
  assert.match(e, /Teil 1: example 0 missing/);
  assert.match(e, /Teil 2 item 9: options must be a–c/);
  assert.match(e, /Teil 4: texts must be a, b, c/);
});

test('convertModule picks the C1 converter by level; the B2 converter rejects a C1 source', () => {
  const ok = convertModule(sourceC1(), 'x', { level: 'c1', mediaPath });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.meta.level, 'c1');
  assert.equal(ok.meta.is_free, false); // exam 7
  const first = convertModule({ ...sourceC1(), exam: 1 }, 'x', { level: 'c1', mediaPath });
  assert.equal(first.meta.is_free, true);
  assert.throws(() => convertModule(sourceC1(), 'x', { level: 'b2', mediaPath: 'goethe/b2/' + 'Z'.repeat(32) + '/' }));
  assert.match(convertModule(sourceC1(), 'x', { level: 'a1', mediaPath }).errors.join(), /level must be/);
});
