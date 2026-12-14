// Sample tasks for the exam guides (German and English pages). Our own short
// examples in the format of each part, not official exam material: the task
// texts are German, as in the exam; instructions and explanations follow the
// page language.
import type { ExamId } from './site';

export interface SampleItem {
  /** The part, e.g. "Leseverstehen, Teil 1". */
  part: string;
  /** The instruction, in the page language. */
  task: string;
  /** What the candidate reads or hears (German). */
  text: string;
  /** Answer choices (German), if any. */
  options?: string[];
  /** The answer and why, in the page language. */
  answer: string;
}

type Copy = { de: SampleItem[]; en: SampleItem[] };

const A1_HOEREN = 'Frau: Entschuldigung, beginnt der Deutschkurs heute um neun Uhr?\nMann: Nein, heute erst um halb zehn. Der Raum ist bis neun Uhr dreißig besetzt.';
const A1_LESEN = 'Liebe Anna,\nich bin heute Abend nicht zu Hause, ich muss lange arbeiten. Den Schlüssel bekommst du bei Frau Weber im ersten Stock.\nBis morgen!\nTom';
const A2_HOEREN = 'Guten Tag, hier ist die Zahnarztpraxis Dr. Lenz. Ihr Termin am Montag muss leider ausfallen. Können Sie am Mittwoch um 15 Uhr kommen? Bitte rufen Sie uns kurz zurück. Vielen Dank.';
const A2_LESEN = 'Liebe Nachbarinnen und Nachbarn,\nam Samstag, den 14. Juni, feiern wir ab 16 Uhr unser Hoffest. Bitte bringen Sie einen Salat oder einen Kuchen mit. Getränke kauft die Hausverwaltung.\nIhr Hausfest-Team';
const B1_LESEN = 'Immer mehr Städte stellen Leihfahrräder auf, die man per App für wenige Minuten mieten kann. Auch in unserer Stadt nutzen inzwischen viele Menschen das Angebot, vor allem auf dem Weg zur Arbeit oder zur Universität.';
const B1_SB = 'Sehr geehrte Damen und Herren,\nich interessiere mich (1) ___ Ihren Abendkurs „Deutsch im Beruf“. Könnten Sie mir bitte mitteilen, (2) ___ der nächste Kurs beginnt?';
const DTZ_HOEREN = 'Hallo Frau Yilmaz, hier ist die Hausverwaltung Becker. Der Techniker für Ihre Heizung kommt leider nicht am Dienstag, sondern erst am Donnerstag, zwischen acht und zwölf Uhr. Bitte seien Sie zu Hause. Danke!';
const DTZ_LESEN = 'Hinweistafel im Rathaus:\nErdgeschoss: Bürgerbüro (Personalausweis, Reisepass, Anmeldung)\n1. Stock: Standesamt (Heirat, Geburt)\n2. Stock: Ausländerbehörde (Aufenthaltstitel)';
const G_B1_LESEN = 'Letzten Sommer habe ich zum ersten Mal Urlaub auf einem Bauernhof gemacht. Eigentlich wollte ich nur eine Woche bleiben, aber es hat mir so gut gefallen, dass ich verlängert habe. Morgens habe ich beim Füttern der Tiere geholfen, nachmittags war ich meistens am See.';
const G_B1_HOEREN = 'Liebe Fahrgäste, wegen Bauarbeiten fährt die Linie 5 heute nur bis zum Hauptbahnhof. Bitte steigen Sie dort in den Bus 12 Richtung Stadion um. Wir bitten um Ihr Verständnis.';

export const SAMPLES: Partial<Record<ExamId, Copy>> = {
  'telc-a1': {
    de: [
      { part: 'Hören, Teil 1', task: 'Sie hören ein kurzes Gespräch. Kreuzen Sie an: a, b oder c. Wann beginnt der Deutschkurs heute?', text: A1_HOEREN, options: ['a) um 9.00 Uhr', 'b) um 9.30 Uhr', 'c) um 10.00 Uhr'], answer: 'b) Der Kurs beginnt heute erst um halb zehn, weil der Raum besetzt ist. In der Prüfung hören Sie jedes Gespräch zweimal.' },
      { part: 'Lesen, Teil 1', task: 'Lesen Sie die Nachricht. Ist die Aussage richtig oder falsch? „Anna bekommt den Schlüssel von Frau Weber.“', text: A1_LESEN, answer: 'Richtig. Tom schreibt: „Den Schlüssel bekommst du bei Frau Weber.“ Zu jeder Nachricht gibt es mehrere solcher Aussagen.' },
    ],
    en: [
      { part: 'Hören, Teil 1', task: 'You hear a short conversation. Choose a, b or c: when does the German course start today?', text: A1_HOEREN, options: ['a) um 9.00 Uhr', 'b) um 9.30 Uhr', 'c) um 10.00 Uhr'], answer: 'b) The course starts at half past nine today because the room is busy until then. In the exam you hear each conversation twice.' },
      { part: 'Lesen, Teil 1', task: 'Read the note. Is the statement true (richtig) or false (falsch)? “Anna bekommt den Schlüssel von Frau Weber.”', text: A1_LESEN, answer: 'Richtig (true). Tom writes that Anna can get the key from Frau Weber. Each text comes with several statements like this.' },
    ],
  },
  'telc-a2': {
    de: [
      { part: 'Hören, Teil 1', task: 'Sie hören eine Ansage am Telefon. Ergänzen Sie die Notiz: Neuer Termin am ______ um ______ Uhr.', text: A2_HOEREN, answer: 'Mittwoch, 15 Uhr. Der Termin am Montag fällt aus. Achten Sie bei Telefonansagen besonders auf Tage, Uhrzeiten und Nummern.' },
      { part: 'Lesen', task: 'Lesen Sie den Aushang. Was sollen die Nachbarn mitbringen? Kreuzen Sie an: a, b oder c.', text: A2_LESEN, options: ['a) Getränke', 'b) Salat oder Kuchen', 'c) Geschirr'], answer: 'b) Getränke kauft die Hausverwaltung; mitbringen soll man einen Salat oder einen Kuchen.' },
    ],
    en: [
      { part: 'Hören, Teil 1', task: 'You hear a phone message. Complete the note: new appointment on ______ at ______.', text: A2_HOEREN, answer: 'Mittwoch (Wednesday), 15 Uhr (3 pm). The Monday appointment is cancelled. In phone messages, listen especially for days, times and numbers.' },
      { part: 'Lesen', task: 'Read the notice. What should the neighbours bring? Choose a, b or c.', text: A2_LESEN, options: ['a) Getränke', 'b) Salat oder Kuchen', 'c) Geschirr'], answer: 'b) The management buys the drinks; guests bring a salad or a cake.' },
    ],
  },
  'telc-b1': {
    de: [
      { part: 'Leseverstehen, Teil 1', task: 'Welche Überschrift passt zum Text? (In der Prüfung ordnen Sie fünf Texte zehn Überschriften zu.)', text: B1_LESEN, options: ['a) Die Stadt baut neue Radwege', 'b) Mit dem Leihrad zur Arbeit', 'c) Fahrräder werden immer teurer'], answer: 'b) Der Text beschreibt Leihfahrräder, die viele Menschen auf dem Weg zur Arbeit nutzen. Von neuen Radwegen oder Preisen ist keine Rede.' },
      { part: 'Sprachbausteine, Teil 1', task: 'Welches Wort passt in die Lücke? Wählen Sie a, b oder c.', text: B1_SB, options: ['(1) a) für  b) an  c) auf', '(2) a) wann  b) dass  c) ob'], answer: '(1) a) „sich interessieren für“. (2) a) „wann“, weil nach dem Zeitpunkt gefragt wird. In der Prüfung hat jeder Brief zehn Lücken.' },
    ],
    en: [
      { part: 'Leseverstehen, Teil 1', task: 'Which headline fits the text? (In the exam you match five texts to ten headlines.)', text: B1_LESEN, options: ['a) Die Stadt baut neue Radwege', 'b) Mit dem Leihrad zur Arbeit', 'c) Fahrräder werden immer teurer'], answer: 'b) The text is about rental bikes that many people use to get to work. It says nothing about new cycle paths or prices.' },
      { part: 'Sprachbausteine, Teil 1', task: 'Which word fits each gap? Choose a, b or c.', text: B1_SB, options: ['(1) a) für  b) an  c) auf', '(2) a) wann  b) dass  c) ob'], answer: '(1) a) the verb is “sich interessieren für”. (2) a) “wann”, because the writer asks about the start date. In the exam each letter has ten gaps.' },
    ],
  },
  dtz: {
    de: [
      { part: 'Hören, Teil 1', task: 'Sie hören eine Nachricht auf dem Anrufbeantworter. Wann kommt der Techniker? Kreuzen Sie an: a, b oder c. Im DTZ hören Sie jeden Text nur einmal.', text: DTZ_HOEREN, options: ['a) am Dienstagvormittag', 'b) am Donnerstagvormittag', 'c) am Donnerstagnachmittag'], answer: 'b) Der Termin am Dienstag fällt aus; der Techniker kommt am Donnerstag zwischen acht und zwölf Uhr.' },
      { part: 'Lesen, Teil 1', task: 'Sie möchten einen neuen Personalausweis beantragen. Wohin gehen Sie?', text: DTZ_LESEN, options: ['a) Erdgeschoss', 'b) 1. Stock', 'c) 2. Stock'], answer: 'a) Personalausweise gibt es im Bürgerbüro im Erdgeschoss. In diesem Teil suchen Sie Informationen in Verzeichnissen und Hinweistafeln.' },
    ],
    en: [
      { part: 'Hören, Teil 1', task: 'You hear a voicemail. When does the technician come? Choose a, b or c. In the DTZ you hear each text only once.', text: DTZ_HOEREN, options: ['a) am Dienstagvormittag', 'b) am Donnerstagvormittag', 'c) am Donnerstagnachmittag'], answer: 'b) Tuesday is cancelled; the technician comes on Thursday between eight and twelve.' },
      { part: 'Lesen, Teil 1', task: 'You want to apply for a new ID card (Personalausweis). Where do you go?', text: DTZ_LESEN, options: ['a) Erdgeschoss', 'b) 1. Stock', 'c) 2. Stock'], answer: 'a) ID cards are issued at the Bürgerbüro on the ground floor. In this part you look for information in directories and signs.' },
    ],
  },
  'goethe-b1': {
    de: [
      { part: 'Lesen, Teil 1', task: 'Lesen Sie den Blogeintrag. Ist die Aussage richtig oder falsch? „Die Autorin ist länger geblieben als geplant.“', text: G_B1_LESEN, answer: 'Richtig. Sie wollte eine Woche bleiben, hat aber verlängert. In der Prüfung gibt es sechs solcher Aussagen zu einem Text.' },
      { part: 'Hören, Teil 1', task: 'Sie hören eine Durchsage. Ist die Aussage richtig oder falsch? „Die Linie 5 fährt heute nicht bis zum Stadion.“ Wählen Sie außerdem: Was sollen die Fahrgäste tun? a) am Hauptbahnhof umsteigen b) zu Fuß gehen c) auf die nächste Bahn warten', text: G_B1_HOEREN, answer: 'Richtig und a). Die Linie 5 endet am Hauptbahnhof, dort steigen die Fahrgäste in den Bus 12 um. In diesem Teil hören Sie jeden Text zweimal.' },
    ],
    en: [
      { part: 'Lesen, Teil 1', task: 'Read the blog post. Is the statement true (richtig) or false (falsch)? “Die Autorin ist länger geblieben als geplant.”', text: G_B1_LESEN, answer: 'Richtig (true). She planned one week but extended her stay. In the exam there are six statements like this for one text.' },
      { part: 'Hören, Teil 1', task: 'You hear an announcement. Is the statement true or false? “Die Linie 5 fährt heute nicht bis zum Stadion.” Then choose: what should passengers do? a) change at the main station b) walk c) wait for the next train', text: G_B1_HOEREN, answer: 'True, and a). Line 5 ends at the main station, where passengers change to bus 12. In this part you hear each text twice.' },
    ],
  },
};
