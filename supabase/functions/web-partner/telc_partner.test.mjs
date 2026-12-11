// telc Deutsch B2 partner stages with a made-up module.
//   node --test supabase/functions/web-partner/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { telcFixedReply } from './telc_partner.js';
import { buildTelcMessages, telcFallback, telcStageReady, applyTelcReply, telcLastUserText, TELC_NEEDS, sideOf, stanceWord } from './telc_partner.js';
import { emptyTranscript, putTurn, orderedTurns, transcriptLines, flowOf, TELC_STAGES } from '../_shared/sprechen.js';
import { telcSprechenModule } from './telc_fixture.mjs';

const { content, solutions } = telcSprechenModule();
const say = (t, stage, text) => putTurn(t, stage, { text, words: text.split(' ').length, sec: 10 }, content);

test('telc stages: Kennenlernen, Teil 1 both directions, Teil 2 partner first, Teil 3 candidate first', () => {
  assert.equal(flowOf(content).telc, true);
  assert.equal(flowOf({ provider: 'goethe' }).telc, false);
  const ids = TELC_STAGES.map((s) => s.id);
  assert.ok(ids.indexOf('d_p1') < ids.indexOf('d_a1'));
  assert.ok(ids.indexOf('pl_a1') < ids.indexOf('pl_p1'));
  assert.ok(ids.indexOf('e_p_ans2') < ids.indexOf('d_p1'));
  for (const [p, a] of Object.entries(TELC_NEEDS)) assert.ok(ids.indexOf(a) < ids.indexOf(p), `${a} before ${p}`);
});

test('a stage waits for the turn it answers; d_p1 follows the end of Teil 1', () => {
  let t = emptyTranscript('t1');
  assert.equal(telcStageReady('k_p', t), 'user_turn_missing');
  t = say(t, 'k_a', 'Ich heiße Ana und komme aus Lissabon.');
  assert.equal(telcStageReady('k_p', t), null);
  assert.equal(telcStageReady('d_p1', t), 'user_turn_missing');
  assert.equal(telcStageReady('e_a_talk', t), 'unknown_stage');
  assert.equal(telcStageReady('t2_p1', t), 'unknown_stage');
});

test('prompts: partner asks about A\'s story, answers from its own story, starts the discussion with its stance', () => {
  let t = emptyTranscript('t2');
  t = say(t, 'k_a', 'Ich heiße Ana.');
  t = say(t, 'e_a_talk', 'Ich habe einmal in Spanien gearbeitet und viel gelernt.');
  const q = buildTelcMessages('e_p_q1', { content, solutions, transcript: t }).messages[1].content;
  assert.match(q, /Thema 2/);
  assert.match(q, /<<<A>>>\nIch habe einmal in Spanien gearbeitet/);
  assert.match(q, /Wie lange hat das gedauert\?/);
  const sys = buildTelcMessages('e_p_q1', { content, solutions, transcript: t }).messages[0].content;
  assert.match(sys, /Jonas, Student/);
  assert.match(sys, /telc Deutsch B2/);
  t = say(t, 'e_a_q1', 'Wo haben Sie das erlebt?');
  assert.equal(telcLastUserText('e_p_ans1', t), 'Wo haben Sie das erlebt?');
  assert.match(buildTelcMessages('e_p_ans1', { content, solutions, transcript: t }).messages[1].content, /Deine eigene Geschichte/);
  const d = buildTelcMessages('d_p1', { content, solutions, transcript: t }).messages[1].content;
  assert.match(d, /Du beginnst die Diskussion/);
  assert.match(d, /Deine Position: dagegen/);
  assert.match(d, /Kontakte zu Kollegen fehlen/);
  assert.match(buildTelcMessages('pl_p2', { content, solutions, transcript: t }).messages[1].content, /Einwand/);
  assert.match(buildTelcMessages('pl_p4', { content, solutions, transcript: t }).messages[1].content, /Einigung/);
});

test('Kennenlernen: the written partner introduction is said as it is; other stages use the model', () => {
  const r = telcFixedReply('k_p', solutions);
  assert.equal(r.say, 'Guten Tag, ich heiße Jonas und studiere Informatik. Und was machen Sie?');
  assert.equal(r.endsWithQuestion, true);
  assert.equal(telcFixedReply('e_p_q1', solutions), null);
  assert.equal(telcFixedReply('k_p', { ...solutions, partnerIntro: undefined }), null);
  assert.equal(telcFallback('k_p', { solutions, transcript: emptyTranscript('t1') }).say, r.say);
});

test('fallbacks use prepared material only; the discussion state follows the partner\'s side', () => {
  const t = emptyTranscript('t1');
  assert.match(telcFallback('k_p', { solutions: { ...solutions, partnerIntro: undefined }, transcript: t }).say, /Jonas/);
  assert.equal(telcFallback('e_p_q1', { solutions, transcript: t }).say, 'Wie lange hat das gedauert?');
  assert.match(telcFallback('d_p1', { solutions, transcript: t }).say, /Kontakte zu Kollegen fehlen/);
  assert.equal(telcFallback('pl_p4', { solutions, transcript: t }).say, 'Also feiern wir am Freitag im Park.');
  let s = say(emptyTranscript('t1'), 'e_a_ans2', 'Ja.');
  s = say(s, 'e_p_ans2', 'Danke.');
  const next = applyTelcReply(s, 'd_p1', { say: 'Ich finde, Kontakte zu Kollegen fehlen im Homeoffice.', userStance: 'unklar', coveredStichpunkte: [] }, solutions, content);
  assert.equal(next.partner_stance, 'dagegen'); // source "contra"
  assert.equal(stanceWord('pro'), 'dafür');
  assert.equal(sideOf('contra'), 'contra');
  assert.deepEqual(next.used_args.contra, [0]);
  assert.equal(next.turns.d_p1.who, 'P');
});

test('transcript lines: the examiner\'s lines and the partner\'s story appear where they were said', () => {
  let t = emptyTranscript('t1');
  for (const [st, txt] of [['k_a', 'Hallo.'], ['k_p', 'Hallo, ich bin Jonas.'], ['e_a_talk', 'Meine Geschichte.'], ['e_a_q1', 'Wie war es?']]) t = say(t, st, txt);
  const lines = transcriptLines(t, content, { partnerVortrag: 'PARTNER STORY' });
  assert.equal(lines[0], '[PR] Guten Tag.');
  assert.ok(lines.includes('[PR] Bitte erzählen Sie.'));
  assert.ok(lines.includes('[P] PARTNER STORY'));
  assert.ok(lines.indexOf('[PR] Jetzt erzählt Jonas.') < lines.indexOf('[P] PARTNER STORY'));
  assert.deepEqual(orderedTurns(t, content).map((x) => x.teil), [0, 0, 1, 1]);
});
