// Sprechen guides (German and English pages): how the oral exam works, part
// by part, with our own example answers, phrases and common mistakes. Not
// official exam material. Examples are German; explanations follow the page
// language.
import type { ExamId } from './site';

export const SPEAKING_IDS = ['a1'] as const;
export type SpeakingId = (typeof SPEAKING_IDS)[number];

export interface QA { card: string; q: string; a: string }
export interface Ask { card: string; ask: string; reply: string }

export interface SpeakingCopy {
  slug: string;
  title: string;
  description: string;
  h1: string;
  lede: string;
  how: { title: string; paras: string[] };
  teil1: { title: string; text: string; keywordsLabel: string; exampleLabel: string; followTitle: string; follow: string[] };
  teil2: { title: string; text: string; topicLabel: string };
  teil3: { title: string; text: string };
  labels: { card: string; question: string; answer: string; ask: string; reply: string };
  phrasesTitle: string;
  mistakes: { title: string; items: [string, string][] };
  cta: { title: string; text: string; links: string };
}

export interface SpeakingGuide {
  /** The exam pages that link here and that the page links to. */
  exams: ExamId[];
  keywords: string[];
  intros: string[];
  topics: { topic: string; items: QA[] }[];
  asks: Ask[];
  phrases: { title: string; items: string[] }[];
  copy: { de: SpeakingCopy; en: SpeakingCopy };
}

const A1: SpeakingGuide = {
  exams: ['goethe-a1', 'telc-a1'],
  keywords: ['Name?', 'Alter?', 'Land?', 'Wohnort?', 'Sprachen?', 'Beruf?', 'Hobby?'],
  intros: [
    'Ich heiße Elena Novak. Ich bin 32 Jahre alt und komme aus Kroatien. Jetzt wohne ich in München. Ich spreche Kroatisch, Englisch und ein bisschen Deutsch. Ich bin Krankenschwester von Beruf. In meiner Freizeit koche ich gern und gehe schwimmen.',
    'Mein Name ist Karim. Ich bin 24 und komme aus Marokko, aus Casablanca. Ich wohne seit drei Monaten in Frankfurt. Ich spreche Arabisch, Französisch und lerne Deutsch. Ich bin Student, ich studiere Informatik. Mein Hobby ist Fußball.',
  ],
  topics: [
    {
      topic: 'Essen und Trinken',
      items: [
        { card: 'Frühstück', q: 'Was isst du zum Frühstück?', a: 'Ich esse meistens Brot mit Käse und trinke Tee.' },
        { card: 'Lieblingsessen', q: 'Was ist dein Lieblingsessen?', a: 'Pizza! Ich esse sie jeden Freitag.' },
        { card: 'Obst', q: 'Isst du gern Obst?', a: 'Ja, sehr gern. Am liebsten Äpfel und Bananen.' },
        { card: 'Restaurant', q: 'Gehst du oft ins Restaurant?', a: 'Nein, nicht oft. Ich koche lieber zu Hause.' },
      ],
    },
    {
      topic: 'Freizeit',
      items: [
        { card: 'Wochenende', q: 'Was machst du am Wochenende?', a: 'Am Samstag treffe ich Freunde, am Sonntag schlafe ich lange.' },
        { card: 'Sport', q: 'Welchen Sport machst du?', a: 'Ich gehe zweimal pro Woche joggen.' },
        { card: 'Kino', q: 'Gehst du gern ins Kino?', a: 'Ja, ich sehe gern Komödien.' },
        { card: 'Musik', q: 'Welche Musik hörst du?', a: 'Ich höre gern Popmusik, im Auto immer.' },
      ],
    },
  ],
  asks: [
    { card: 'Fenster', ask: 'Kannst du bitte das Fenster aufmachen?', reply: 'Ja, klar. Mir ist auch warm.' },
    { card: 'Kugelschreiber', ask: 'Hast du einen Kuli für mich?', reply: 'Ja, hier, bitte.' },
    { card: 'Wasser', ask: 'Kann ich bitte ein Glas Wasser haben?', reply: 'Natürlich. Mit oder ohne Kohlensäure?' },
    { card: 'Handy', ask: 'Mach bitte dein Handy aus.', reply: 'Oh, Entschuldigung. Ich mache es sofort aus.' },
    { card: 'Brot', ask: 'Kaufst du bitte noch Brot?', reply: 'Ja, ich gehe gleich zum Bäcker.' },
    { card: 'Uhr', ask: 'Kannst du mir bitte sagen, wie spät es ist?', reply: 'Klar, es ist halb drei.' },
  ],
  phrases: [
    { title: 'Fragen stellen', items: ['Was …? Wo …? Wann …? Wie …?', 'Isst du gern …?', 'Hast du …?'] },
    { title: 'Bitten', items: ['Kannst du bitte …?', 'Können Sie bitte …?', 'Gib mir bitte …', 'Ich möchte bitte …'] },
    { title: 'Reagieren', items: ['Ja, gern.', 'Hier, bitte.', 'Natürlich!', 'Tut mir leid, das geht nicht.'] },
    { title: 'Wenn Sie nicht verstehen', items: ['Wie bitte?', 'Können Sie das bitte wiederholen?', 'Langsamer, bitte.'] },
  ],
  copy: {
    de: {
      slug: 'a1-sprechen',
      title: 'A1 Sprechen (Start Deutsch 1): Alle 3 Teile mit Beispielen',
      description: 'Goethe A1 und telc A1 Sprechen: sich vorstellen, Fragen stellen und Bitten formulieren. Beispiele für jeden Teil, Redemittel und die häufigsten Fehler.',
      h1: 'A1 Sprechen: alle drei Teile mit Beispielen',
      lede: 'Die mündliche Prüfung Start Deutsch 1 ist beim Goethe-Institut und bei telc gleich aufgebaut. Hier sehen Sie, was in jedem Teil passiert und was Sie sagen können, mit Beispielen zum Nachsprechen.',
      how: {
        title: 'So läuft die Prüfung',
        paras: [
          'Sie machen die Prüfung in einer kleinen Gruppe, meistens mit drei anderen Teilnehmenden. Sie dauert etwa 15 Minuten und hat drei Teile. Eine Vorbereitungszeit gibt es nicht.',
          'Beim Goethe-Zertifikat A1 bringt das Sprechen 25 von 100 Punkten, bei telc A1 15 von 60. Die Prüfer wollen keine perfekten Sätze hören. Wichtig ist, dass Sie die Aufgabe lösen und man Sie versteht.',
        ],
      },
      teil1: {
        title: 'Teil 1: Sich vorstellen',
        text: 'Sie bekommen ein Blatt mit Stichwörtern und sagen zu jedem einen Satz über sich.',
        keywordsLabel: 'Stichwörter',
        exampleLabel: 'So kann es klingen',
        followTitle: 'Danach fragt der Prüfer meistens noch:',
        follow: ['Ihren Namen buchstabieren: „Können Sie Ihren Namen bitte buchstabieren?“', 'Eine Zahl sagen, zum Beispiel Ihre Telefonnummer oder Postleitzahl.'],
      },
      teil2: {
        title: 'Teil 2: Um Informationen bitten und Informationen geben',
        text: 'Es gibt ein Thema, und jeder zieht eine Karte mit einem Wort. Mit diesem Wort stellen Sie einer anderen Person eine Frage. Sie antwortet, dann ist sie dran. Das geht zwei Runden lang.',
        topicLabel: 'Thema',
      },
      teil3: {
        title: 'Teil 3: Bitten formulieren und darauf reagieren',
        text: 'Jetzt zeigen die Karten ein Bild, zum Beispiel ein Fenster oder ein Glas Wasser. Sie formulieren eine Bitte, und die andere Person reagiert darauf. Auch hier gibt es zwei Runden.',
      },
      labels: { card: 'Karte', question: 'Frage', answer: 'Antwort', ask: 'Bitte', reply: 'Reaktion' },
      phrasesTitle: 'Redemittel',
      mistakes: {
        title: 'Die häufigsten Fehler',
        items: [
          ['Auswendig gelernte Rede', 'Teil 1 ist kein Vortrag. Sagen Sie zu jedem Stichwort einen klaren Satz und hören Sie dann auf.'],
          ['Frage ohne das Wort von der Karte', 'Ihre Frage muss zum Wort auf der Karte passen. Steht „Sport“ darauf, fragen Sie nach Sport, nicht nach dem Wetter.'],
          ['Verb an der falschen Stelle', 'Bei Ja/Nein-Fragen steht das Verb vorne: „Isst du gern Obst?“ Bei W-Fragen kommt es nach dem Fragewort: „Was isst du …?“'],
          ['Bitte ohne „bitte“', '„Gib mir Wasser“ klingt unhöflich. Mit „Kannst du bitte …?“ sind Sie auf der sicheren Seite.'],
          ['Schweigen, wenn man etwas nicht versteht', 'Fragen Sie einfach nach: „Wie bitte?“ Das ist ganz normal und kostet keine Punkte.'],
        ],
      },
      cta: {
        title: 'Die ganze A1 Prüfung üben',
        text: 'In der App machen Sie die komplette Goethe A1 oder telc A1 Prüfung, auch das Sprechen: Sie sprechen Ihre Antworten ein und bekommen eine Bewertung. Prüfung 1 ist kostenlos.',
        links: 'Zu den Prüfungsseiten:',
      },
    },
    en: {
      slug: 'a1-speaking',
      title: 'A1 speaking (Start Deutsch 1): all 3 parts with examples',
      description: 'Goethe A1 and telc A1 Sprechen: introducing yourself, asking questions and making requests. Examples for every part, useful phrases and the most common mistakes.',
      h1: 'A1 speaking: all three parts with examples',
      lede: 'The Start Deutsch 1 oral exam works the same way at the Goethe-Institut and at telc. This page shows what happens in each part and what you can say, with examples you can practise out loud.',
      how: {
        title: 'How the exam works',
        paras: [
          'You take the exam in a small group, usually with three other candidates. It takes about 15 minutes and has three parts. There is no preparation time.',
          'For the Goethe A1 certificate, speaking is worth 25 of 100 points; for telc A1 it is 15 of 60. Examiners are not looking for perfect sentences. What counts is that you complete the task and can be understood.',
        ],
      },
      teil1: {
        title: 'Part 1: Introducing yourself',
        text: 'You get a sheet with keywords and say one sentence about yourself for each.',
        keywordsLabel: 'Keywords',
        exampleLabel: 'What it can sound like',
        followTitle: 'Then the examiner usually asks you to:',
        follow: ['Spell your name: „Können Sie Ihren Namen bitte buchstabieren?“', 'Say a number, such as your phone number or postcode.'],
      },
      teil2: {
        title: 'Part 2: Asking for and giving information',
        text: 'There is a topic, and everyone draws a card with a word on it. You use the word to ask another candidate a question. They answer, then it is their turn. This goes on for two rounds.',
        topicLabel: 'Topic',
      },
      teil3: {
        title: 'Part 3: Making requests and responding',
        text: 'Now the cards show a picture, such as a window or a glass of water. You make a request and the other person responds. Again there are two rounds.',
      },
      labels: { card: 'Card', question: 'Question', answer: 'Answer', ask: 'Request', reply: 'Response' },
      phrasesTitle: 'Useful phrases (Redemittel)',
      mistakes: {
        title: 'The most common mistakes',
        items: [
          ['A memorised speech', 'Part 1 is not a presentation. Say one clear sentence per keyword and stop.'],
          ['A question that ignores the card', 'Your question has to match the word on the card. If it says „Sport“, ask about sport, not the weather.'],
          ['Verb in the wrong place', 'In yes/no questions the verb comes first: „Isst du gern Obst?“ In W-questions it follows the question word: „Was isst du …?“'],
          ['A request without „bitte“', '„Gib mir Wasser“ sounds rude. „Kannst du bitte …?“ is always safe.'],
          ['Going silent', 'If you do not understand, just ask: „Wie bitte?“ That is completely normal and costs no points.'],
        ],
      },
      cta: {
        title: 'Practise the whole A1 exam',
        text: 'The app has the complete Goethe A1 and telc A1 exams, including speaking: you record your answers and get a score. Exam 1 is free.',
        links: 'Exam guides:',
      },
    },
  },
};

export const SPEAKING: Record<SpeakingId, SpeakingGuide> = { a1: A1 };

export const speakingPath = (lang: 'de' | 'en', id: SpeakingId) =>
  lang === 'de' ? `/de/${SPEAKING[id].copy.de.slug}/` : `/${SPEAKING[id].copy.en.slug}/`;
