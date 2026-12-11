// A made-up telc B2 Sprechen module for the tests (no real content).
import { convertTelcSprechen } from '../../../scripts/content/telc_b2_sprechen.mjs';

const talk = Array.from({ length: 180 }, (_, i) => (i % 12 === 11 ? 'Ende.' : 'Wort')).join(' ');
export const telcSprechenSource = () => ({
  exam: 1, module: 'sprechen',
  kennenlernen: { rubric: 'Stellen Sie sich vor.', scored: false, partnerIntro: 'Guten Tag, ich heiße Jonas und studiere Informatik. Und was machen Sie?' },
  teil1: {
    title: 'Über Erfahrungen sprechen', rubric: 'Wählen Sie ein Thema.',
    topics: Array.from({ length: 7 }, (_, i) => ({ key: `t${i + 1}`, text: `Thema ${i + 1}`, cues: ['wann?', 'wo?'] })),
    partner: { name: 'Jonas', gender: 'm', age: 'jung', role: 'Student', topicKey: 't3', talk },
    followUpQuestions: ['Wie lange hat das gedauert?', 'F2?', 'F3?', 'F4?', 'F5?', 'F6?'],
  },
  teil2: {
    title: 'Diskussion', rubric: 'Diskutieren Sie.', headline: 'Homeoffice für alle?', subheadline: 'Unterzeile', text: 'Der Text zur Diskussion.',
    partnerStance: 'contra', arguments: { pro: ['Pro Argument eins', 'p2', 'p3'], contra: ['Kontakte zu Kollegen fehlen', 'Grenze zwischen Arbeit und Freizeit verschwimmt', 'Technik zu Hause fehlt'] },
    partnerExperience: 'Meine Schwester arbeitet seit zwei Jahren zu Hause.', solutions: ['zwei Tage im Büro', 's2', 's3'],
  },
  teil3: {
    title: 'Gemeinsam etwas planen', task: 'Planen Sie ein Abschiedsfest für eine Kollegin.',
    partnerSuggestions: ['Wir könnten im Park grillen.', 'v2', 'v3', 'v4', 'v5', 'v6'], partnerObjections: ['Das ist zu teuer.', 'e2', 'e3'],
    agreementExample: 'Also feiern wir am Freitag im Park.',
  },
  interlocutor: { start: 'Guten Tag.', t1A: 'Bitte erzählen Sie.', t1Questions: 'Jonas, haben Sie Fragen?', t1B: 'Jetzt erzählt Jonas.', t1AQuestions: 'Ihre Fragen bitte.', t2: 'Teil 2.', t3: 'Teil 3.', end: 'Danke.' },
  interlocutorHelp: { t1: ['Erzählen Sie mehr.'], t2: ['Was meinen Sie?'], t3: ['Haben Sie einen Vorschlag?'] },
});
export function telcSprechenModule() {
  return convertTelcSprechen(telcSprechenSource(), { provider: 'telc', level: 'b2', mediaPath: 'telc/b2/' + 'S'.repeat(32) + '/' });
}
