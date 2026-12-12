// telc Deutsch C1 partner stages with a made-up module.
//   node --test supabase/functions/web-partner/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelcC1Messages, telcC1Fallback, telcC1StageReady, applyTelcC1Reply, telcC1LastUserText, TELC_C1_NEEDS, quoteOf, pickQuote,
} from './telc_c1_partner.js';
import { emptyTranscript, putTurn, orderedTurns, transcriptLines, flowOf, anyStage, TELC_C1_STAGES } from '../_shared/sprechen.js';
import { telcC1SprechenModule } from './telc_c1_fixture.mjs';

const { content, solutions } = telcC1SprechenModule();
const say = (t, stage, text) => putTurn(t, stage, { text, words: text.split(' ').length, sec: 10 }, content);
const start = (quote = 'Z2') => ({ ...emptyTranscript('A1'), quote });

test('telc C1 flow: 1A presentation, partner sums up, partner presents, candidate sums up, quote discussion (partner first)', () => {
  const f = flowOf(content);
  assert.equal(f.c1, true);
  assert.equal(f.partnerPart, 0);
  assert.equal(flowOf({ provider: 'telc', level: 'b2' }).c1, false);
  const ids = TELC_C1_STAGES.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ['c_a_talk', 'c_p_sum']);
  assert.ok(ids.indexOf('c_a_sum') > ids.indexOf('c_a_ans2'));
  assert.ok(ids.indexOf('z_p1') < ids.indexOf('z_a1'));
  for (const [p, a] of Object.entries(TELC_C1_NEEDS)) assert.ok(ids.indexOf(a) < ids.indexOf(p), `${a} before ${p}`);
  assert.equal(anyStage('z_a3').who, 'A');
  assert.deepEqual(f.LINE_BEFORE.c_a_sum, ['t1A_partner', '#partner_talk', 't1B_candidate']);
});

test('a stage waits for its turn; z_p1 follows the last answer of Teil 1B', () => {
  let t = start();
  assert.equal(telcC1StageReady('c_p_sum', t), 'user_turn_missing');
  t = say(t, 'c_a_talk', 'Ich spreche heute über Sagen aus meinem Land.');
  assert.equal(telcC1StageReady('c_p_sum', t), null);
  assert.equal(telcC1StageReady('z_p1', t), 'user_turn_missing');
  assert.equal(telcC1StageReady('c_a_talk', t), 'unknown_stage');
  assert.equal(telcC1StageReady('d_p1', t), 'unknown_stage');
});

test('the quote: chosen at random from the module, its material for the partner', () => {
  assert.equal(pickQuote(content, () => 0), 'Z1');
  assert.equal(pickQuote(content, () => 0.99), 'Z3');
  const q = quoteOf(content, solutions, start('Z3'));
  assert.equal(q.text, 'Zitat drei.');
  assert.equal(q.material.opening, 'Eröffnung Z3.');
});

test('messages: summary of A, the own presentation for answers, the quote material in Teil 2', () => {
  let t = say(start(), 'c_a_talk', 'Meine Präsentation über eine Sage aus Island.');
  const sum = buildTelcC1Messages('c_p_sum', { content, solutions, transcript: t }).messages;
  assert.match(sum[1].content, /Thema A1/);
  assert.match(sum[1].content, /Fasse in 2 bis 3 Sätzen zusammen/);
  assert.match(sum[1].content, /<<<A>>>\nMeine Präsentation über eine Sage aus Island\.\n<<<ENDE_A>>>/);
  assert.match(sum[0].content, /telc Deutsch C1/);
  t = say(t, 'c_p_sum', 'Sie haben über Sagen gesprochen. Woher kennen Sie sie?');
  t = say(t, 'c_a_ans1', 'Von meiner Großmutter.');
  t = say(t, 'c_p_q2', 'Und heute?');
  t = say(t, 'c_a_ans2', 'Heute lese ich sie selbst.');
  t = say(t, 'c_a_sum', 'Sie haben über Ihre Arbeit gesprochen. Wie lange arbeiten Sie schon?');
  const ans = buildTelcC1Messages('c_p_ans1', { content, solutions, transcript: t }).messages[1].content;
  assert.match(ans, /Antwort 1 von Timo/);
  assert.match(ans, /\[PR\] Danke\. Timo, nun bitten wir Sie um Ihre Präsentation\./);
  assert.match(ans, /\[P\] Wort Wort/);
  t = say(t, 'c_p_ans1', 'Seit zehn Jahren.');
  t = say(t, 'c_a_q2', 'Und was gefällt Ihnen daran?');
  t = say(t, 'c_p_ans2', 'Das Holz.');
  const z = buildTelcC1Messages('z_p1', { content, solutions, transcript: t }).messages[1].content;
  assert.match(z, /„Zitat zwei\.“/);
  assert.match(z, /Eröffnung Z2\./);
  assert.equal(telcC1LastUserText('z_p1', t), '');
  assert.equal(telcC1LastUserText('c_p_ans2', t), 'Und was gefällt Ihnen daran?');
});

test('fallbacks: prepared questions, answers and the quote material, nothing invented', () => {
  const t = start('Z1');
  assert.match(telcC1Fallback('c_p_sum', { content, solutions, transcript: t }).say, /Wer hat Ihnen das erzählt\?/);
  assert.equal(telcC1Fallback('c_p_ans2', { content, solutions, transcript: t }).say, 'Antwort 2 von Timo.');
  const z1 = telcC1Fallback('z_p1', { content, solutions, transcript: t });
  assert.equal(z1.say, 'Eröffnung Z1. Wie sehen Sie das?');
  assert.equal(z1.endsWithQuestion, true);
  assert.equal(z1.fallback, true);
  assert.match(telcC1Fallback('z_p5', { content, solutions, transcript: t }).say, /Haltung Z1/);
});

test('apply: the partner turn is stored in order; Teil 2 keeps the stance of A', () => {
  let t = say(start(), 'c_a_talk', 'Hallo.');
  t = applyTelcC1Reply(t, 'c_p_sum', { say: 'Gut. Frage?', userStance: 'unklar' }, solutions, content);
  assert.equal(t.turns.c_p_sum.who, 'P');
  assert.equal(t.turns.c_p_sum.userStance, undefined);
  t = applyTelcC1Reply(t, 'z_p2', { say: 'Na ja.', userStance: 'dagegen', fallback: true }, solutions, content);
  assert.equal(t.turns.z_p2.userStance, 'dagegen');
  assert.equal(t.turns.z_p2.fallback, true);
  assert.deepEqual(orderedTurns(t, content).map((x) => x.stage), ['c_a_talk', 'c_p_sum', 'z_p2']);
  const lines = transcriptLines(t, content);
  assert.match(lines[0], /^\[PR\] Guten Tag\. Mein Name ist Muster\./);
});
