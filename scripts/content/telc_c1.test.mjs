// telc Deutsch C1 converter tests on a made-up exam (no real content in the repo).
//   node --test scripts/content/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertModule, fileInfo, withFileInfo, answerKeyOf } from './modules.mjs';
import { c1WeightsOf, TELC_C1_MAX, ageGroup, checkSpread } from './telc_c1_common.mjs';

const mediaPath = 'telc/c1/' + 'C'.repeat(32) + '/';
const conv = (src, module) => convertModule(withFileInfo(src, `telc_c1_exam1_${module}.json`), module,
  { provider: 'telc', level: 'c1', mediaPath, audioSeconds: module === 'hoeren' ? 2290 : undefined });
const clone = (x) => JSON.parse(JSON.stringify(x));
const vor = (n) => `Satz vor Lücke ${n}.`;
const nach = (n) => `Satz nach Lücke ${n}.`;

export function c1Lesen() {
  const t3 = ['+', '-', 'x', '+', '-', 'x', '+', '-', 'x', '+', '-'];
  const para = (n) => `Absatz ${n} sagt Beleg ${n}.`;
  return {
    timing: { blockMinutes: 90, block: ['lesen', 'sprachbausteine'], pauseAfterMinutes: 20 },
    teil1: {
      rubric: 'Welche der Sätze a–h gehören in die Lücken 1–6?', situation: 'Sie lesen einen Artikel:', title: 'Ein Titel',
      text: [1, 2, 3, 4, 5, 6].map((n) => `${vor(n)} [${n}] ${nach(n)}`).join('\n\n'),
      sentences: { a: 'Aber eins.', b: 'Bald zwei.', c: 'Chancen drei.', d: 'Dann vier.', e: 'Eben fünf.', f: 'Fast sechs.', g: 'Gerade sieben.', h: 'Heute acht.' },
      items: ['c', 'a', 'f', 'b', 'h', 'd'].map((a, i) => ({ id: String(i + 1), answer: a, evidence: `${vor(i + 1)} [${i + 1}] ${nach(i + 1)}`, cohesion: 'Pronomen', trap: '' })),
      distractors: { e: { lureGap: '1', lure: vor(1), trap: 't' }, g: { lureGap: '2', lure: vor(2), trap: 't' } },
    },
    teil2: {
      rubric: 'In welchem Textabsatz a–e finden Sie die Antworten auf die Fragen 7–12?', stemPrefix: 'In welchem Abschnitt ...', title: 'Titel 2',
      paragraphs: Object.fromEntries('abcde'.split('').map((k) => [k, `Abschnitt ${k}: Beleg ${k}. Mehr Text ${k}.`])),
      items: ['a', 'b', 'c', 'd', 'e', 'a'].map((a, i) => ({
        id: String(7 + i), question: `fragt Frage ${7 + i}?`, answer: a, evidence: `Beleg ${a}.`,
        lure: { paragraph: a === 'a' ? 'b' : 'a', text: `Mehr Text ${a === 'a' ? 'b' : 'a'}.` }, trap: 't',
      })),
    },
    teil3: {
      rubric: 'Richtig (+), falsch (–) oder nicht im Text (x)?', itemsHeading: 'Welche Aussagen …', titlePlaceholder: '(ÜBERSCHRIFT)',
      paragraphs: Array.from({ length: 11 }, (_, i) => ({ n: i + 1, text: para(i + 1) })),
      optionLabels: { '+': 'richtig', '-': 'falsch', x: 'nicht im Text' },
      items: t3.map((a, i) => (a === 'x'
        ? { id: String(13 + i), statement: `Aussage ${13 + i}`, answer: 'x', paragraph: null, evidence: '', lure: para(i + 1), trap: 't' }
        : { id: String(13 + i), statement: `Aussage ${13 + i}`, answer: a, paragraph: i + 1, evidence: para(i + 1), trap: 't' })),
      macro: { rubric: 'Welche Überschrift?', id: '24', options: { a: 'Ü a', b: 'Ü b', c: 'Ü c' }, answer: 'b', evidence: para(1), distractorTraps: { a: 't', c: 't' } },
    },
  };
}

export function c1Sprachbausteine() {
  const ids = Array.from({ length: 22 }, (_, i) => 25 + i);
  const s = (n) => `Hier steht [${n}] im Satz ${n}.`;
  return {
    rubric: 'Welche Lösung (a, b, c oder d) ist jeweils richtig?', title: 'Ein Text',
    text: [ids.slice(0, 11), ids.slice(11)].map((p) => p.map(s).join(' ')).join('\n\n'),
    items: ids.map((n, i) => ({ id: String(n), options: { a: 'eins', b: 'zwei', c: 'drei', d: 'vier' }, answer: 'abcd'[i % 4], evidence: s(n), structure: 's', category: 'lexik', trap: 't' })),
  };
}

export function c1Hoeren() {
  const stmts = { a: 'Alle eins.', b: 'Beim zwei.', c: 'Computer drei.', d: 'Danach vier.', e: 'Einige fünf.', f: 'Für sechs.', g: 'Gute sieben.', h: 'Hier acht.', i: 'Immer neun.', j: 'Jeder zehn.' };
  const sp = Array.from({ length: 8 }, (_, i) => ({ n: i + 1, f: i % 2 === 0 }));
  const label = (s) => `${s.f ? 'Sprecherin' : 'Sprecher'} ${s.n}`;
  const t1Text = (n) => `Meinung von Person ${n}. Beleg Person ${n}.`;
  const end = (teil) => [{ type: 'pause', seconds: 5 }, { type: 'sfx', desc: 'signal', seconds: 1.3 },
    { type: 'say', speaker: 'Ansagerin', text: teil === 3 ? 'Ende des Subtests Hörverstehen.' : `Ende von Hörverstehen, Teil ${teil}.` },
    ...(teil === 3 ? [] : [{ type: 'pause', seconds: 8 }])];
  const start = (teil, sec) => [{ type: 'say', speaker: 'Ansagerin', text: `Hörverstehen, Teil ${teil}.` },
    { type: 'say', speaker: 'Ansagerin', text: 'Die Aufgabe.' }, { type: 'pause', seconds: sec }, { type: 'sfx', desc: 'signal', seconds: 1.3 }];
  const t2Rows = Array.from({ length: 10 }, (_, i) => [
    { speaker: 'Moderatorin', text: `Frage ${55 + i}?` }, { speaker: 'Gast', text: `Antwort ${55 + i}. Ein Wort ${55 + i}.` }]).flat();
  const t3Rows = [{ speaker: 'Gastgeberin', text: 'Willkommen zum Vortrag.' },
    ...Array.from({ length: 10 }, (_, i) => ({ speaker: 'Referent', text: `Information ${65 + i} ist wichtig.` }))];
  return {
    timing: { approxMinutes: 40, readingSeconds: { teil1: 60, teil2: 180, teil3: 60 } },
    teil1: {
      rubric: 'Sie hören die Meinungen von acht Personen.', readingNote: 'Lesen Sie jetzt die Aussagen a–j.', topic: 'Ein Thema',
      statements: stmts,
      speakers: [{ label: 'Ansagerin', gender: 'f', age: 'mittel' }, ...sp.map((s) => ({ label: label(s), gender: s.f ? 'f' : 'm', age: 'mittel' }))],
      transcript: sp.map((s) => ({ speaker: label(s), item: String(46 + s.n), text: t1Text(s.n) })),
      audioScript: [...start(1, 60), ...sp.flatMap((s, k) => [
        { type: 'say', speaker: 'Ansagerin', text: `${label(s)}.` }, { type: 'pause', seconds: 1.5 },
        { type: 'say', speaker: label(s), text: t1Text(s.n) }, { type: 'pause', seconds: 6 },
        ...(k < 7 ? [{ type: 'sfx', desc: 'ping', seconds: 0.5 }] : [])]), ...end(1)],
      items: ['a', 'c', 'e', 'g', 'i', 'b', 'd', 'f'].map((a, k) => ({ id: String(47 + k), answer: a, evidence: `Beleg Person ${k + 1}.`, trap: 't' })),
      distractors: { h: { lure: { speaker: 'Sprecherin 1', text: 'Meinung von Person 1.' }, trap: 't' }, j: { lureSpeaker: '2', lure: 'Meinung von Person 2.', trap: 't' } },
    },
    teil2: {
      rubric: 'Sie hören eine Radiosendung.', readingNote: 'Lesen Sie jetzt die Aufgaben 55–64.',
      speakers: [{ label: 'Ansagerin', gender: 'f', age: 'mittel' }, { label: 'Moderatorin', gender: 'f', age: 'mittel' }, { label: 'Gast', gender: 'm', age: 'älter' }],
      transcript: t2Rows,
      audioScript: [...start(2, 180), ...t2Rows.map((r) => ({ type: 'say', ...r })), ...end(2)],
      items: Array.from({ length: 10 }, (_, i) => {
        const answer = 'abc'[i % 3];
        return { id: String(55 + i), stem: `Stamm ${55 + i}`, options: { a: 'A', b: 'B', c: 'C' }, answer, evidence: `Antwort ${55 + i}.`,
          distractorTraps: Object.fromEntries('abc'.split('').filter((k) => k !== answer).map((k) => [k, 't'])), trap: 't' };
      }),
    },
    teil3: {
      rubric: 'Sie hören einen Vortrag.', readingNote: 'Lesen Sie jetzt die Stichworte.',
      speakers: [{ label: 'Ansagerin', gender: 'f', age: 'mittel' }, { label: 'Gastgeberin', gender: 'f', age: 'mittel' }, { label: 'Referent', gender: 'm', age: 'mittel' }],
      slides: [{ title: 'Vortragsreihe', lines: ['Heute:', 'Dr. Muster', '„Ein Vortrag“'] },
        ...Array.from({ length: 5 }, (_, s) => ({ title: `Folie ${s + 2}`, lines: [`Punkt ${65 + 2 * s}:`, `{${65 + 2 * s}}`, `Punkt ${66 + 2 * s}:`, `{${66 + 2 * s}}`] }))],
      transcript: t3Rows,
      audioScript: [...start(3, 60), ...t3Rows.map((r) => ({ type: 'say', ...r })), ...end(3)],
      items: Array.from({ length: 10 }, (_, i) => ({
        id: String(65 + i), slideCue: `Punkt ${65 + i}:`, infoType: 'zahl', answer: `Lösung ${65 + i}`,
        keyPoints: [`Kernpunkt ${65 + i}`], minPointsFor2: 1, accept: [`Variante ${65 + i}`], reject: ['falsch'],
        evidence: `Information ${65 + i} ist wichtig.`, trap: 't',
      })),
    },
  };
}

export function c1Schreiben() {
  const thema = (n) => ({
    textType: `Textsorte ${n}`, situation: `Situation ${n}: Soll man das tun?`,
    task: 'Führen Sie Argumente an, legen Sie Vor- und Nachteile dar und begründen Sie am Schluss Ihre eigene Position.',
    quotes: ['„Ja.“', '„Nein.“'], expectations: [`E1 ${n}`, `E2 ${n}`, `E3 ${n}`], themaVerfehlt: [`daneben ${n}`],
  });
  return {
    minutes: 70, general: 'Wählen Sie eines der folgenden zwei Themen.', targetWords: 350, thema1: thema(1), thema2: thema(2),
    rating: { criteria: ['Aufgabengerechtheit', 'Korrektheit', 'Repertoire', 'Kommunikative Gestaltung'], scale: { A: 12, B: 8, C: 4, D: 0 }, max: 48 },
  };
}

export function c1Sprechen() {
  const sheet = (s) => [{ key: `${s}1`, text: `Thema ${s}1? Berichten Sie!` }, { key: `${s}2`, text: `Thema ${s}2? Erzählen Sie!` }];
  const mat = { stance: 'eher dafür', opening: 'Ich finde …', arguments: ['a1', 'a2', 'a3'], counterArguments: ['c1', 'c2'], examples: ['e1', 'e2'] };
  return {
    timing: { prepMinutes: 20, teil1A: 3, teil1B: 2, teil2: 6, totalMinutes: 16 },
    interlocutorName: 'Frau Muster', interlocutorGender: 'f', interlocutorAge: 'mittel', candidateSheet: 'A',
    teil1A: {
      title: 'Präsentation', rubric: 'Halten Sie ein Kurzreferat.',
      sheets: { A: sheet('A'), B: sheet('B'), C: sheet('C') },
      partner: {
        name: 'Timo', gender: 'm', age: '34', role: 'Tischler', sheet: 'B', topicKey: 'B1',
        presentation: Array.from({ length: 380 }, (_, i) => `Wort${i}`).join(' '),
        mainPoints: ['p1', 'p2', 'p3'], answerSnippets: Array.from({ length: 6 }, (_, i) => ({ topic: `T${i}`, answer: `A${i}` })),
      },
      followUpQuestionsToCandidate: { A1: ['q1?', 'q2?', 'q3?'], A2: ['q1?', 'q2?', 'q3?'] },
    },
    teil1B: { title: 'Zusammenfassung', rubric: 'Fassen Sie zusammen.', partnerSummaryPhrases: ['s1', 's2', 's3'] },
    teil2: {
      title: 'Diskussion', situation: 'Sie unterhalten sich mit Freunden.',
      quotes: [{ key: 'Z1', text: 'Zitat eins.' }, { key: 'Z2', text: 'Zitat zwei.' }, { key: 'Z3', text: 'Zitat drei.' }],
      tasks: ['t1', 't2', 't3', 't4'], partnerMaterial: { Z1: mat, Z2: mat, Z3: mat },
    },
    interlocutor: {
      start: 'Guten Tag. Mein Name ist Muster. Fangen Sie bitte an.',
      t1B_partner: 'Vielen Dank. Timo, würden Sie bitte zusammenfassen?',
      t1A_partner: 'Danke. Timo, nun bitten wir Sie um Ihre Präsentation.',
      t1B_candidate: 'Vielen Dank. Fassen Sie nun bitte zusammen, was Timo in seiner Präsentation gesagt hat, und stellen Sie ihm dann eine Frage.',
      t2: 'Vielen Dank. Nun kommen wir zur Diskussion. Timo, fangen Sie bitte an.',
      end: 'Vielen Dank. Die Prüfung ist beendet.',
    },
    interlocutorHelp: { t1A: ['h'], t1B: ['h'], t2: ['h'] },
    rating: { content: { teil1A: [6, 4, 2, 0], teil1B: [4, 2, 1, 0], teil2: [6, 4, 2, 0] },
      language: { criteria: ['Flüssigkeit', 'Repertoire', 'Grammatische Richtigkeit', 'Aussprache und Intonation'], scale: [8, 5, 2, 0], once: true }, max: 48, pass: 29 },
  };
}

test('file names: telc_c1_examN_module.json', () => {
  assert.deepEqual(fileInfo('content-src/telc_c1_exam3_sprachbausteine.json'), { provider: 'telc', level: 'c1', exam: 3, module: 'sprachbausteine' });
});

test('weights: Lesen 48, Sprachbausteine 22, Hören 48', () => {
  for (const m of ['lesen', 'sprachbausteine', 'hoeren']) {
    assert.equal(Object.values(c1WeightsOf(m)).reduce((a, b) => a + b, 0), TELC_C1_MAX[m], m);
  }
  assert.equal(Object.keys(c1WeightsOf('lesen')).length, 24);
  assert.equal(c1WeightsOf('hoeren')['47'], 1);
  assert.equal(c1WeightsOf('hoeren')['74'], 2);
});

test('ageGroup: words as they are, years to a group', () => {
  assert.equal(ageGroup('älter'), 'älter');
  assert.equal(ageGroup('34'), 'jung');
  assert.equal(ageGroup('35'), 'mittel');
  assert.equal(ageGroup(24), 'jung');
  assert.equal(ageGroup(61), 'älter');
  assert.equal(ageGroup('alt'), null);
});

test('checkSpread: at most half, at most two in a row', () => {
  const errs = [];
  checkSpread((m) => errs.push(m), 'T', ['a', 'a', 'a', 'b']);
  assert.equal(errs.length, 2);
});

test('Lesen: block with pause, three Teile, 24 items, no answers in content', () => {
  const r = conv(c1Lesen(), 'lesen');
  assert.deepEqual(r.errors, []);
  // The web exam has no pause after the block (the source still names it).
  assert.deepEqual(r.content.block, { minutes: 90, modules: ['lesen', 'sprachbausteine'] });
  assert.deepEqual(r.content.parts.map((p) => p.kind), ['gap_sentences', 'match_paragraphs', 'judge_text']);
  assert.equal(r.content.parts[2].macro.id, '24');
  assert.equal(Object.keys(r.solutions.answers).length, 24);
  assert.equal(r.solutions.answers['24'], 'b');
  assert.equal(r.meta.is_free, true);
  assert.doesNotMatch(JSON.stringify(r.content), /"answer"|"evidence"|"lure"|"cohesion"/);
  assert.equal(answerKeyOf('lesen', r.solutions, 'c1', 'telc'), 'cafbhd abcdea +-x+-x+-x+- b');
});

test('Lesen: sentences out of order, a paragraph never used, too few x', () => {
  const s1 = c1Lesen();
  [s1.teil1.sentences.a, s1.teil1.sentences.b] = [s1.teil1.sentences.b, s1.teil1.sentences.a];
  assert.match(conv(s1, 'lesen').errors.join('\n'), /alphabetical order/);
  const s2 = c1Lesen();
  s2.teil2.items[4].answer = 'a'; s2.teil2.items[4].evidence = 'Beleg a.'; s2.teil2.items[4].lure = null;
  assert.match(conv(s2, 'lesen').errors.join('\n'), /paragraph e answers no question/);
  const s3 = c1Lesen();
  Object.assign(s3.teil3.items[2], { answer: '+', paragraph: 3, evidence: 'Absatz 3 sagt Beleg 3.', lure: undefined });
  assert.match(conv(s3, 'lesen').errors.join('\n'), /answer "x" must be used at least 3 times/);
});

test('Sprachbausteine: one text, 22 gaps with four options', () => {
  const r = conv(c1Sprachbausteine(), 'sprachbausteine');
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.parts.length, 1);
  assert.equal(r.content.parts[0].kind, 'gap_options');
  assert.equal(r.content.parts[0].items[0].options.length, 4);
  assert.equal(Object.values(r.solutions.weights).reduce((a, b) => a + b, 0), 22);
  const bad = c1Sprachbausteine();
  bad.items[3].answer = 'e';
  assert.match(conv(bad, 'sprachbausteine').errors.join('\n'), /item 28: answer "e"/);
});

test('Hören: matching, MC and notes; clock from the recordings; notes solutions server-side only', () => {
  const r = conv(c1Hoeren(), 'hoeren');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.content.parts.map((p) => p.kind), ['listen_match', 'listen_mc', 'listen_notes']);
  assert.equal(r.content.durationMinutes, 39);
  assert.deepEqual(r.content.parts.map((p) => p.readingSeconds), [60, 180, 60]);
  assert.equal(r.content.parts[0].items[0].speaker, 'Sprecherin 1');
  assert.deepEqual(r.content.parts[2].slides[1].lines[1], { gap: '65' });
  assert.equal(r.solutions.answers['65'].notes, true);
  assert.deepEqual(r.solutions.answers['65'].keyPoints, ['Kernpunkt 65']);
  assert.doesNotMatch(JSON.stringify(r.content), /Kernpunkt|Lösung 65|Variante|"accept"|"reject"/);
  assert.equal(answerKeyOf('hoeren', r.solutions, 'c1', 'telc'), 'acegibdf abcabcabca ✎✎✎✎✎✎✎✎✎✎');
});

test('Hören: wrong speaker number, transfer time, a gap inside a line', () => {
  const s1 = c1Hoeren();
  s1.teil1.audioScript = s1.teil1.audioScript.filter((x) => x.text !== 'Sprecher 2.');
  assert.match(conv(s1, 'hoeren').errors.join('\n'), /must say "Sprecher 2\."/);
  const s2 = c1Hoeren();
  s2.teil3.audioScript.push({ type: 'pause', seconds: 300 });
  assert.match(conv(s2, 'hoeren').errors.join('\n'), /ends with "Ende des Subtests Hörverstehen\."/);
  const s3 = c1Hoeren();
  s3.teil3.slides[1].lines[1] = 'Wert: {65}';
  assert.match(conv(s3, 'hoeren').errors.join('\n'), /a gap must be a line of its own/);
});

test('Schreiben: two themes, one text of ca. 350 words, 48 points', () => {
  const r = conv(c1Schreiben(), 'schreiben');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.content.themes.map((t) => t.key), ['1', '2']);
  assert.equal(r.content.durationMinutes, 70);
  assert.equal(r.content.parts[0].targetWords, 350);
  assert.doesNotMatch(JSON.stringify(r.content), /E1 1|daneben/);
  assert.equal(r.solutions.maxPoints, 48);
});

test('Sprechen: presentation, summary, quote discussion; age in years as a voice group', () => {
  const r = conv(c1Sprechen(), 'sprechen');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.content.parts.map((p) => p.kind), ['presentation', 'discussion_quote']);
  assert.equal(r.content.parts[0].topics.map((t) => t.key).join(), 'A1,A2');
  assert.equal(r.content.parts[0].partner.topic.key, 'B1');
  assert.equal(r.content.pruefer.voice, 'marin');
  assert.equal(r.solutions.partner.age, 'jung');
  assert.equal(r.meta.is_free, false);
  assert.doesNotMatch(JSON.stringify(r.content), /Wort10 |answerSnippets|partnerMaterial/);
  const bad = c1Sprechen();
  bad.interlocutor.t1B_candidate = bad.interlocutor.t1B_candidate.replace('seiner', 'ihrer');
  bad.interlocutor.t2 = 'Frau Muster sagt …';
  const e = conv(bad, 'sprechen').errors.join('\n');
  assert.match(e, /partner is male/);
  assert.match(e, /interlocutor\.t2/);
});

test('clone keeps fixtures independent', () => {
  const a = c1Lesen();
  const b = clone(a);
  b.teil1.title = 'x';
  assert.notEqual(a.teil1.title, 'x');
});

test('format notes: an "x" item may name its paragraph with the misleading place as evidence; any infoType word', () => {
  const s = c1Lesen();
  Object.assign(s.teil3.items[2], { paragraph: 3, evidence: 'Absatz 3 sagt Beleg 3.', lure: undefined });
  assert.deepEqual(conv(s, 'lesen').errors, []);
  s.teil3.items[2].evidence = 'nicht da';
  assert.match(conv(s, 'lesen').errors.join('\n'), /item 15: evidence not found word for word in paragraph 3/);
  const h = c1Hoeren();
  h.teil3.items[0].infoType = 'mondphase';
  assert.deepEqual(conv(h, 'hoeren').errors, []);
});

test('Sprechen: the candidate may have sheet B or C; questions to the candidate on that sheet', () => {
  const s = c1Sprechen();
  s.candidateSheet = 'C';
  s.teil1A.followUpQuestionsToCandidate = { C1: ['q1?', 'q2?', 'q3?'], C2: ['q1?', 'q2?', 'q3?'] };
  s.interlocutor.start = 'Guten Tag. Ich heiße Muster und leite heute Ihre Prüfung.';
  const r = conv(s, 'sprechen');
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.parts[0].topics.map((t) => t.key).join(), 'C1,C2');
  s.teil1A.partner.sheet = 'C';
  assert.match(conv(s, 'sprechen').errors.join('\n'), /not the candidate's sheet/);
});

test('Lesen Teil 1: a distractor may tempt into more than one gap', () => {
  const s = c1Lesen();
  s.teil1.distractors.e.lureGap = '1 (ve 2)';
  assert.deepEqual(conv(s, 'lesen').errors, []);
  s.teil1.distractors.e.lureGap = '9';
  assert.match(conv(s, 'lesen').errors.join('\n'), /lureGap "9" is not a gap/);
});
