// telc Deutsch B2 converter tests on a made-up exam (no real content in the repo).
//   node --test scripts/content/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertModule, fileInfo, withFileInfo } from './modules.mjs';
import { weightsOf, TELC_B2_MAX } from './telc_b2_common.mjs';

const mediaPath = 'telc/b2/' + 'T'.repeat(32) + '/';
const abc = { a: 'Wort a', b: 'Wort b', c: 'Wort c' };
const sentence = (n) => `Das ist der Beleg Nummer ${n} im Text.`;

export function telcLesen() {
  const t1Answers = ['c', 'a', 'h', 'e', 'j'];
  const t3Answers = ['b', 'x', 'd', 'a', 'k', 'f', 'l', 'c', 'h', 'g'];
  return {
    timing: { blockMinutes: 90, block: ['lesen', 'sprachbausteine'] },
    teil1: {
      rubric: 'Lesen Sie die Überschriften a–j und die Texte 1–5.',
      headings: Object.fromEntries('abcdefghij'.split('').map((k) => [k, `Überschrift ${k}`])),
      texts: [1, 2, 3, 4, 5].map((n) => ({ id: n, text: `Erster Absatz ${n}.\n\n${sentence(n)}` })),
      items: t1Answers.map((a, i) => ({ id: i + 1, answer: a, evidence: sentence(i + 1), trap: 't' })),
      distractors: Object.fromEntries('bdfgi'.split('').map((k) => [k, 'passt nicht'])),
    },
    teil2: {
      rubricText: 'Lesen Sie die beiden Texte.', rubricItems: 'Aufgaben 6–10.',
      articles: [{ title: 'Artikel A', text: `Absatz A.\n\n${sentence(6)} ${sentence(7)}` }, { title: 'Artikel B', text: `${sentence(8)} ${sentence(9)} ${sentence(10)}` }],
      items: [6, 7, 8, 9, 10].map((n, i) => ({ id: n, stem: `Frage ${n}`, options: { a: 'A', b: 'B', c: 'C' }, answer: 'abc'[i % 3], evidence: sentence(n), trap: 't' })),
    },
    teil3: {
      rubric: 'Lesen Sie die Situationen 11–20 und die Anzeigen a–l.',
      situations: Array.from({ length: 10 }, (_, i) => ({ id: 11 + i, text: `Situation ${11 + i}` })),
      infoTexts: Object.fromEntries('abcdefghijkl'.split('').map((k) => [k, { title: `Anzeige ${k}`, text: `Angebot ${k}: ${sentence(k)}`, contact: `www.${k}.de` }])),
      items: t3Answers.map((a, i) => (a === 'x'
        ? { id: 11 + i, answer: 'x', evidence: '', lure: 'Anzeige e', trap: 't' }
        : { id: 11 + i, answer: a, evidence: sentence(a), trap: 't' })),
      unused: ['e', 'i', 'j'],
    },
  };
}

export function telcSprachbausteine() {
  const box = ['ALS', 'BEVOR', 'DAMIT', 'DESHALB', 'NACHDEM', 'OBWOHL', 'OFT', 'SEIT', 'SOGAR', 'SONDERN', 'TROTZDEM', 'WEIL', 'WENN', 'WOBEI', 'ZWAR'];
  const t2Answers = ['c', 'l', 'f', 'a', 'n', 'k', 'b', 'h', 'd', 'o'];
  return {
    teil1: {
      rubric: 'Lesen Sie den Text und schließen Sie die Lücken 21–30.',
      text: Array.from({ length: 10 }, (_, i) => `Satz [${21 + i}] weiter.`).join(' '),
      items: Array.from({ length: 10 }, (_, i) => ({ id: 21 + i, options: abc, answer: 'abc'[i % 3], evidence: 'Grammatik', structure: 'Präposition', trap: 't' })),
    },
    teil2: {
      rubric: 'Lesen Sie den Text und schließen Sie die Lücken 31–40.', title: 'Ein Brief',
      text: Array.from({ length: 10 }, (_, i) => `Teil [${31 + i}] Ende.`).join('\n\n'),
      box: Object.fromEntries('abcdefghijklmno'.split('').map((k, i) => [k, box[i]])),
      items: t2Answers.map((a, i) => ({ id: 31 + i, answer: a, evidence: 'Konnektor', structure: 'Konjunktion', trap: 't' })),
      unused: ['e', 'g', 'i', 'j', 'm'],
    },
  };
}

const speakers = [{ label: 'Sprecher', gender: 'm', age: 'mittel' }, { label: 'Anna', name: 'Anna', gender: 'f', age: 'jung' }];
const script = (teil) => [
  { type: 'say', speaker: 'Sprecher', text: `Hörverstehen, Teil ${teil}. Sie hören …` },
  { type: 'pause', seconds: 30 }, { type: 'sfx', desc: 'signal', seconds: 1 },
  { type: 'say', speaker: 'Anna', text: 'Text.' },
];
export function telcHoeren() {
  const said = (n) => `Satz ${n} wurde gesagt.`;
  return {
    teil1: {
      situation: 'Nachrichten', rubric: 'Sie hören fünf Nachrichten.', readingNote: 'Sie haben 30 Sekunden Zeit.',
      optionLabels: { r: 'richtig', f: 'falsch' }, speakers,
      transcript: [
        { speaker: 'Anna', text: 'Nachrichten.' },
        ...[41, 42, 43, 44, 45].map((n, i) => ({ news: i + 1, item: n, speaker: 'Anna', text: `Meldung ${n}. ${said(n)}` })),
        { news: 6, item: null, speaker: 'Anna', text: 'Zum Schluss das Wetter.' },
      ],
      audioScript: script(1),
      items: [41, 42, 43, 44, 45].map((n, i) => ({ id: n, statement: `Aussage ${n}`, answer: i % 2 ? 'f' : 'r', evidence: said(n), trap: 't' })),
    },
    teil2: {
      situation: 'Interview', rubric: 'Sie hören ein Interview.', readingNote: 'Sie haben 60 Sekunden Zeit.',
      optionLabels: { r: 'richtig', f: 'falsch' }, speakers,
      transcript: Array.from({ length: 10 }, (_, i) => ({ speaker: i % 2 ? 'Anna' : 'Sprecher', text: said(46 + i) })),
      audioScript: script(2),
      items: Array.from({ length: 10 }, (_, i) => ({ id: 46 + i, statement: `Aussage ${46 + i}`, answer: i % 3 ? 'r' : 'f', evidence: said(46 + i), trap: 't' })),
    },
    teil3: {
      situation: 'Ansagen', rubric: 'Sie hören fünf kurze Texte.',
      optionLabels: { r: 'richtig', f: 'falsch' },
      speakers: [...speakers, { label: 'Anrufer', gender: 'm', age: 'älter', channel: 'telefon' }],
      texts: [56, 57, 58, 59, 60].map((n) => ({ item: n, context: `Sie hören eine Nachricht auf dem Anrufbeantworter (${n}).`, speaker: 'Anrufer', text: `Hallo. ${said(n)} Tschüss.` })),
      audioScript: script(3),
      items: [56, 57, 58, 59, 60].map((n, i) => ({ id: n, statement: `Aussage ${n}`, answer: i % 2 ? 'r' : 'f', evidence: said(n), trap: 't' })),
    },
  };
}

const aufgabe = (type) => ({
  type, intro: 'Sie haben folgende Anzeige gelesen.',
  ad: { title: 'Sprachreise', slogan: 'Lernen am Meer', body: 'Zwei Wochen Kurs', price: '990 €', email: 'info@example.org' },
  task: 'Schreiben Sie eine E-Mail an die Firma.', pointsRule: 'Wählen Sie dafür drei der vier Punkte aus.',
  points: ['Punkt 1', 'Punkt 2', 'Punkt 3', 'Punkt 4'], planning: 'Überlegen Sie sich eine passende Reihenfolge.',
  minWords: 150, expectations: ['erwartet 1', 'erwartet 2', 'erwartet 3', 'erwartet 4'],
  situierungVerfehlt: ['Brief an einen Freund statt an die Firma'],
});
export const telcSchreiben = () => ({
  minutes: 30, general: 'Wählen Sie Aufgabe A oder Aufgabe B.',
  aufgabeA: aufgabe('Bitte um Informationen'), aufgabeB: aufgabe('Beschwerde'),
});

const talk = Array.from({ length: 180 }, (_, i) => (i % 12 === 11 ? 'Ende.' : 'Wort')).join(' ');
export const telcSprechen = () => ({
  kennenlernen: { rubric: 'Stellen Sie sich vor.', scored: false, partnerIntro: 'Hallo, ich bin Jonas. Und Sie?' },
  teil1: {
    title: 'Über Erfahrungen sprechen', rubric: 'Wählen Sie ein Thema.',
    topics: Array.from({ length: 7 }, (_, i) => ({ key: `t${i + 1}`, text: `Thema ${i + 1}`, cues: ['wann?', 'wo?'] })),
    partner: { name: 'Jonas', gender: 'm', age: 'jung', role: 'Student', topicKey: 't3', talk },
    followUpQuestions: ['F1?', 'F2?', 'F3?', 'F4?', 'F5?', 'F6?'],
  },
  teil2: {
    title: 'Diskussion', rubric: 'Diskutieren Sie.', headline: 'Schlagzeile', subheadline: 'Unterzeile', text: 'Der Text zur Diskussion.',
    partnerStance: 'pro', arguments: { pro: ['p1', 'p2', 'p3'], contra: ['c1', 'c2', 'c3'] },
    partnerExperience: 'Ich habe erlebt …', solutions: ['s1', 's2', 's3'],
  },
  teil3: {
    title: 'Gemeinsam etwas planen', task: 'Planen Sie ein Fest.',
    partnerSuggestions: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'], partnerObjections: ['e1', 'e2', 'e3'], agreementExample: 'Wir machen es so.',
  },
  interlocutor: { start: 'Guten Tag. Mein Name ist Herr Wiegand.', t1A: 'Bitte erzählen Sie.', t1Questions: 'Jonas, fragen Sie nach.', t1B: 'Jetzt Jonas.', t1AQuestions: 'Fragen Sie Jonas.', t2: 'Teil 2, Jonas beginnt.', t3: 'Teil 3.', end: 'Vielen Dank. Die Prüfung ist beendet. Das Ergebnis wird Ihnen in wenigen Wochen mitgeteilt.' },
  interlocutorHelp: { t1: ['Erzählen Sie mehr.'], t2: ['Was meinen Sie?'], t3: ['Haben Sie einen Vorschlag?'] },
});

const run = (src, file) => convertModule(withFileInfo(src, file), file, { ...fileInfo(file), mediaPath });

test('file names: telc_b2_examN_<module>.json and goethe-b2-examN-<module>.json', () => {
  assert.deepEqual(fileInfo('content-src/telc_b2_exam1_sprachbausteine.json'), { provider: 'telc', level: 'b2', exam: 1, module: 'sprachbausteine' });
  assert.deepEqual(fileInfo('goethe-c1-exam3-hoeren.json'), { provider: 'goethe', level: 'c1', exam: 3, module: 'hoeren' });
  assert.deepEqual(withFileInfo({ teil1: {} }, 'telc_b2_exam2_lesen.json').exam, 2);
});

test('weights: Lesen 75, Sprachbausteine 30, Hören 75', () => {
  const sum = (m) => Object.values(weightsOf(m)).reduce((a, b) => a + b, 0);
  assert.equal(sum('lesen'), 75);
  assert.equal(sum('sprachbausteine'), 30);
  assert.equal(sum('hoeren'), 75);
  assert.equal(weightsOf('lesen')['11'], 2.5);
  assert.equal(weightsOf('hoeren')['50'], 2.5);
  assert.equal(TELC_B2_MAX.schreiben + TELC_B2_MAX.lesen + TELC_B2_MAX.sprachbausteine + TELC_B2_MAX.hoeren, 225);
});

test('Lesen: three Teile, 20 items, 90-minute block, free in Exam 1, no answers in content', () => {
  const r = run(telcLesen(), 'telc_b2_exam1_lesen.json');
  assert.deepEqual(r.errors, []);
  assert.equal(r.meta.provider, 'telc');
  assert.equal(r.meta.is_free, true);
  assert.deepEqual(r.content.parts.map((p) => p.kind), ['match_headings', 'mc_articles', 'match_ads']);
  assert.equal(r.content.durationMinutes, 90);
  assert.deepEqual(r.content.block, { minutes: 90, modules: ['lesen', 'sprachbausteine'] });
  assert.equal(r.content.parts[0].headings.length, 10);
  assert.equal(r.content.parts[0].texts[0].paragraphs.length, 2);
  assert.equal(r.content.parts[2].ads.length, 12);
  assert.equal(r.content.parts[2].noneKey, 'x');
  assert.equal(r.solutions.answers['12'], 'x');
  assert.equal(r.solutions.weights['1'], 5);
  const cj = JSON.stringify(r.content);
  for (const k of ['"answer"', '"evidence"', '"trap"', '"lure"', '"unused"', '"distractors"']) assert.equal(cj.includes(k), false, k);
  assert.equal(run(telcLesen(), 'telc_b2_exam2_lesen.json').meta.is_free, false);
});

test('Lesen: checks catch a heading used twice, an ad used twice, wrong unused list, evidence not in the text', () => {
  const s = telcLesen();
  s.teil1.items[1].answer = 'c';
  s.teil3.items[3].answer = 'b';
  s.teil3.unused = ['e'];
  s.teil2.items[0].evidence = 'gibt es nicht';
  const e = run(s, 'telc_b2_exam1_lesen.json').errors.join('\n');
  assert.match(e, /Teil 1: each heading may be used only once/);
  assert.match(e, /Teil 3: each ad may be used only once/);
  assert.match(e, /Teil 3: unused/);
  assert.match(e, /Teil 2 item 6: evidence not found/);
  const x = telcLesen();
  x.teil3.items[1].evidence = 'etwas';
  assert.match(run(x, 'telc_b2_exam1_lesen.json').errors.join('\n'), /an "x" answer has no evidence/);
});

test('Sprachbausteine: two Teile, 20 items, box of 15 words, 1.5 points each', () => {
  const r = run(telcSprachbausteine(), 'telc_b2_exam1_sprachbausteine.json');
  assert.deepEqual(r.errors, []);
  assert.equal(r.meta.module, 'sprachbausteine');
  assert.equal(r.meta.is_free, true);
  assert.equal(r.content.type, 'sprachbausteine');
  assert.deepEqual(r.content.parts[0].paragraphs.flat().filter((x) => x.gap).map((x) => x.gap)[0], '21');
  assert.equal(r.content.parts[1].box.length, 15);
  assert.equal(r.content.parts[1].box[0].text, 'ALS');
  assert.equal(r.solutions.weights['40'], 1.5);
  assert.equal(JSON.stringify(r.content).includes('"structure"'), false);
});

test('extra quotes are checked; German order puts ÜBER before UNTER (Ü = U); an ad may give a web address', () => {
  const l = telcLesen();
  l.teil1.items[0].evidenceAlso = ['Erster Absatz 1.'];
  l.teil3.items[1].lureAlso = ['Angebot e:'];
  assert.deepEqual(run(l, 'telc_b2_exam1_lesen.json').errors, []);
  l.teil1.items[0].evidenceAlso = ['steht nirgends'];
  assert.match(run(l, 'telc_b2_exam1_lesen.json').errors.join(), /"steht nirgends…" not found/);
  const sb = telcSprachbausteine();
  sb.teil2.box = { ...sb.teil2.box, l: 'ÜBER', m: 'UNTER', n: 'WENN', o: 'ZWAR' }; // …, TROTZDEM, ÜBER, UNTER, …
  assert.equal(run(sb, 'telc_b2_exam1_sprachbausteine.json').errors.some((e) => /alphabetical/.test(e)), false);
  const w = telcSchreiben();
  delete w.aufgabeB.ad.email;
  w.aufgabeB.ad.web = 'www.example.org';
  const r = run(w, 'telc_b2_exam1_schreiben.json');
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.tasks[1].ad.web, 'www.example.org');
});

test('Sprachbausteine: checks catch a word used twice, a box out of order or in lower case, a missing gap', () => {
  const s = telcSprachbausteine();
  s.teil2.items[1].answer = 'c';
  s.teil2.box.a = 'zwar';
  s.teil1.text = s.teil1.text.replace('[25]', '');
  const e = run(s, 'telc_b2_exam1_sprachbausteine.json').errors.join('\n');
  assert.match(e, /each word may be used only once/);
  assert.match(e, /must be in capitals/);
  assert.match(e, /alphabetical order/);
  assert.match(e, /marker \[25\] appears 0 times/);
});

test('Hören: three Teile, 20 items r/f, heard once; Teil 3 context and transcripts only in solutions', () => {
  const r = run(telcHoeren(), 'telc_b2_exam1_hoeren.json');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.content.parts.map((p) => p.audio), ['horen_teil1.m4a', 'horen_teil2.m4a', 'horen_teil3.m4a']);
  assert.deepEqual(r.content.parts.map((p) => p.plays), [1, 1, 1]);
  assert.deepEqual(r.content.parts[0].options.map((o) => o.key), ['r', 'f']);
  assert.equal(r.content.parts[2].readingNote, undefined);
  assert.equal(r.content.parts[0].items[0].kind, 'rf');
  assert.equal(r.content.parts[0].task, 'Sie hören fünf Nachrichten. Sie haben 30 Sekunden Zeit.');
  const cj = JSON.stringify(r.content);
  assert.equal(cj.includes('Anrufbeantworter'), false);
  assert.equal(cj.includes('"transcript"'), false);
  assert.equal(r.solutions.transcripts.teil3[0].context.includes('Anrufbeantworter'), true);
  assert.equal(Object.values(r.solutions.weights).reduce((a, b) => a + b, 0), 75);
  // Clock: 20 minutes without the recordings' length; with it, that + 10 s rounded up.
  assert.equal(r.content.durationMinutes, 20);
  const timed = convertModule(withFileInfo(telcHoeren(), 'telc_b2_exam1_hoeren.json'), 'x', { provider: 'telc', level: 'b2', mediaPath, audioSeconds: 1108 });
  assert.equal(timed.content.durationMinutes, 19); // 18:28 + 10 s
  const bad = telcHoeren();
  bad.teil1.transcript[0].news = 9;
  assert.match(run(bad, 'telc_b2_exam1_hoeren.json').errors.join('\n'), /news must be numbers 1–6/);
});

test('Hören: checks catch the exam name in the recording, a wrong start, an undeclared speaker, a missing context', () => {
  const s = telcHoeren();
  s.teil1.audioScript[0].text = 'telc Deutsch B2, Übungstest 1. Hörverstehen, Teil 1.';
  s.teil2.transcript[0].speaker = 'Unbekannt';
  s.teil3.texts[0].context = '';
  const e = run(s, 'telc_b2_exam1_hoeren.json').errors.join('\n');
  assert.match(e, /the exam name must not be spoken/);
  assert.match(e, /must start "Hörverstehen, Teil 1\."/);
  assert.match(e, /speaker "Unbekannt" not declared/);
  assert.match(e, /Teil 3 item 56: context sentence missing/);
});

test('Schreiben: tasks A and B shown, 30 minutes, at least 150 words; expectations only in solutions', () => {
  const r = run(telcSchreiben(), 'telc_b2_exam1_schreiben.json');
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.durationMinutes, 30);
  assert.deepEqual(r.content.tasks.map((t) => t.key), ['A', 'B']);
  assert.equal(r.content.parts[0].minWords, 150);
  assert.equal(r.content.maxPoints, 45);
  assert.equal(JSON.stringify(r.content).includes('erwartet'), false);
  assert.equal(JSON.stringify(r.content).includes('Freund statt'), false);
  assert.deepEqual(r.solutions.expectations.B, ['erwartet 1', 'erwartet 2', 'erwartet 3', 'erwartet 4']);
  const bad = telcSchreiben();
  bad.aufgabeB.points.pop();
  bad.aufgabeA.situierungVerfehlt = [];
  const e = run(bad, 'telc_b2_exam1_schreiben.json').errors.join('\n');
  assert.match(e, /Aufgabe B: exactly 4 points/);
  assert.match(e, /Aufgabe A: situierungVerfehlt/);
});

test('Sprechen: Kennenlernen + three Teile; partner story, questions and arguments only in solutions; not free', () => {
  const r = run(telcSprechen(), 'telc_b2_exam1_sprechen.json');
  assert.deepEqual(r.errors, []);
  assert.equal(r.meta.is_free, false);
  assert.deepEqual(r.content.parts.map((p) => p.kind), ['kennenlernen', 'experience', 'discussion', 'planning']);
  assert.equal(r.content.parts[0].scored, false);
  assert.equal(r.content.parts[1].topics.length, 7);
  assert.equal(r.content.parts[1].partner.topic.text, 'Thema 3');
  assert.equal(r.content.parts[2].starts, 'partner');
  assert.equal(r.content.parts[3].starts, 'candidate');
  assert.equal(r.content.pruefer.lines.t1A.file, 'pruefer_t1A.m4a');
  // The web result is shown at once: no "Das Ergebnis wird Ihnen … mitgeteilt".
  assert.equal(r.content.pruefer.lines.end.text, 'Vielen Dank. Die Prüfung ist beendet.');
  assert.equal(r.content.pruefer.voice, 'cedar'); // Mein Name ist Herr Wiegand
  const cj = JSON.stringify(r.content);
  for (const k of ['"talk"', 'F1?', '"arguments"', 'v1', 'Was meinen Sie?', '"solutions"']) assert.equal(cj.includes(k), false, k);
  assert.equal(r.solutions.followUpQuestions.length, 6);
  assert.equal(r.solutions.partnerIntro, 'Hallo, ich bin Jonas. Und Sie?');
  assert.equal(JSON.stringify(r.content).includes('ich bin Jonas'), false);
  assert.equal(r.solutions.criteria.reduce((n, c) => n + c.max, 0), 25);
  const bad = telcSprechen();
  bad.teil1.partner.talk = 'zu kurz';
  bad.teil2.partnerStance = 'dafür';
  bad.teil1.partner.topicKey = 'nein';
  delete bad.interlocutor.t3;
  bad.interlocutor.start = 'Guten Tag.';
  const e = run(bad, 'telc_b2_exam1_sprechen.json').errors.join('\n');
  assert.match(e, /partner talk should have 170–200 words/);
  assert.match(e, /topicKey "nein"/);
  assert.match(e, /interlocutor\.t3 missing/);
  assert.match(e, /Mein Name ist Frau/);
  assert.match(e, /partnerStance must be "pro" or "contra"/);
});

test('telc levels without converters are refused', () => {
  assert.match(run(telcLesen(), 'telc_a1_exam1_lesen.json').errors.join(''), /telc level must be one of b2, c1/);
});
