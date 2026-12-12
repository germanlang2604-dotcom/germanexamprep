// telc Deutsch C1 Sprechen evaluation with a fake model (made-up module).
//   node --test supabase/functions/web-evaluate/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTelcC1Sprechen, c1SprechenResult, c1SprechenNeedsThird, c1SprechenCombine, validateC1SprechenGrader, c1SprechenPrecheck, c1SprechenPrompt,
} from './telc_c1_sprechen.js';
import { emptyTranscript, putTurn } from '../_shared/sprechen.js';
import { telcC1SprechenModule } from '../web-partner/telc_c1_fixture.mjs';

const { content } = telcC1SprechenModule();
const words = (n) => Array.from({ length: n }, () => 'ich habe das gemacht').join(' ');
function transcript({ skip = [] } = {}) {
  let t = { ...emptyTranscript('A2'), quote: 'Z3' };
  const turns = [['c_a_talk', 60], ['c_p_sum', 0], ['c_a_ans1', 10], ['c_a_sum', 20], ['c_p_ans1', 0], ['z_p1', 0], ['z_a1', 15], ['z_p2', 0], ['z_a2', 10]];
  for (const [stage, n] of turns) {
    if (skip.includes(stage)) continue;
    const text = n ? words(n) : 'Das sehe ich anders.';
    t = putTurn(t, stage, { text, words: text.split(' ').length, sec: n ? n * 2 : 0, pauses: 0 }, content);
  }
  return t;
}
const grade = (inhalt = 'B', sprache = { fluessigkeit: 'B', repertoire: 'B', grammatik: 'C' }, over = {}) => ({
  teil1A: { inhalt, begruendung: 'x' }, teil1B: { inhalt, begruendung: 'y' }, teil2: { inhalt, begruendung: 'z' },
  sprache: { ...sprache, begruendung: { fluessigkeit: 'f', repertoire: 'r', grammatik: 'g' } },
  ausspracheSchaetzung: 'B', tipps: ['eins', 'zwei', 'drei'], ...over,
});
const fake = (answers) => { let n = 0; const f = async (m) => { f.seen.push(m); return { content: JSON.stringify(answers[Math.min(n++, answers.length - 1)]), usage: null }; }; f.seen = []; return f; };

test('result: content 6/4/6 by Teil, language 4 × 8 once', () => {
  const pre = c1SprechenPrecheck(transcript(), content);
  const all = c1SprechenResult(grade('A', { fluessigkeit: 'A', repertoire: 'A', grammatik: 'A' }), pre, 'A');
  assert.equal(all.total, 48);
  const r = c1SprechenResult(grade(), pre, 'B');
  assert.equal(r.contentTotal, 4 + 2 + 4);
  assert.equal(r.languageTotal, 5 + 5 + 2 + 5);
  assert.equal(r.total, 27);
});

test('precheck: a Teil with too little speech scores D for its content; all silent: language D', () => {
  const pre = c1SprechenPrecheck(transcript({ skip: ['c_a_sum'] }), content);
  assert.equal(pre.zero[2], 'zu_wenig');
  assert.equal(pre.silent, false);
  assert.equal(c1SprechenResult(grade('A'), pre, 'A').teile[2].points, 0);
  const none = c1SprechenPrecheck({ ...emptyTranscript('A1'), quote: 'Z1' }, content);
  assert.equal(none.silent, true);
  assert.equal(c1SprechenResult(null, none, 'A').total, 0);
});

test('third grader around the pass mark or two letters apart; half points', () => {
  const pre = c1SprechenPrecheck(transcript(), content);
  const a = c1SprechenResult(grade('A', { fluessigkeit: 'A', repertoire: 'A', grammatik: 'A' }), pre, 'A');
  const b = c1SprechenResult(grade('C', { fluessigkeit: 'C', repertoire: 'C', grammatik: 'C' }), pre, 'C');
  assert.equal(c1SprechenNeedsThird(a, b), true);
  assert.equal(c1SprechenNeedsThird(a, a), false);
  assert.equal(c1SprechenCombine([{ total: 30 }, { total: 27 }]).score, 28.5);
});

test('grader schema: the requested Teile, language letters, no numbers', () => {
  assert.deepEqual(validateC1SprechenGrader(grade(), [1, 2, 3]), []);
  assert.ok(validateC1SprechenGrader({ ...grade(), teil1B: undefined }, [1, 2, 3]).length);
  assert.ok(validateC1SprechenGrader(grade('E'), [1, 2, 3]).length);
  assert.ok(validateC1SprechenGrader({ ...grade(), punkte: 4 }, [1, 2, 3]).length);
});

test('prompt: topic of A, the partner presentation for 1B, the chosen quote', () => {
  const t = transcript();
  const pre = c1SprechenPrecheck(t, content);
  const p = c1SprechenPrompt(content, t, pre, [1, 2, 3], 'DIE PRÄSENTATION VON TIMO');
  assert.match(p, /Thema A2/);
  assert.match(p, /„Zitat drei\.“/);
  assert.match(p, /\[P\] DIE PRÄSENTATION VON TIMO/);
  assert.match(p, /Thema B2/);
});

test('evaluate: graders on both sides of 29 call a third; Aussprache estimated without audio', async () => {
  const call = fake([grade(), grade('B', { fluessigkeit: 'A', repertoire: 'B', grammatik: 'C' })]);
  const r = await evaluateTelcC1Sprechen({ content, transcript: transcript(), snippets: [], callModel: call, callAudio: null, partnerPresentation: 'P' });
  // 27 and 30: on both sides of the pass mark, so a third grader (30) decides with the closer one.
  assert.equal(call.seen.length, 3);
  assert.equal(r.criteria.third, true);
  assert.equal(r.criteria.aussprache.source, 'geschätzt');
  assert.equal(r.score, 30);
  assert.deepEqual(r.criteria.teile.map((x) => x.label), ['1A', '1B', '2']);
  assert.equal(r.criteria.language.length, 4);
  assert.equal(r.criteria.max, 48);
  assert.equal(r.criteria.passMark, 29);
  assert.equal(r.criteria.quote, 'Z3');
  assert.equal(r.feedback.tipps.length, 3);
});
