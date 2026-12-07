// Hören converter tests on a made-up exam (no real exam content in the repo).
//   node --test scripts/content/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertHoeren, validateHoeren, hoerenAnswerKey, HOEREN_PARTS, FORBIDDEN_HOEREN_KEYS } from './hoeren.mjs';
import { convertModule, newMediaFolder } from './modules.mjs';

const mediaPath = 'goethe/b2/' + 'Q'.repeat(32) + '/';
const voice = (label) => ({ label, gender: 'f', age: 'mittel' });
const abc = { a: 'Antwort A', b: 'Antwort B', c: 'Antwort C' };

function source() {
  const texts = [1, 2, 3, 4, 5].map((n) => ({
    id: String(n), kind: 'Dialog', speakers: [voice('F'), voice('M')],
    transcript: [{ speaker: 'F', text: `Erster Satz ${n}.` }, { speaker: 'M', text: `Zweiter Satz ${n}. Noch etwas.` }],
    items: [
      { id: String(2 * n - 1), kind: 'rf', statement: `Aussage ${n}`, answer: n % 2 ? 'richtig' : 'falsch', evidence: `Erster Satz ${n}.` },
      { id: String(2 * n), kind: 'mc', stem: `Frage ${n}`, options: abc, answer: 'b', evidence: `Zweiter Satz ${n}.` },
    ],
  }));
  const mcTeil = (from, n, line) => ({
    situation: `Situation ${from}.`, sfx: 'Geräusch', speakers: [voice('Moderator'), voice('Gast')],
    transcript: [{ speaker: 'Moderator', text: line }, { speaker: 'Gast', text: 'Antwort des Gastes.' }],
    items: Array.from({ length: n }, (_, i) => ({ id: String(from + i), stem: `Frage ${from + i}`, options: abc, answer: 'abc'[i % 3], evidence: line })),
  });
  return {
    exam: 7, module: 'hoeren',
    teil1: { texts },
    teil2: mcTeil(11, 6, 'Das Interview beginnt hier.'),
    teil3: {
      situation: 'Gespräch über etwas.',
      speakers: ['a', 'b', 'c'].map((key) => ({ key, label: `Person ${key}`, role: key === 'a' ? '' : 'Gast', gender: 'm', age: 'jung', imageBrief: 'Bild' })),
      transcript: [
        { speaker: 'a', text: 'Ich moderiere heute.' },
        { speaker: 'b', text: 'Ich sage etwas Wichtiges.' },
        { speaker: 'c', text: 'Ich widerspreche.' },
      ],
      items: ['a', 'b', 'c', 'c', 'a', 'b'].map((a, i) => ({ id: String(17 + i), statement: `Er/Sie ${i}.`, answer: a,
        evidence: { a: 'Ich moderiere heute.', b: 'Ich sage etwas Wichtiges.', c: 'Ich widerspreche.' }[a] })),
    },
    teil4: mcTeil(23, 8, 'Der Vortrag beginnt hier.'),
  };
}
const run = (s) => {
  const out = convertHoeren(s, { mediaPath, commonPath: 'goethe/b2/common/' });
  return { ...out, errors: validateHoeren(s, out) };
};

test('valid source converts without errors; one recording per Teil, no app timing', () => {
  const { content, errors } = run(source());
  assert.deepEqual(errors, []);
  assert.equal(content.type, 'hoeren');
  assert.equal(content.itemCount, 30);
  assert.equal(content.checkSec, undefined);
  assert.equal(content.durationMinutes, 40);
  assert.deepEqual(content.parts.map((p) => [p.kind, p.plays]),
    [['listen_rf_mc', 1], ['listen_mc', 2], ['listen_who', 1], ['listen_mc', 2]]);
  for (const p of content.parts) {
    assert.equal(p.readSec, undefined);
    assert.equal(p.betweenSec, undefined);
  }
  assert.equal(content.mediaPath, mediaPath);
  assert.equal(content.commonPath, 'goethe/b2/common/');
  assert.equal(content.signal, undefined, 'the signal is inside the recordings');
  // The official timing stays in the module for the production script.
  assert.deepEqual(HOEREN_PARTS.map((p) => [p.readSec, p.plays, p.betweenSec]), [[15, 1, 0], [90, 2, 15], [60, 1, 0], [90, 2, 20]]);
});

test('file names: one recording per Teil (as in the mobile app)', () => {
  const { content, solutions } = run(source());
  assert.deepEqual(content.parts.map((p) => p.audio), ['horen_teil1.m4a', 'horen_teil2.m4a', 'horen_teil3.m4a', 'horen_teil4.m4a']);
  assert.ok(content.parts[0].texts.every((t) => t.audio === undefined));
  assert.deepEqual(content.parts[2].speakers.map((s) => Object.keys(s)), [['key', 'name', 'role'], ['key', 'name', 'role'], ['key', 'name', 'role']]);
  // Goethe B2 uses no pictures: briefs in the source are ignored, content names no image file.
  assert.ok(!/"image|\.jpg"/.test(JSON.stringify(content)) && !JSON.stringify(solutions).includes('.jpg'));
  assert.equal(solutions.media.length, 4);
  assert.equal(solutions.media[0].file, 'horen_teil1.m4a');
  assert.equal(solutions.media[0].texts.length, 5);
  assert.deepEqual(solutions.media[0].texts[0].speakers, [voice('F'), voice('M')]);
  assert.equal(solutions.media[1].sfx, 'Geräusch');
});

test('instructions: Teil situation first, then the fixed task sentence', () => {
  const { content } = run(source());
  assert.equal(content.parts[0].situation, '');
  assert.match(content.parts[0].task, /^Sie hören fünf kurze Texte\./);
  assert.equal(content.parts[1].situation, 'Situation 11.');
  assert.equal(content.parts[1].task, HOEREN_PARTS[1].task);
  assert.match(content.parts[2].task, /Wer sagt was\?/);
});

test('content holds no answers, evidence, transcripts, voices or picture briefs', () => {
  const { content } = run(source());
  const text = JSON.stringify(content);
  for (const k of FORBIDDEN_HOEREN_KEYS) assert.ok(!text.includes(`"${k}"`), k);
  assert.ok(!text.includes('Erster Satz'));
  assert.ok(!text.includes('Ich moderiere heute'));
});

test('solutions: r/f for richtig/falsch, answer key, transcripts, word counts', () => {
  const { solutions } = run(source());
  assert.equal(hoerenAnswerKey(solutions), 'rbfbrbfbrb abcabc abccab abcabcab');
  assert.equal(solutions.teilOf['17'], 3);
  assert.equal(solutions.transcripts.teil1.length, 5);
  assert.equal(solutions.wordCounts.teil1.length, 5);
});

const broken = {
  'evidence not in transcript': (s) => { s.teil2.items[0].evidence = 'Steht nirgends.'; },
  "Teil 3 evidence in another speaker's lines": (s) => { s.teil3.items[0].answer = 'b'; },
  'rf answer not richtig/falsch': (s) => { s.teil1.texts[0].items[0].answer = 'ja'; },
  'mc answer not an option': (s) => { s.teil4.items[0].answer = 'd'; },
  'four texts in Teil 1': (s) => { s.teil1.texts.pop(); },
  'item order in Teil 1': (s) => { s.teil1.texts[0].items.reverse(); },
  'missing item': (s) => { s.teil4.items.pop(); },
  'unknown speaker in transcript': (s) => { s.teil2.transcript[0].speaker = 'Niemand'; },
  'speaker keys not a, b, c': (s) => { s.teil3.speakers[2].key = 'd'; },
};
for (const [name, mutate] of Object.entries(broken)) {
  test(`refuses: ${name}`, () => {
    const s = source(); mutate(s);
    assert.notDeepEqual(run(s).errors, [], name);
  });
}

test('module table: exam 1 hören is free; refuses a media folder with the exam number', () => {
  const s1 = source(); s1.exam = 1;
  assert.equal(convertModule(s1, '', { mediaPath: newMediaFolder('goethe', 'b2') }).meta.is_free, true);
  assert.deepEqual(convertModule(s1, '', { mediaPath: newMediaFolder('goethe', 'b2') }).errors, []);
  assert.match(convertModule(s1, '', { mediaPath: 'goethe/b2/exam1/' }).errors[0], /media folder/);
});
