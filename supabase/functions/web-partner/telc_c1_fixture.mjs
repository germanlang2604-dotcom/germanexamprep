// A made-up telc C1 Sprechen module for the tests (no real content).
import { convertTelcC1Sprechen } from '../../../scripts/content/telc_c1_sprechen.mjs';

const presentation = Array.from({ length: 380 }, (_, i) => (i % 12 === 11 ? 'Ende.' : 'Wort')).join(' ');
const sheet = (s) => [{ key: `${s}1`, text: `Thema ${s}1? Berichten Sie!` }, { key: `${s}2`, text: `Thema ${s}2? Erzählen Sie!` }];
const mat = (k) => ({ stance: `Haltung ${k}`, opening: `Eröffnung ${k}.`, arguments: [`Argument ${k} eins`, `Argument ${k} zwei`, `Argument ${k} drei`], counterArguments: ['Einwand eins', 'Einwand zwei'], examples: ['Beispiel eins', 'Beispiel zwei'] });
export const telcC1SprechenSource = () => ({
  exam: 1, module: 'sprechen',
  timing: { prepMinutes: 20, teil1A: 3, teil1B: 2, teil2: 6, totalMinutes: 16 },
  interlocutorName: 'Frau Muster', interlocutorGender: 'f', interlocutorAge: 'mittel', candidateSheet: 'A',
  teil1A: {
    title: 'Präsentation', rubric: 'Halten Sie ein Kurzreferat.',
    sheets: { A: sheet('A'), B: sheet('B'), C: sheet('C') },
    partner: {
      name: 'Timo', gender: 'm', age: '34', role: 'Tischler', sheet: 'B', topicKey: 'B2', presentation,
      mainPoints: ['p1', 'p2', 'p3'],
      answerSnippets: Array.from({ length: 6 }, (_, i) => ({ topic: `Frage ${i + 1}`, answer: `Antwort ${i + 1} von Timo.` })),
    },
    followUpQuestionsToCandidate: { A1: ['Wer hat Ihnen das erzählt?', 'q2?', 'q3?'], A2: ['Warum gerade dieses Ereignis?', 'q2?', 'q3?'] },
  },
  teil1B: { title: 'Zusammenfassung', rubric: 'Fassen Sie zusammen.', partnerSummaryPhrases: ['Sie haben über … gesprochen.', 's2', 's3'] },
  teil2: {
    title: 'Diskussion', situation: 'Sie unterhalten sich mit Freunden.',
    quotes: [{ key: 'Z1', text: 'Zitat eins.' }, { key: 'Z2', text: 'Zitat zwei.' }, { key: 'Z3', text: 'Zitat drei.' }],
    tasks: ['t1', 't2', 't3', 't4'], partnerMaterial: { Z1: mat('Z1'), Z2: mat('Z2'), Z3: mat('Z3') },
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
});
export function telcC1SprechenModule() {
  return convertTelcC1Sprechen(telcC1SprechenSource(), { provider: 'telc', level: 'c1', mediaPath: 'telc/c1/' + 'S'.repeat(32) + '/' });
}
