// Goethe C1 Hören converter tests on a made-up exam (no real content in the repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertHoerenC1, validateHoerenC1, hoerenC1AnswerKey, HOEREN_C1_MINUTES } from './hoeren_c1.mjs';

const mediaPath = 'goethe/c1/' + 'Z'.repeat(32) + '/';
const sp = (labels) => labels.map((label) => ({ label, gender: 'f', age: 'mittel' }));
const say = (speaker, text) => ({ speaker, text });
const mc = (id, answer, evidence) => ({ id: String(id), stem: `Frage ${id}`, options: { a: 'A', b: 'B', c: 'C' }, answer, evidence });

function sourceC1() {
  return {
    exam: 7, module: 'hoeren',
    teil1: { situation: 'Podcast. Lesen Sie jetzt die Aufgaben 1 bis 6.', objects: { a: 'Film 1', b: 'Film 2', c: 'Film 3' },
      speakers: sp(['Sprecher', 'Moderatorin']), transcript: [say('Moderatorin', 'Eins zwei drei. Vier fünf sechs. Sieben acht.')],
      audioScript: [{ type: 'say', speaker: 'Sprecher', text: 'Hören Teil eins.' }],
      example: { id: '0', statement: 'Beispiel', answer: 'c', evidence: 'Sieben acht.' },
      items: 'bcaabc'.split('').map((a, i) => ({ id: String(i + 1), statement: `Aussage ${i + 1}`, answer: a, evidence: 'Eins zwei drei.' })) },
    teil2: { situation: 'Interview.', optionLabels: { a: 'stimmt', b: 'stimmt nicht', c: 'dazu wird nichts gesagt' },
      speakers: sp(['Sprecher', 'Moderator', 'Frau X']), transcript: [say('Moderator', 'Frage?'), say('Frau X', 'Antwort eins. Antwort zwei.')],
      items: 'acababcba'.split('').map((a, i) => ({ id: String(7 + i), statement: `Aussage ${7 + i}`, answer: a, evidence: a === 'c' ? '' : 'Antwort eins.' })) },
    teil3: { situation: 'Diskussion.', speakers: sp(['Sprecher', 'Moderatorin', 'Herr Y']),
      sections: [1, 2, 3, 4].map((n) => ({ abschnitt: n, transcript: [say('Herr Y', `Abschnitt ${n} sagt etwas.`)],
        items: [mc(14 + 2 * n, 'a', `Abschnitt ${n} sagt`), mc(15 + 2 * n, 'b', 'sagt etwas')] })) },
    teil4: { situation: 'Vortrag.', speakers: sp(['Sprecher', 'Referentin']), transcript: [say('Referentin', 'Ein Vortrag mit Inhalt.')],
      items: Array.from({ length: 7 }, (_, i) => mc(24 + i, 'abc'[i % 3], 'mit Inhalt')) },
  };
}
const run = (src) => { const o = convertHoerenC1(src, { mediaPath, commonPath: 'goethe/c1/common/' }); return { ...o, errors: validateHoerenC1(src, o) }; };

test('a valid C1 source converts: four recordings (Teil 1 v2), 30 items, no example, Teil 2 as three fixed options, Teil 3 in Abschnitte', () => {
  const { content, solutions, errors } = run(sourceC1());
  assert.deepEqual(errors, []);
  assert.equal(content.durationMinutes, HOEREN_C1_MINUTES);
  assert.deepEqual(content.parts.map((p) => [p.kind, p.plays, p.audio]), [
    ['listen_who', 1, 'horen_teil1.m4a?v=2'], ['listen_mc', 2, 'horen_teil2.m4a'],
    ['listen_mc', 1, 'horen_teil3.m4a'], ['listen_mc', 2, 'horen_teil4.m4a']]);
  assert.deepEqual(content.parts[0].speakers.map((s) => s.name), ['Film 1', 'Film 2', 'Film 3']);
  assert.equal(content.parts[0].example, undefined); // the example is not shown
  assert.equal(solutions.media[0].file, 'horen_teil1.m4a');
  assert.equal(Object.keys(solutions.answers).length, 30);
  assert.deepEqual(content.parts[1].items[0].options.map((o) => o.text), ['stimmt', 'stimmt nicht', 'dazu wird nichts gesagt']);
  assert.equal(content.parts[1].items[0].stem, 'Aussage 7');
  assert.deepEqual(content.parts[2].sections, [1, 2, 3, 4].map((n) => ({ abschnitt: n, items: [String(14 + 2 * n), String(15 + 2 * n)] })));
  assert.equal(content.parts[2].items[2].section, 2);
  assert.equal(content.itemTeil['16'], 3);
  assert.equal(hoerenC1AnswerKey(solutions), 'bcaabc acababcba abababab abcabca');
  assert.equal(solutions.transcripts.teil3.length, 4);
});

test('content holds no answers, transcripts or the audio script', () => {
  const { content } = run(sourceC1());
  const cj = JSON.stringify(content);
  for (const k of ['"answer"', '"evidence"', '"transcript"', '"audioScript"', '"gender"']) assert.ok(!cj.includes(k), k);
  assert.ok(!cj.includes('Antwort eins'));
});

test('wrong answers, evidence, Abschnitte and option labels are found', () => {
  const s = sourceC1();
  s.teil1.items[0].answer = 'd';
  s.teil2.optionLabels.b = 'falsch';
  s.teil2.items[0].evidence = 'nicht gesagt worden';
  s.teil3.sections[1].items[0].evidence = 'Abschnitt 1 sagt'; // from another Abschnitt
  s.teil3.sections[3].items.pop();
  const e = run(s).errors.join('\n');
  assert.match(e, /Teil 1 item 1: answer "d"/);
  assert.match(e, /optionLabels/);
  assert.match(e, /Teil 2 item 7: evidence not found/);
  assert.match(e, /Teil 3 item 18: evidence not found/);
  assert.match(e, /Abschnitt 4: 2 items needed/);
});

test('"dazu wird nichts gesagt" items need no evidence; other items do', () => {
  const s = sourceC1();
  s.teil2.items[2].evidence = ''; // answer a
  const e = run(s).errors;
  assert.equal(e.length, 1);
  assert.match(e[0], /Teil 2 item 9: evidence missing/);
});
