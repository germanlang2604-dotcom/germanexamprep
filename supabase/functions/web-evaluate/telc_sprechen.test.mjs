// telc Deutsch B2 Sprechen evaluation with a fake model (made-up module).
//   node --test supabase/functions/web-evaluate/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTelcSprechen, telcSprechenResult, telcSprechenNeedsThird, telcSprechenCombine, validateTelcSprechenGrader,
  telcPrecheck, telcSprechenPrompt,
} from './telc_sprechen.js';
import { emptyTranscript, putTurn } from '../_shared/sprechen.js';
import { telcSprechenModule } from '../web-partner/telc_fixture.mjs';

const { content } = telcSprechenModule();
const words = (n) => Array.from({ length: n }, () => 'ich habe das gemacht').join(' ');
function transcript() {
  let t = emptyTranscript('t4');
  const turns = [['k_a', 12], ['k_p', 0], ['e_a_talk', 40], ['e_p_q1', 0], ['e_a_ans1', 10], ['d_p1', 0], ['d_a1', 15], ['d_p2', 0], ['d_a2', 10], ['pl_a1', 15], ['pl_p1', 0], ['pl_a2', 10]];
  for (const [stage, n] of turns) {
    const text = n ? words(n) : 'Das sehe ich anders.';
    t = putTurn(t, stage, { text, words: text.split(' ').length, sec: n ? n * 2 : 0, pauses: 0 }, content);
  }
  return t;
}
const grade = (l = { ausdruck: 'B', aufgabe: 'A', formal: 'B' }, over = {}) => ({
  teil1: { ...l, begruendung: { ausdruck: 'x', aufgabe: 'y', formal: 'z' } },
  teil2: { ...l, begruendung: { ausdruck: 'x', aufgabe: 'y', formal: 'z' } },
  teil3: { ...l, begruendung: { ausdruck: 'x', aufgabe: 'y', formal: 'z' } },
  ausspracheSchaetzung: 'B', tipps: ['eins', 'zwei', 'drei'], ...over,
});
const fake = (answers) => { let n = 0; const seen = []; const f = async (m) => { seen.push(m); return { content: JSON.stringify(answers[Math.min(n++, answers.length - 1)]), usage: null }; }; f.seen = seen; return f; };

test('points per Teil: 7/5/3/0 for three criteria and 4/2/1/0 for Aussprache; 25 per Teil, 75 in all', () => {
  const pre = { zero: { 1: null, 2: null, 3: null } };
  assert.equal(telcSprechenResult(grade({ ausdruck: 'A', aufgabe: 'A', formal: 'A' }), pre, 'A').total, 75);
  const r = telcSprechenResult(grade({ ausdruck: 'B', aufgabe: 'C', formal: 'D' }), pre, 'B');
  assert.deepEqual(r.teile[1].points, { ausdruck: 5, aufgabe: 3, formal: 0, aussprache: 2 });
  assert.equal(r.total, 30);
  // A Teil without speech scores 0.
  const z = telcSprechenResult(grade(), { zero: { 1: null, 2: 'zu_wenig', 3: null } }, 'A');
  assert.equal(z.teile[2].total, 0);
});

test('a third evaluation when the totals split at 45 or a criterion differs by two letters; half points', () => {
  const pre = { zero: { 1: null, 2: null, 3: null } };
  const a = telcSprechenResult(grade({ ausdruck: 'B', aufgabe: 'B', formal: 'B' }), pre, 'B'); // 51
  const b = telcSprechenResult(grade({ ausdruck: 'C', aufgabe: 'C', formal: 'C' }), pre, 'B'); // 33
  assert.equal(a.total, 51);
  assert.equal(b.total, 33);
  assert.equal(telcSprechenNeedsThird(a, b), true); // 51 passes, 33 not, average 42 fails
  assert.equal(telcSprechenCombine([a, b]).score, 42);
  const near = telcSprechenResult(grade({ ausdruck: 'C', aufgabe: 'B', formal: 'C' }), pre, 'B'); // 39, average 45
  assert.equal(telcSprechenNeedsThird(a, near), false);
  assert.equal(telcSprechenCombine([a, near]).score, 45);
  const c = telcSprechenResult(grade({ ausdruck: 'D', aufgabe: 'B', formal: 'B' }), pre, 'B');
  assert.equal(telcSprechenNeedsThird(a, c), true);
});

test('grader schema: letters A–D for each Teil asked, three tips, no numbers', () => {
  assert.deepEqual(validateTelcSprechenGrader(grade(), [1, 2, 3]), []);
  assert.match(validateTelcSprechenGrader(grade({ ausdruck: 'E', aufgabe: 'A', formal: 'A' }), [1]).join(), /teil1.ausdruck/);
  assert.match(validateTelcSprechenGrader({ ...grade(), punkte: 3 }, [1]).join(), /unexpected keys|numbers/);
});

test('evaluation: two graders + audio Aussprache; Kennenlernen not scored; prompt holds the topic, the discussion and the plan', async () => {
  const call = fake([grade()]);
  const audio = async () => ({ content: JSON.stringify({ satzmelodie: 'B', wortakzent: 'B', laute: 'A', gesamt: 'B', begruendung: 'gut' }), usage: null });
  const r = await evaluateTelcSprechen({ content, transcript: transcript(), snippets: [{ label: 'x', wav: 'A'.repeat(2000) }], callModel: call, callAudio: audio });
  // B 5 + A 7 + B 5 + Aussprache B 2 = 19 per Teil.
  assert.equal(r.score, 57);
  assert.equal(r.criteria.max, 75);
  assert.equal(r.criteria.passed, true);
  assert.equal(r.criteria.aussprache.source, 'audio');
  assert.deepEqual(r.criteria.teile.map((t) => t.total), [19, 19, 19]);
  const prompt = call.seen[0][1].content;
  assert.match(prompt, /Thema von A: „Thema 4“/);
  assert.match(prompt, /Homeoffice für alle\?/);
  assert.match(prompt, /Abschiedsfest/);
  assert.equal(r.feedback.tipps.length, 3);
});

test('precheck: a Teil with too few words is not graded and scores 0', async () => {
  let t = emptyTranscript('t1');
  t = putTurn(t, 'e_a_talk', { text: words(20), words: 80, sec: 60 }, content);
  const pre = telcPrecheck(t, content);
  assert.equal(pre.zero[1], null);
  assert.equal(pre.zero[2], 'zu_wenig');
  const call = fake([{ teil1: grade().teil1, ausspracheSchaetzung: 'C', tipps: ['a', 'b', 'c'] }]);
  const r = await evaluateTelcSprechen({ content, transcript: t, snippets: [], callModel: call, callAudio: null });
  assert.deepEqual(r.criteria.teile.map((x) => x.total), [18, 0, 0]); // B5 A7 B5 + geschätzt C 1
  assert.equal(r.criteria.aussprache.source, 'geschätzt');
  assert.doesNotMatch(telcSprechenPrompt(content, t, pre, [1]), /TEIL 2/);
});
