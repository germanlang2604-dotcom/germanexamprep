// Sprechen converter tests on a made-up exam (no real content in the repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertSprechen, validateSprechen, partnerVoice, fillLine, PRUEFER_LINES, FORBIDDEN_SPRECHEN_KEYS } from './sprechen.mjs';

const mediaPath = 'goethe/b2/' + 'Z'.repeat(32) + '/';
const pres = Array.from({ length: 220 }, (_, i) => `Wort${i}`).join(' ');
function source() {
  return {
    exam: 7, module: 'sprechen',
    teil1: {
      topics: ['1', '2'].map((key) => ({ key, title: `Thema ${key}`, bullets: ['a', 'b', 'c'], fallbackQuestions: ['q1?', 'q2?', 'q3?'] })),
      partner: { name: 'Mia', gender: 'f', age: 'jung', topic: { title: 'Partnerthema', bullets: ['x', 'y', 'z'] },
        presentation: pres, answerFacts: ['Fakt eins.', 'Fakt zwei.', 'Fakt drei.'] },
    },
    teil2: { question: 'Sollen wir?', stichpunkte: ['A?', 'B?', 'C?', 'D?'],
      images: [{ imageBrief: 'b1' }, { imageBrief: 'b2', imageAlt: 'Alt 2' }],
      partnerArguments: { pro: ['p1', 'p2', 'p3'], contra: ['c1', 'c2', 'c3'] } },
  };
}
const run = (s) => { const o = convertSprechen(s, { mediaPath, commonPath: 'goethe/b2/common/' }); return { ...o, errors: validateSprechen(s, o) }; };

test('valid source: content with timing, partner name and voice, Prüferin lines; secrets in solutions', () => {
  const { content, solutions, errors } = run(source());
  assert.deepEqual(errors, []);
  assert.equal(content.prepSec, 900);
  assert.equal(content.parts[0].talkSec, 240);
  assert.equal(content.parts[0].partner.voice, 'shimmer');
  assert.equal(content.parts[1].images, undefined);
  // Goethe B2 uses no pictures: briefs in the source are ignored, content names no image file.
  assert.ok(!/"image|\.jpg"/.test(JSON.stringify(content)) && !JSON.stringify(solutions).includes('.jpg'));
  assert.equal(content.pruefer.lines.frage_an_partner.text, 'Danke. Haben Sie eine Frage an Ihre Partnerin?');
  assert.equal(content.pruefer.lines.frage_an_partner.shared, false);
  assert.equal(content.pruefer.lines.zum_schluss.shared, true);
  const cj = JSON.stringify(content);
  for (const k of FORBIDDEN_SPRECHEN_KEYS) assert.ok(!cj.includes(`"${k}":`), k);
  assert.ok(!cj.includes('Fakt eins'));
  assert.equal(solutions.partner.presentation, pres);
  assert.deepEqual(solutions.fallbackQuestions['1'], ['q1?', 'q2?', 'q3?']);
});

test('voices by gender and age; lines for a male partner', () => {
  assert.equal(partnerVoice('m', 'älter'), 'ballad');
  assert.equal(partnerVoice('f', 'mittel'), 'coral');
  assert.equal(fillLine(PRUEFER_LINES.frage_an_partner, { name: 'Tom', gender: 'm' }), 'Danke. Haben Sie eine Frage an Ihren Partner?');
  assert.match(fillLine(PRUEFER_LINES.partner_vortrag, { name: 'Tom', gender: 'm' }), /Jetzt hält Tom seinen Vortrag/);
});

for (const [name, mutate] of Object.entries({
  'one topic': (s) => s.teil1.topics.pop(),
  'two bullets': (s) => s.teil1.topics[0].bullets.pop(),
  'no fallback questions': (s) => { s.teil1.topics[1].fallbackQuestions = []; },
  'presentation too short': (s) => { s.teil1.partner.presentation = 'Kurz.'; },
  'three Stichpunkte': (s) => s.teil2.stichpunkte.pop(),
  'gender unknown': (s) => { s.teil1.partner.gender = 'x'; },
  'two contra arguments': (s) => s.teil2.partnerArguments.contra.pop(),
})) {
  test(`refuses: ${name}`, () => { const s = source(); mutate(s); assert.notDeepEqual(run(s).errors, []); });
}

test('pictures are optional: a source without images is valid', () => {
  const s = source(); delete s.teil2.images;
  assert.deepEqual(run(s).errors, []);
});

function sourceC1() {
  const s = source();
  const long = Array.from({ length: 560 }, (_, i) => `Wort${i}`).join(' ');
  s.teil1.situation = 'Seminar.';
  s.teil1.topics = s.teil1.topics.map((t) => ({ ...t, input: `Kurzer Text ${t.key}.`, bullets: ['a', 'b', 'c', 'd'] }));
  s.teil1.partner = { ...s.teil1.partner, gender: 'm', age: 'mittel', name: 'Jonas', presentation: long,
    topic: { title: 'P', input: 'Input P.', bullets: ['w', 'x', 'y', 'z'] } };
  s.teil2 = { situation: 'Sie diskutieren.', input: { headline: 'Schulpflicht', subheadline: 'Lernen zu Hause?', text: 'Ein Text.' },
    bullets: ['A', 'B', 'C', 'Einigen Sie sich.'], partnerArguments: { pro: ['p1', 'p2', 'p3'], contra: ['c1', 'c2', 'c3'] } };
  return s;
}
const runC1 = (s) => {
  const o = convertSprechen(s, { level: 'c1', mediaPath: 'goethe/c1/' + 'Z'.repeat(32) + '/', commonPath: 'goethe/c1/common/' });
  return { ...o, errors: validateSprechen(s, o) };
};

test('C1: input texts, 4 points, question from the input headline, agree, longer discussion, C1 lines', () => {
  const { content, solutions, errors } = runC1(sourceC1());
  assert.deepEqual(errors, []);
  assert.equal(content.parts[0].topics[0].input, 'Kurzer Text 1.');
  assert.equal(content.parts[0].topics[0].bullets.length, 4);
  assert.equal(content.parts[0].partner.topic.input, 'Input P.');
  const t2 = content.parts[1];
  assert.equal(t2.question, 'Schulpflicht: Lernen zu Hause?');
  assert.deepEqual(t2.stichpunkte, ['A', 'B', 'C', 'Einigen Sie sich.']);
  assert.deepEqual(t2.input, { headline: 'Schulpflicht', subheadline: 'Lernen zu Hause?', text: 'Ein Text.' });
  assert.equal(t2.agree, true);
  assert.equal(t2.maxSec, 330);
  assert.equal(content.parts[0].talkSec, 300); // Vortrag ca. 5 minutes
  assert.equal(content.parts[0].questionSec, 60);
  assert.match(content.pruefer.lines.zum_schluss.text, /einigen/);
  assert.equal(solutions.media[2].text, 'Schulpflicht: Lernen zu Hause? Was meinen Sie?');
  assert.ok(!JSON.stringify(content).includes('Wort300'));
});

test('C1 rules: 4 bullets, input texts and a 400–700 word partner presentation', () => {
  const s = sourceC1(); s.teil1.topics[0].bullets.pop(); delete s.teil1.topics[1].input;
  s.teil1.partner.presentation = 'zu kurz';
  delete s.teil2.input.text;
  const e = runC1(s).errors.join('\n');
  assert.match(e, /topic 1: 4 bullets/);
  assert.match(e, /topic 2: input text missing/);
  assert.match(e, /400–700 words/);
  assert.match(e, /Teil 2: input text missing/);
});

test('B2 content has no C1 fields (agree, input)', () => {
  const { content } = run(source());
  assert.equal(content.parts[1].agree, undefined);
  assert.equal(content.parts[1].input, undefined);
  assert.equal(content.parts[1].maxSec, 255);
});
