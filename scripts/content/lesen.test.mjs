// Converter tests on a made-up exam (no real exam content in the repo).
//   node --test scripts/content/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertLesen, validateLesen, gapParagraphs, answerKey, FORBIDDEN_CONTENT_KEYS } from './lesen.mjs';
import { convertModule, newMediaFolder, isMediaFolder } from './modules.mjs';

const letters = (n) => 'abcdefgh'.slice(0, n).split('');
const say = (k, n) => `Satz ${k}${n} steht hier.`;

function source() {
  const persons = letters(4).map((k) => ({
    key: k, name: `Person ${k}`, gender: 'f', age: 'jung', imageBrief: 'brief',
    text: [1, 2, 3].map((n) => say(k, n)).join(' '),
  }));
  const t1Answers = 'abcdabcda'.split('');
  const t2Answers = 'abcdeh'.split('');
  const t2Text = 'Einleitung.\n\n' + [10, 11, 12, 13, 14, 15].map((id) => `Vor ${id}. [${id}] Nach ${id}.`).join('\n\n');
  const t3Answers = 'abcabc'.split('');
  const opinions = letters(7).map((k) => ({ key: k, text: `Meinung ${k} lautet so.`, signature: `Name ${k}` }));
  const t4Answers = 'abcdeg'.split('');
  return {
    exam: 7, module: 'lesen',
    teil1: { situation: 'Situation 1.', persons,
      items: t1Answers.map((a, i) => ({ id: String(i + 1), statement: `Aussage ${i + 1}?`, answer: a, evidence: say(a, 2) })) },
    teil2: { situation: 'Situation 2.', title: 'Titel', lead: 'Lead', imageBrief: 'x', text: t2Text,
      sentences: Object.fromEntries(letters(8).map((k) => [k, `Satz ${k}.`])),
      items: t2Answers.map((a, i) => ({ id: String(10 + i), answer: a, evidence: `Vor ${10 + i}. [${10 + i}] Nach ${10 + i}.` })),
      distractors: ['f', 'g'] },
    teil3: { situation: 'Situation 3.', title: 'T3', lead: 'L3', text: 'Absatz eins.\n\nAbsatz zwei.',
      items: t3Answers.map((a, i) => ({ id: String(16 + i), stem: `Frage ${i}`,
        options: { a: 'A', b: 'B', c: 'C' }, answer: a, evidence: i % 2 ? 'Absatz zwei.' : 'Absatz eins.' })) },
    teil4: { situation: 'Situation 4.', opinions,
      items: t4Answers.map((a, i) => ({ id: String(22 + i), heading: `Überschrift ${i}`, answer: a, evidence: `Meinung ${a} lautet so.` })),
      unused: 'f' },
    teil5: { situation: 'Situation 5.', documentTitle: 'Bedingungen',
      headings: Object.fromEntries(letters(7).map((k) => [k, `Kapitel ${k}`])),
      items: ['a', 'c', 'e'].map((a, i) => ({ id: String(28 + i), section: `§ ${28 + i}`, text: `Regel ${i}.\nZeile zwei.`, answer: a, evidence: `Regel ${i}.` })),
      unused: ['b', 'd', 'f', 'g'] },
  };
}
const run = (src) => {
  const out = convertLesen(src, { mediaPath: 'goethe/b2/exam7/' });
  return { ...out, errors: validateLesen(src, out) };
};

test('a valid source converts without errors', () => {
  const { content, solutions, errors } = run(source());
  assert.deepEqual(errors, []);
  assert.equal(content.parts.length, 5);
  assert.equal(content.durationMinutes, 65);
  assert.equal(content.mediaBase, 'https://media.germanexamprep.org/audios/');
  assert.equal(content.mediaPath, 'goethe/b2/exam7/');
  assert.deepEqual(content.parts.map((p) => p.recommendedMinutes), [18, 12, 12, 12, 6]);
  assert.equal(content.parts[0].task, 'Zu welcher Person passen die Aussagen? Die Personen können mehrmals gewählt werden.');
  assert.deepEqual(Object.keys(content.parts[0].persons[2]), ['key', 'name', 'text']);
  // Goethe B2 uses no pictures: briefs in the source are ignored, content names no image file.
  assert.ok(!/"image|\.jpg"/.test(JSON.stringify(content)) && !JSON.stringify(solutions).includes('.jpg'));
  assert.deepEqual(content.parts[1].sentences[0], { key: 'a', text: 'Satz a.' });
  assert.equal(answerKey(solutions), 'abcdabcda abcdeh abcabc abcdeg ace');
  assert.equal(solutions.teilOf['22'], 4);
  assert.deepEqual(solutions.media, []);
});

test('content carries no answer data anywhere', () => {
  const { content } = run(source());
  const json = JSON.stringify(content);
  for (const k of FORBIDDEN_CONTENT_KEYS) assert.ok(!json.includes(`"${k}"`), k);
  assert.ok(!json.includes('brief'));
});

test('gap markers become gap segments', () => {
  assert.deepEqual(gapParagraphs('A. [10] B.\n\nC [11]'), [
    [{ text: 'A. ' }, { gap: '10' }, { text: ' B.' }],
    [{ text: 'C ' }, { gap: '11' }],
  ]);
});

const broken = {
  'answer outside the options': (s) => { s.teil3.items[0].answer = 'd'; },
  'evidence not in the text': (s) => { s.teil1.items[0].evidence = 'Steht nirgends.'; },
  'evidence in another person': (s) => { s.teil1.items[0].evidence = say('b', 2); },
  'missing item 17': (s) => { s.teil3.items.splice(1, 1); },
  'Teil 2 sentence used twice': (s) => { s.teil2.items[1].answer = 'a'; },
  'Teil 2 marker missing': (s) => { s.teil2.text = s.teil2.text.replace('[12]', ''); },
  'Teil 4 opinion used twice': (s) => { s.teil4.items[1].answer = 'a'; s.teil4.items[1].evidence = 'Meinung a lautet so.'; },
  'Teil 4 unused mismatch': (s) => { s.teil4.unused = 'b'; },
  'Teil 5 heading used twice': (s) => { s.teil5.items[1].answer = 'a'; },
  'Teil 5 unused mismatch': (s) => { s.teil5.unused = ['a', 'b', 'd', 'f']; },
};
for (const [name, mutate] of Object.entries(broken)) {
  test(`refuses: ${name}`, () => {
    const s = source(); mutate(s);
    assert.notDeepEqual(run(s).errors, [], name);
  });
}

test('module table: exam 1 lesen is free, others not; unknown modules refused', () => {
  const s1 = source(); s1.exam = 1;
  const mediaPath = newMediaFolder('goethe', 'b2');
  assert.equal(convertModule(s1, '', { mediaPath }).meta.is_free, true);
  assert.equal(convertModule(source(), '', { mediaPath }).meta.is_free, false);
  assert.match(convertModule({ ...source(), module: 'unknown' }, '', { mediaPath }).errors[0], /no converter/);
});

test('media folder: random, URL-safe, 32+ characters, no exam number', () => {
  const a = newMediaFolder('goethe', 'b2'), b = newMediaFolder('goethe', 'b2');
  assert.notEqual(a, b);
  assert.match(a, /^goethe\/b2\/[A-Za-z0-9_-]{32}\/$/);
  assert.ok(isMediaFolder(a, 'goethe', 'b2'));
  for (const bad of ['goethe/b2/exam1/', 'goethe/b2/', 'telc/b2/' + 'x'.repeat(32) + '/', undefined]) {
    assert.equal(isMediaFolder(bad, 'goethe', 'b2'), false, String(bad));
  }
  assert.match(convertModule(source(), '', { mediaPath: 'goethe/b2/exam7/' }).errors[0], /media folder/);
});
