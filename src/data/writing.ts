// Schreiben guides: model letters for the writing part, with phrases and the
// common mistakes. Our own examples in the format of the task, not official
// exam material. Letters are German (as in the exam); explanations follow the
// page language (German and English pages).
import type { ExamId } from './site';

export const WRITING_IDS = ['dtz', 'telc-b1', 'telc-a2'] as const;
export type WritingId = (typeof WRITING_IDS)[number];

export interface Letter {
  /** Short topic, e.g. "Heizung kaputt" (German). */
  topic: string;
  /** Formal (Sie, unknown reader), semi-formal (Sie, known person) or informal (du). */
  register: Register;
  /** The situation, in German, as in the exam. */
  situation: string;
  /** The four points to cover (German). */
  points: string[];
  /** The model letter (German). */
  letter: string;
}

export type Register = 'formal' | 'semiformal' | 'informal';

export interface PhraseGroup { title: string; items: string[] }

export interface WritingCopy {
  slug: string;
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** How the task works: short paragraphs. */
  how: { title: string; paras: string[] };
  structure: { title: string; steps: [string, string][] };
  phrasesTitle: string;
  examplesTitle: string;
  examplesLead: string;
  labels: Record<Register, string> & { situation: string; points: string; letter: string; words: string };
  mistakes: { title: string; items: [string, string][] };
  cta: { title: string; text: string; button: string };
}

export interface WritingGuide {
  exam: ExamId;
  letters: Letter[];
  /** Phrase columns, one per register used in the exam. */
  phrases: { register: Register; groups: PhraseGroup[] }[];
  copy: { de: WritingCopy; en: WritingCopy };
}

const DTZ_LETTERS: Letter[] = [
  {
    topic: 'Heizung kaputt',
    register: 'formal',
    situation: 'In Ihrer Wohnung funktioniert die Heizung seit drei Tagen nicht. Schreiben Sie an Ihre Hausverwaltung.',
    points: ['Was ist das Problem?', 'Seit wann?', 'Was soll die Hausverwaltung tun?', 'Wann sind Sie zu Hause?'],
    letter: `Betreff: Heizung in der Wohnung Lindenstraße 12, 2. Stock

Sehr geehrte Damen und Herren,

ich wohne in der Lindenstraße 12 im zweiten Stock und muss Ihnen leider ein Problem melden. Seit Montag funktioniert die Heizung in meiner Wohnung nicht mehr. Alle Heizkörper bleiben kalt, und in der Nacht sind es nur noch 15 Grad im Schlafzimmer. Das ist besonders für meine kleine Tochter schwierig.

Ich bitte Sie, so schnell wie möglich einen Techniker zu schicken. Ich bin von Montag bis Freitag ab 15 Uhr zu Hause, am Samstag den ganzen Tag. Sie können mich auch unter 0176 1234567 anrufen, dann können wir einen Termin vereinbaren.

Vielen Dank im Voraus für Ihre Hilfe.

Mit freundlichen Grüßen
Maria Sanchez`,
  },
  {
    topic: 'Arzttermin absagen',
    register: 'formal',
    situation: 'Sie haben am Donnerstag einen Termin bei Ihrer Hausärztin, Dr. Wagner. Sie können nicht kommen. Schreiben Sie an die Praxis.',
    points: ['Termin absagen', 'Grund nennen', 'Um einen neuen Termin bitten', 'Wann haben Sie Zeit?'],
    letter: `Betreff: Absage meines Termins am Donnerstag, 14. März

Sehr geehrte Frau Dr. Wagner,
sehr geehrtes Praxisteam,

ich habe am Donnerstag, den 14. März, um 10:30 Uhr einen Termin bei Ihnen. Leider kann ich nicht kommen, weil ich an diesem Tag eine Prüfung in meinem Deutschkurs habe. Den Prüfungstermin habe ich erst gestern bekommen.

Deshalb möchte ich den Termin absagen und Sie um einen neuen Termin bitten. In der nächsten Woche habe ich am Montag und am Mittwoch Zeit, am besten am Vormittag. Wenn das nicht geht, kann ich auch an einem Nachmittag nach 16 Uhr kommen.

Bitte entschuldigen Sie die kurzfristige Absage. Über eine kurze Antwort per E-Mail oder Telefon würde ich mich freuen.

Mit freundlichen Grüßen
Ahmet Yilmaz`,
  },
  {
    topic: 'Einladung absagen',
    register: 'informal',
    situation: 'Ihre Freundin Julia hat Sie zu ihrer Geburtstagsfeier am Samstag eingeladen. Sie können nicht kommen. Schreiben Sie Julia.',
    points: ['Danken Sie für die Einladung', 'Warum können Sie nicht kommen?', 'Machen Sie einen Vorschlag für ein Treffen', 'Geschenk'],
    letter: `Liebe Julia,

vielen Dank für deine Einladung zu deiner Geburtstagsfeier am Samstag! Ich habe mich sehr darüber gefreut.

Leider kann ich nicht kommen. Meine Eltern besuchen mich an diesem Wochenende aus der Türkei, und sie fliegen schon am Sonntagmorgen zurück. Ich habe sie seit einem Jahr nicht gesehen, deshalb möchte ich die Zeit mit ihnen verbringen.

Hast du vielleicht nächste Woche Zeit? Wir könnten am Mittwochabend zusammen essen gehen, ich lade dich ein! Dann kann ich dir auch dein Geschenk geben. Ich verrate noch nicht, was es ist, aber ich glaube, es wird dir gefallen.

Ich wünsche dir eine tolle Feier und viel Spaß mit deinen Gästen!

Liebe Grüße
Elif`,
  },
  {
    topic: 'Kind ist krank',
    register: 'formal',
    situation: 'Ihr Sohn Leon geht in die Klasse 2b. Er ist krank und kann nicht in die Schule kommen. Schreiben Sie an die Klassenlehrerin, Frau Becker.',
    points: ['Warum schreiben Sie?', 'Wie lange fehlt Leon?', 'Hausaufgaben', 'Elternabend am Freitag'],
    letter: `Betreff: Krankmeldung Leon Petrenko, Klasse 2b

Sehr geehrte Frau Becker,

leider ist mein Sohn Leon krank. Er hat seit gestern Abend Fieber und Halsschmerzen. Heute Morgen waren wir beim Kinderarzt, und Leon soll bis Mittwoch zu Hause bleiben. Er kommt also am Donnerstag wieder in die Schule. Die Bescheinigung vom Arzt bringe ich dann mit.

Könnten Sie mir bitte sagen, welche Hausaufgaben Leon in dieser Zeit machen soll? Vielleicht kann seine Freundin Mia die Arbeitsblätter mitbringen, sie wohnt in unserer Straße.

Außerdem möchte ich Ihnen sagen, dass ich am Freitag gern zum Elternabend komme. Ich arbeite bis 18 Uhr und komme deshalb vielleicht zehn Minuten später. Ich hoffe, das ist in Ordnung.

Vielen Dank für Ihr Verständnis.

Mit freundlichen Grüßen
Olena Petrenko`,
  },
  {
    topic: 'Kurs wechseln',
    register: 'formal',
    situation: 'Sie besuchen einen Deutschkurs am Vormittag. Sie haben eine neue Arbeit und können nicht mehr am Vormittag kommen. Schreiben Sie an die Sprachschule.',
    points: ['Warum schreiben Sie?', 'Was hat sich geändert?', 'Welchen Kurs möchten Sie jetzt besuchen?', 'Fragen Sie nach den Kosten'],
    letter: `Betreff: Wechsel in einen Abendkurs

Sehr geehrte Damen und Herren,

ich besuche zurzeit den Deutschkurs B1 am Vormittag bei Herrn Schulz. Ich möchte Sie fragen, ob ich in einen anderen Kurs wechseln kann.

Ich habe nämlich eine neue Arbeitsstelle in einem Supermarkt gefunden und arbeite ab dem 1. April von 8 bis 16 Uhr. Deshalb kann ich nicht mehr am Vormittag in den Kurs kommen. Der Kurs gefällt mir sehr gut, und ich möchte auf jeden Fall weiterlernen.

Gibt es bei Ihnen einen B1-Kurs am Abend oder am Samstag? Am liebsten würde ich zweimal pro Woche ab 18 Uhr kommen. Außerdem möchte ich wissen, ob der Wechsel etwas kostet oder ob ich den gleichen Preis bezahle.

Ich freue mich auf Ihre Antwort.

Mit freundlichen Grüßen
Samir Haddad`,
  },
  {
    topic: 'Schicht tauschen',
    register: 'informal',
    situation: 'Sie arbeiten in einem Restaurant. Am Samstag haben Sie Spätschicht, aber Sie haben einen wichtigen Termin. Schreiben Sie Ihrer Kollegin Anna.',
    points: ['Warum schreiben Sie?', 'Was ist Ihr Termin?', 'Welche Schicht können Sie für Anna übernehmen?', 'Bitten Sie um schnelle Antwort'],
    letter: `Hallo Anna,

ich habe eine große Bitte an dich. Ich habe am Samstag Spätschicht von 16 bis 23 Uhr, aber an diesem Tag ist die Hochzeit von meinem Bruder. Das habe ich leider erst gestern erfahren, weil er den Termin geändert hat.

Könntest du am Samstag vielleicht für mich arbeiten? Ich weiß, dass du am Sonntag die Frühschicht hast. Die kann ich gern für dich übernehmen, dann hast du am Sonntag frei. Oder wenn dir ein anderer Tag lieber ist, sag es mir einfach.

Der Chef ist einverstanden, wenn wir das unter uns klären. Kannst du mir bitte bis Mittwoch Bescheid geben? Dann sage ich es ihm.

Vielen Dank schon mal, du hilfst mir wirklich sehr!

Viele Grüße
Dragan`,
  },
];

const DTZ_PHRASES: WritingGuide['phrases'] = [
  { register: 'formal', groups: [
    { title: 'Anrede', items: ['Sehr geehrte Damen und Herren,', 'Sehr geehrte Frau Becker,', 'Sehr geehrter Herr Schulz,'] },
    { title: 'Einleitung', items: ['ich schreibe Ihnen, weil …', 'ich möchte Ihnen mitteilen, dass …', 'leider muss ich Ihnen ein Problem melden.'] },
    { title: 'Bitte und Frage', items: ['Könnten Sie mir bitte sagen, …?', 'Ich bitte Sie, …', 'Ich möchte gern wissen, ob …', 'Wäre es möglich, dass …?'] },
    { title: 'Entschuldigung und Grund', items: ['Leider kann ich nicht kommen, weil …', 'Bitte entschuldigen Sie, dass …', 'Der Grund dafür ist, dass …'] },
    { title: 'Schluss', items: ['Vielen Dank im Voraus.', 'Ich freue mich auf Ihre Antwort.', 'Vielen Dank für Ihr Verständnis.'] },
    { title: 'Gruß', items: ['Mit freundlichen Grüßen'] },
  ] },
  { register: 'informal', groups: [
    { title: 'Anrede', items: ['Liebe Julia,', 'Lieber Tom,', 'Hallo Anna,'] },
    { title: 'Einleitung', items: ['vielen Dank für deine Nachricht!', 'wie geht es dir?', 'ich habe eine Bitte an dich.'] },
    { title: 'Vorschlag', items: ['Hast du vielleicht … Zeit?', 'Wir könnten …', 'Wie wäre es mit …?'] },
    { title: 'Schluss', items: ['Schreib mir bitte bald zurück.', 'Ich freue mich auf dich!', 'Bis bald!'] },
    { title: 'Gruß', items: ['Liebe Grüße', 'Viele Grüße'] },
  ] },
];

const TELC_B1_LETTERS: Letter[] = [
  {
    topic: 'Die neue Wohnung',
    register: 'informal',
    situation: 'Ihr Freund Jonas hat Ihnen geschrieben. Er möchte wissen, wie es Ihnen in Ihrer neuen Wohnung geht. Antworten Sie ihm.',
    points: ['Wie ist die Wohnung?', 'Die Nachbarn', 'Was gefällt Ihnen nicht so gut?', 'Laden Sie Jonas ein'],
    letter: `Hamburg, 12. März

Lieber Jonas,

vielen Dank für deinen Brief! Entschuldige, dass ich erst jetzt antworte, aber der Umzug hat mehr Zeit gekostet, als ich gedacht habe.

Die neue Wohnung ist wirklich schön. Sie hat zwei Zimmer, eine kleine Küche und einen Balkon. Morgens scheint dort die Sonne, und ich trinke meinen Kaffee draußen. Zur Arbeit brauche ich jetzt nur noch fünfzehn Minuten mit dem Fahrrad.

Die Nachbarn habe ich schon kennengelernt. Neben mir wohnt ein älteres Ehepaar, das sehr nett ist. Frau Krüger hat mir am ersten Tag sogar einen Kuchen gebracht.

Nur eine Sache stört mich: Die Straße ist ziemlich laut, besonders am Wochenende. Deshalb schlafe ich jetzt mit Ohrstöpseln.

Hast du nicht Lust, mich bald zu besuchen? Am ersten Aprilwochenende habe ich frei. Dann können wir zusammen am Hafen spazieren gehen und ich koche für dich.

Schreib mir bald!

Viele Grüße
Selin`,
  },
  {
    topic: 'Anfrage an die Volkshochschule',
    register: 'formal',
    situation: 'Sie haben im Programm der Volkshochschule einen Kochkurs gefunden. Sie möchten mehr darüber wissen. Schreiben Sie an die Volkshochschule.',
    points: ['Warum interessieren Sie sich für den Kurs?', 'Termine und Uhrzeit', 'Kosten', 'Was muss man mitbringen?'],
    letter: `Berlin, 4. Oktober

Kochkurs „Schnelle Küche für jeden Tag“

Sehr geehrte Damen und Herren,

in Ihrem Herbstprogramm habe ich den Kochkurs „Schnelle Küche für jeden Tag“ gefunden. Ich interessiere mich sehr dafür, weil ich nach der Arbeit oft wenig Zeit habe und trotzdem gesund essen möchte. Bisher koche ich meistens nur Nudeln oder Reis.

Leider stehen im Programm keine genauen Termine. Könnten Sie mir bitte mitteilen, an welchen Tagen und um wie viel Uhr der Kurs stattfindet? Ich arbeite bis 17 Uhr, deshalb wäre ein Abendkurs für mich ideal.

Außerdem möchte ich wissen, wie viel der Kurs kostet und ob die Lebensmittel im Preis enthalten sind.

Zum Schluss noch eine Frage: Muss ich etwas mitbringen, zum Beispiel eine Schürze oder Behälter für das Essen?

Vielen Dank im Voraus für Ihre Antwort.

Mit freundlichen Grüßen
Daniel Costa`,
  },
  {
    topic: 'Tipps für eine Freundin',
    register: 'informal',
    situation: 'Ihre Freundin Lena aus Österreich möchte für ein Jahr in Ihrer Stadt arbeiten. Sie bittet Sie um Tipps. Schreiben Sie ihr.',
    points: ['Wie findet man eine Wohnung?', 'Was kann man in der Freizeit machen?', 'Was ist anders als in Österreich?', 'Bieten Sie Ihre Hilfe an'],
    letter: `Köln, 20. Mai

Liebe Lena,

ich habe mich riesig über deine Nachricht gefreut! Es ist toll, dass du ein Jahr nach Köln kommst.

Eine Wohnung zu finden ist hier leider nicht leicht. Am besten suchst du zuerst ein Zimmer in einer WG, das geht schneller und ist billiger. Schau auch in Gruppen im Internet, dort werden oft Zimmer angeboten.

In der Freizeit kann man in Köln viel unternehmen. Im Sommer sitzen alle am Rhein, und es gibt viele kleine Konzerte. Wenn du Sport magst, kannst du im Stadtwald joggen.

Was dich vielleicht überrascht: Die Leute hier sind sehr offen und sprechen dich schnell an, auch in der Kneipe. Und der Karneval im Februar ist wirklich verrückt, das musst du erleben.

Wenn du Hilfe brauchst, sag einfach Bescheid. Du kannst in den ersten Tagen gern bei mir wohnen, bis du etwas gefunden hast.

Ich freue mich auf dich!

Liebe Grüße
Amir`,
  },
  {
    topic: 'Urlaub am Meer',
    register: 'informal',
    situation: 'Sie waren im Urlaub. Ihre Freundin Clara möchte wissen, wie es war. Schreiben Sie ihr einen Brief.',
    points: ['Wo waren Sie und mit wem?', 'Was haben Sie erlebt?', 'Was war nicht so schön?', 'Pläne für den nächsten Urlaub'],
    letter: `Leipzig, 2. September

Liebe Clara,

danke für deine Postkarte! Jetzt bin ich auch wieder zu Hause und erzähle dir endlich von meinem Urlaub.

Ich war zwei Wochen mit meiner Schwester in Kroatien, in einem kleinen Ort am Meer. Wir hatten ein Zimmer direkt über einem Restaurant und konnten vom Balkon aufs Wasser schauen.

Fast jeden Tag waren wir schwimmen. Einmal haben wir eine Bootstour zu einer Insel gemacht, und dort haben wir Delfine gesehen. Das war das Schönste im ganzen Urlaub.

Leider hat meine Schwester in der zweiten Woche eine Erkältung bekommen und musste drei Tage im Bett bleiben. In dieser Zeit war ich oft allein unterwegs, das war ein bisschen langweilig.

Nächstes Jahr möchte ich gern in die Berge fahren, vielleicht nach Österreich. Hast du Lust mitzukommen? Wir könnten wandern und abends in einer Hütte essen.

Schreib mir, wie dein Sommer war!

Viele Grüße
Marta`,
  },
  {
    topic: 'Dank an die ehemalige Chefin',
    register: 'semiformal',
    situation: 'Sie haben ein Praktikum in einer Firma gemacht. Ihre Chefin, Frau Neumann, hat Ihnen sehr geholfen. Schreiben Sie ihr.',
    points: ['Bedanken Sie sich', 'Was machen Sie jetzt?', 'Bitten Sie um ein Zeugnis', 'Grüße an die Kollegen'],
    letter: `Stuttgart, 15. Januar

Liebe Frau Neumann,

ich möchte mich noch einmal herzlich bei Ihnen für die schöne Zeit in Ihrem Team bedanken. Während meines Praktikums habe ich sehr viel gelernt, und Sie hatten immer Zeit für meine Fragen.

Seit Anfang Januar mache ich jetzt eine Ausbildung zur Kauffrau für Büromanagement. Viele Aufgaben kenne ich schon aus dem Praktikum, zum Beispiel die Arbeit mit Rechnungen. Das hilft mir sehr.

Ich habe noch eine Bitte: Könnten Sie mir ein Praktikumszeugnis schicken? Ich brauche es für meine Unterlagen bei der Berufsschule. Wenn es Ihnen lieber ist, kann ich es auch persönlich abholen.

Bitte grüßen Sie auch Herrn Albers und die anderen Kolleginnen und Kollegen von mir. Ich denke gern an unsere gemeinsamen Mittagspausen.

Mit herzlichen Grüßen
Ana Popescu`,
  },
  {
    topic: 'Zimmer in einer WG',
    register: 'formal',
    situation: 'Sie haben eine Anzeige gelesen: In einer Wohngemeinschaft ist ab nächstem Monat ein Zimmer frei. Sie interessieren sich dafür. Schreiben Sie an die WG.',
    points: ['Stellen Sie sich vor', 'Warum suchen Sie ein Zimmer?', 'Fragen zu Miete und Nebenkosten', 'Wann können Sie das Zimmer ansehen?'],
    letter: `Freiburg, 8. Juli

Ihre Anzeige: Zimmer in der Wiesenstraße

Liebe Mitbewohnerinnen und Mitbewohner,

ich habe Ihre Anzeige gelesen und interessiere mich sehr für das Zimmer. Mein Name ist Tomás, ich bin 26 Jahre alt und komme aus Spanien. Seit einem Jahr arbeite ich als Krankenpfleger in der Uniklinik.

Zurzeit wohne ich in einem kleinen Apartment am Stadtrand. Dort ist es mir zu einsam, und der Weg zur Arbeit dauert fast eine Stunde. Deshalb möchte ich gern in eine WG ziehen, die näher an der Klinik liegt.

In der Anzeige steht eine Miete von 450 Euro. Sind die Nebenkosten und das Internet schon dabei? Und muss man eine Kaution bezahlen?

Ich würde das Zimmer gern ansehen und Sie kennenlernen. Ich arbeite im Schichtdienst, aber nächste Woche habe ich am Dienstag und am Donnerstag frei.

Ich freue mich auf Ihre Antwort.

Viele Grüße
Tomás Ruiz`,
  },
];

const TELC_B1_PHRASES: WritingGuide['phrases'] = [
  { register: 'informal', groups: [
    { title: 'Anrede', items: ['Liebe Clara,', 'Lieber Jonas,'] },
    { title: 'Einleitung', items: ['vielen Dank für deinen Brief!', 'entschuldige, dass ich erst jetzt antworte.', 'ich habe mich sehr über deine Nachricht gefreut.'] },
    { title: 'Erzählen', items: ['Stell dir vor, …', 'Am schönsten war …', 'Leider …'] },
    { title: 'Vorschlag und Einladung', items: ['Hast du Lust, …?', 'Wie wäre es, wenn wir …?', 'Komm doch mal vorbei!'] },
    { title: 'Schluss', items: ['Schreib mir bald!', 'Ich freue mich auf deine Antwort.'] },
    { title: 'Gruß', items: ['Viele Grüße', 'Liebe Grüße'] },
  ] },
  { register: 'semiformal', groups: [
    { title: 'Anrede', items: ['Liebe Frau Neumann,', 'Lieber Herr Albers,'] },
    { title: 'Dank', items: ['ich möchte mich herzlich bei Ihnen für … bedanken.', 'Vielen Dank noch einmal für Ihre Hilfe.'] },
    { title: 'Bitte', items: ['Ich habe noch eine Bitte: …', 'Könnten Sie mir bitte …?'] },
    { title: 'Gruß', items: ['Mit herzlichen Grüßen', 'Viele Grüße'] },
  ] },
  { register: 'formal', groups: [
    { title: 'Anrede', items: ['Sehr geehrte Damen und Herren,', 'Sehr geehrte Frau Weber,'] },
    { title: 'Grund', items: ['in Ihrer Anzeige habe ich gelesen, dass …', 'ich interessiere mich für …, weil …'] },
    { title: 'Fragen', items: ['Könnten Sie mir bitte mitteilen, …?', 'Außerdem möchte ich wissen, ob …', 'Ist es möglich, …?'] },
    { title: 'Schluss', items: ['Vielen Dank im Voraus für Ihre Antwort.', 'Ich freue mich auf Ihre Antwort.'] },
    { title: 'Gruß', items: ['Mit freundlichen Grüßen'] },
  ] },
];

const TELC_B1: WritingGuide = {
  exam: 'telc-b1',
  letters: TELC_B1_LETTERS,
  phrases: TELC_B1_PHRASES,
  copy: {
    de: {
      slug: 'telc-b1-brief-schreiben',
      title: 'telc B1 Schreiben: 6 Musterbriefe mit Redemitteln',
      description: 'telc B1 Schriftlicher Ausdruck: So funktioniert der Brief, so wird er bewertet. 6 Musterbriefe (persönlich und halbformell), Redemittel und die häufigsten Fehler.',
      h1: 'telc B1 Schreiben: 6 Musterbriefe',
      lede: 'Im Schriftlichen Ausdruck der telc B1 Prüfung schreiben Sie einen Brief: an einen Freund, an eine bekannte Person oder an eine Firma. Hier sehen Sie, worauf die Prüfer achten, und sechs Briefe zu Themen, die oft drankommen.',
      how: {
        title: 'So funktioniert die Aufgabe',
        paras: [
          'Sie haben 30 Minuten. Meistens lesen Sie zuerst einen kurzen Brief oder eine Anzeige und antworten darauf. In der Aufgabe stehen vier Leitpunkte. Zu jedem schreiben Sie etwas, die Reihenfolge wählen Sie selbst.',
          'Für den Brief gibt es 45 der 225 Punkte im schriftlichen Teil. Die Prüfer schauen auf drei Dinge: ob Sie alle Leitpunkte behandeln, ob der Brief gut aufgebaut ist und zum Empfänger passt, und wie korrekt Ihr Deutsch ist.',
          'Eine feste Wortzahl steht nicht in der Aufgabe. Wer zu jedem Leitpunkt zwei oder drei Sätze schreibt, kommt meistens auf 120 bis 160 Wörter. Das reicht.',
        ],
      },
      structure: {
        title: 'So bauen Sie den Brief auf',
        steps: [
          ['Ort und Datum', 'Oben rechts, zum Beispiel „Hamburg, 12. März“.'],
          ['Betreff', 'Nur bei Briefen an Firmen oder Ämter. Ohne das Wort „Betreff“, einfach das Thema.'],
          ['Anrede', 'Freunde: „Liebe Clara,“. Bekannte Person mit Sie: „Liebe Frau Neumann,“. Firma: „Sehr geehrte Damen und Herren,“.'],
          ['Einleitung', 'Ein oder zwei Sätze: Danke für den Brief, warum Sie schreiben.'],
          ['Die vier Leitpunkte', 'Am besten ein Absatz pro Punkt. Verbinden Sie die Absätze mit Wörtern wie außerdem, leider, deshalb.'],
          ['Schluss und Gruß', 'Eine Bitte um Antwort oder ein Wunsch, dann der passende Gruß und Ihr Name.'],
        ],
      },
      phrasesTitle: 'Redemittel für den Brief',
      examplesTitle: '6 Musterbriefe',
      examplesLead: 'Alle Briefe behandeln die vier Leitpunkte und haben das Niveau, das für eine gute Note reicht. Versuchen Sie zuerst selbst, einen Brief zur Aufgabe zu schreiben, und vergleichen Sie dann.',
      labels: { formal: 'formell', semiformal: 'halbformell', informal: 'persönlich', situation: 'Aufgabe', points: 'Leitpunkte:', letter: 'Musterbrief', words: 'Wörter' },
      mistakes: {
        title: 'Die häufigsten Fehler',
        items: [
          ['Leitpunkt nur erwähnt', 'Ein halber Satz pro Punkt reicht nicht. Schreiben Sie zu jedem Punkt etwas Konkretes, zum Beispiel einen Grund oder ein Beispiel.'],
          ['Halbformell falsch angefangen', 'An die ehemalige Chefin schreibt man nicht „Hallo“ und nicht „Sehr geehrte Damen und Herren“, sondern „Liebe Frau Neumann“ und bleibt beim Sie.'],
          ['Immer derselbe Satzanfang', '„Ich … Ich … Ich …“ wirkt schwach. Fangen Sie auch mit Zeit oder Ort an: „Am Wochenende …“, „In der neuen Wohnung …“.'],
          ['Keine Verbindungen', 'Weil, dass, wenn, deshalb und trotzdem zeigen B1. Aber Vorsicht: Nach weil, dass und wenn steht das Verb am Ende.'],
          ['Keine Zeit zum Lesen', 'Planen Sie fünf Minuten am Ende ein und lesen Sie nur Verben und Endungen noch einmal. Dort stecken die meisten Fehler.'],
        ],
      },
      cta: {
        title: 'Die ganze telc B1 Prüfung üben',
        text: 'In der App machen Sie die komplette telc B1 Prüfung mit Zeitlimit: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck und die mündliche Prüfung. Ihr Brief wird nach den drei Kriterien bewertet. Prüfung 1 ist kostenlos.',
        button: 'telc B1 Prüfungsseite',
      },
    },
    en: {
      slug: 'telc-b1-letter-writing',
      title: 'telc B1 writing: 6 model letters with useful phrases',
      description: 'telc B1 Schriftlicher Ausdruck explained: how the letter works and how it is scored. 6 model letters (personal and semi-formal), useful phrases and the most common mistakes.',
      h1: 'telc B1 writing: 6 model letters',
      lede: 'In the writing part of the telc B1 exam you write one letter: to a friend, to someone you know or to a company. This page shows what the examiners look for, plus six letters on topics that come up often.',
      how: {
        title: 'How the task works',
        paras: [
          'You have 30 minutes. Usually you first read a short letter or an advert and reply to it. The task gives four Leitpunkte (points to cover). You write something about each one, in any order you like.',
          'The letter is worth 45 of the 225 points in the written exam. Examiners look at three things: whether you cover all the points, whether the letter is well organised and suits the reader, and how accurate your German is.',
          'The task does not set a word count. If you write two or three sentences for each point, you usually end up with 120 to 160 words. That is enough.',
        ],
      },
      structure: {
        title: 'How to structure the letter',
        steps: [
          ['Place and date', 'Top right, for example „Hamburg, 12. März“.'],
          ['Subject line', 'Only in letters to companies or offices. Leave out the word „Betreff“, just name the topic.'],
          ['Greeting', 'Friends: „Liebe Clara,“. Someone you call Sie: „Liebe Frau Neumann,“. A company: „Sehr geehrte Damen und Herren,“.'],
          ['Opening', 'One or two sentences: thanks for the letter, why you are writing.'],
          ['The four points', 'Ideally one paragraph per point. Link them with words like außerdem, leider, deshalb.'],
          ['Closing and sign-off', 'A request for a reply or a good wish, then the right sign-off and your name.'],
        ],
      },
      phrasesTitle: 'Useful phrases (Redemittel)',
      examplesTitle: '6 model letters',
      examplesLead: 'Every letter covers the four points at a level that gets a good mark. Try writing your own letter for the task first, then compare.',
      labels: { formal: 'formal', semiformal: 'semi-formal', informal: 'personal', situation: 'Task', points: 'Points to cover:', letter: 'Model letter', words: 'words' },
      mistakes: {
        title: 'The most common mistakes',
        items: [
          ['A point only mentioned', 'Half a sentence per point is not enough. Give each point something concrete, such as a reason or an example.'],
          ['Wrong start to a semi-formal letter', 'To a former boss you do not write „Hallo“ or „Sehr geehrte Damen und Herren“, but „Liebe Frau Neumann“, and you stay with Sie.'],
          ['Every sentence starts with ich', '„Ich … Ich … Ich …“ reads weak. Start with time or place too: „Am Wochenende …“, „In der neuen Wohnung …“.'],
          ['No linking words', 'Weil, dass, wenn, deshalb and trotzdem show B1. Remember that after weil, dass and wenn the verb goes to the end.'],
          ['No time to check', 'Keep five minutes at the end and reread only the verbs and endings. That is where most mistakes are.'],
        ],
      },
      cta: {
        title: 'Practise the whole telc B1 exam',
        text: 'The app has the complete telc B1 exam, timed: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck and the oral exam. Your letter is scored on the three criteria. Exam 1 is free.',
        button: 'telc B1 exam guide',
      },
    },
  },
};

const TELC_A2_LETTERS: Letter[] = [
  {
    topic: 'Einladung zum Geburtstag',
    register: 'informal',
    situation: 'Ihr Kollege Paul feiert am Samstag seinen 30. Geburtstag und hat Sie eingeladen. Antworten Sie ihm.',
    points: ['Danke für die Einladung', 'Wann kommen Sie?', 'Was bringen Sie mit?', 'Wie kommt man zu Paul?'],
    letter: `Lieber Paul,

danke für deine Einladung! Ich komme gern zu deiner Party. Ich arbeite am Samstag bis 18 Uhr, deshalb bin ich erst um 19 Uhr bei dir. Ich bringe einen Nudelsalat mit. Ist das okay?

Bis Samstag!
Viele Grüße
Mehmet`,
  },
  {
    topic: 'Kino absagen',
    register: 'informal',
    situation: 'Sie wollten am Freitag mit Ihrer Freundin Anna ins Kino gehen. Sie können nicht. Schreiben Sie Anna.',
    points: ['Warum schreiben Sie?', 'Warum können Sie nicht?', 'Neuer Termin', 'Welcher Film?'],
    letter: `Liebe Anna,

es tut mir leid, aber ich kann am Freitag nicht ins Kino gehen. Meine Mutter kommt zu Besuch und ich muss sie vom Bahnhof abholen. Hast du nächsten Dienstag Zeit? Dann können wir den Film zusammen sehen.

Liebe Grüße
Nadia`,
  },
  {
    topic: 'Paket bei der Nachbarin',
    register: 'semiformal',
    situation: 'Sie bekommen morgen ein Paket, aber Sie sind nicht zu Hause. Schreiben Sie Ihrer Nachbarin, Frau Schmidt.',
    points: ['Ihre Bitte', 'Warum sind Sie nicht zu Hause?', 'Wann holen Sie das Paket ab?', 'Dank'],
    letter: `Liebe Frau Schmidt,

morgen kommt ein Paket für mich, aber ich bin den ganzen Tag bei der Arbeit. Können Sie das Paket bitte für mich annehmen? Ich hole es am Abend um 19 Uhr bei Ihnen ab. Vielen Dank!

Viele Grüße
Ivan Petrov`,
  },
  {
    topic: 'Hilfe beim Umzug',
    register: 'informal',
    situation: 'Ihr Freund Tim zieht am Wochenende um und fragt, ob Sie helfen können. Antworten Sie ihm.',
    points: ['Können Sie helfen?', 'Wann haben Sie Zeit?', 'Was können Sie machen?', 'Essen nach dem Umzug'],
    letter: `Hallo Tim,

klar helfe ich dir beim Umzug! Am Samstag habe ich den ganzen Tag Zeit. Ich kann um 9 Uhr bei dir sein. Ich habe ein Auto, also kann ich die Kisten fahren. Und danach bestellen wir zusammen Pizza, oder?

Bis Samstag!
Luca`,
  },
  {
    topic: 'Krank im Deutschkurs',
    register: 'semiformal',
    situation: 'Sie sind krank und können morgen nicht in den Deutschkurs kommen. Schreiben Sie Ihrem Kursleiter, Herrn Braun.',
    points: ['Warum schreiben Sie?', 'Wie lange sind Sie krank?', 'Hausaufgaben', 'Test nächste Woche'],
    letter: `Lieber Herr Braun,

leider bin ich krank und kann morgen und übermorgen nicht in den Kurs kommen. Ich habe Fieber und muss zu Hause bleiben. Können Sie mir bitte die Hausaufgaben schicken? Dann kann ich zu Hause lernen.

Viele Grüße
Fatma Yildiz`,
  },
  {
    topic: 'Grüße aus dem Urlaub',
    register: 'informal',
    situation: 'Sie sind im Urlaub. Schreiben Sie Ihrer Freundin Sophie eine Karte.',
    points: ['Wo sind Sie?', 'Wie ist das Wetter?', 'Was machen Sie jeden Tag?', 'Wann kommen Sie zurück?'],
    letter: `Liebe Sophie,

viele Grüße aus Italien! Ich bin mit meiner Familie am Gardasee. Das Wetter ist super, jeden Tag 30 Grad. Morgens gehen wir schwimmen und abends essen wir Pizza oder Eis. Am Sonntag fahren wir wieder nach Hause.

Bis bald!
Deine Olga`,
  },
];

const TELC_A2_PHRASES: WritingGuide['phrases'] = [
  { register: 'informal', groups: [
    { title: 'Anrede', items: ['Liebe Anna,', 'Lieber Paul,', 'Hallo Tim,'] },
    { title: 'Danke', items: ['danke für deine Einladung!', 'vielen Dank für deine Nachricht!'] },
    { title: 'Zusage und Absage', items: ['Ich komme gern.', 'Es tut mir leid, aber ich kann nicht.', 'Leider habe ich keine Zeit.'] },
    { title: 'Vorschlag', items: ['Hast du am … Zeit?', 'Wir können … zusammen …'] },
    { title: 'Gruß', items: ['Viele Grüße', 'Liebe Grüße', 'Bis bald!'] },
  ] },
  { register: 'semiformal', groups: [
    { title: 'Anrede', items: ['Liebe Frau Schmidt,', 'Lieber Herr Braun,'] },
    { title: 'Bitte', items: ['Können Sie bitte …?', 'Könnten Sie mir bitte …?'] },
    { title: 'Grund', items: ['Leider bin ich krank.', 'Ich bin nicht zu Hause, weil …'] },
    { title: 'Gruß', items: ['Viele Grüße', 'Vielen Dank und viele Grüße'] },
  ] },
];

const TELC_A2: WritingGuide = {
  exam: 'telc-a2',
  letters: TELC_A2_LETTERS,
  phrases: TELC_A2_PHRASES,
  copy: {
    de: {
      slug: 'telc-a2-schreiben',
      title: 'telc A2 Schreiben: Formular und 6 Beispielbriefe',
      description: 'telc A2 (Start Deutsch 2) Schreiben: So funktionieren Formular und kurzer Brief, so wird bewertet. 6 Beispielbriefe mit etwa 40 Wörtern, Redemittel und typische Fehler.',
      h1: 'telc A2 Schreiben: Formular und 6 Beispielbriefe',
      lede: 'Der Teil Schreiben in der telc A2 Prüfung (Start Deutsch 2) ist kurz, aber hier verschenken viele Punkte. Auf dieser Seite sehen Sie, wie beide Teile funktionieren, und sechs kurze Briefe, so wie sie in der Prüfung gut ankommen.',
      how: {
        title: 'So funktioniert der Teil Schreiben',
        paras: [
          'Lesen und Schreiben machen Sie zusammen in 50 Minuten. Für das Schreiben gibt es 15 von 60 Punkten. Wörterbücher sind nicht erlaubt.',
          'In Teil 1 füllen Sie ein Formular aus. Sie lesen einen kurzen Text über eine Person und tragen fünf fehlende Angaben ein, zum Beispiel Wohnort, Geburtsdatum oder Familienstand. Jede richtige Angabe bringt einen Punkt.',
          'In Teil 2 schreiben Sie einen kurzen Brief oder eine Nachricht, etwa 40 Wörter. In der Aufgabe stehen vier Punkte, und Sie wählen drei davon aus. Zu jedem Punkt schreiben Sie ein oder zwei Sätze. Für jeden Punkt gibt es bis zu drei Punkte, dazu einen Punkt für eine passende Anrede und einen Gruß.',
        ],
      },
      structure: {
        title: 'So bauen Sie den Brief auf',
        steps: [
          ['Anrede', 'Freunde: „Liebe Anna,“ oder „Hallo Tim,“. Eine bekannte Person mit Sie: „Liebe Frau Schmidt,“.'],
          ['Drei Punkte', 'Wählen Sie die drei Punkte, zu denen Ihnen am schnellsten etwas einfällt. Ein oder zwei Sätze pro Punkt.'],
          ['Gruß und Name', '„Viele Grüße“ oder „Liebe Grüße“ und Ihr Vorname. Diesen Punkt bekommen Sie fast geschenkt.'],
        ],
      },
      phrasesTitle: 'Redemittel für kurze Briefe',
      examplesTitle: '6 Beispielbriefe',
      examplesLead: 'Jeder Brief behandelt drei der vier Punkte und hat etwa 40 bis 50 Wörter. Mehr müssen Sie nicht schreiben.',
      labels: { formal: 'formell', semiformal: 'halbformell', informal: 'persönlich', situation: 'Aufgabe', points: 'Wählen Sie drei Punkte aus:', letter: 'Beispielbrief', words: 'Wörter' },
      mistakes: {
        title: 'Typische Fehler',
        items: [
          ['Nur zwei Punkte', 'Wer einen Punkt vergisst, verliert gleich drei Punkte. Haken Sie die drei gewählten Punkte am Ende ab.'],
          ['Anrede oder Gruß fehlt', 'Ohne „Liebe …“ und „Viele Grüße“ ist der Punkt für die Form weg, obwohl er so leicht ist.'],
          ['Zu lang geschrieben', '40 Wörter reichen. Ein langer Brief bringt keine Extrapunkte, aber mehr Fehler und weniger Zeit für das Lesen.'],
          ['Formular: Wörter abgeschrieben', 'Im Formular steht nur die Information, kein ganzer Satz. Also „verheiratet“, nicht „Er ist verheiratet“.'],
          ['Du und Sie gemischt', 'An Freunde schreiben Sie du, an Nachbarn, Lehrer oder Chefs Sie. Bleiben Sie im ganzen Brief dabei.'],
        ],
      },
      cta: {
        title: 'Die ganze telc A2 Prüfung üben',
        text: 'In der App machen Sie die komplette telc A2 Prüfung mit Zeitlimit: Hören, Lesen, Schreiben und Sprechen. Ihr Brief wird automatisch bewertet. Prüfung 1 ist kostenlos.',
        button: 'telc A2 Prüfungsseite',
      },
    },
    en: {
      slug: 'telc-a2-writing',
      title: 'telc A2 writing: the form and 6 sample letters',
      description: 'telc A2 (Start Deutsch 2) Schreiben explained: the form, the short letter and how they are scored. 6 sample letters of about 40 words, useful phrases and common mistakes.',
      h1: 'telc A2 writing: the form and 6 sample letters',
      lede: 'The writing part of the telc A2 exam (Start Deutsch 2) is short, but many candidates lose easy points here. This page shows how both parts work, with six short letters of the kind that score well.',
      how: {
        title: 'How the writing part works',
        paras: [
          'Reading and writing share one 50 minute block. Writing is worth 15 of the 60 points. Dictionaries are not allowed.',
          'In part 1 you fill in a form. You read a short text about a person and add five missing details, such as place of residence, date of birth or marital status. Each correct detail is one point.',
          'In part 2 you write a short letter or message of about 40 words. The task lists four points and you choose three. Write one or two sentences for each. Each point is worth up to three points, plus one point for a fitting greeting and sign-off.',
        ],
      },
      structure: {
        title: 'How to structure the letter',
        steps: [
          ['Greeting', 'Friends: „Liebe Anna,“ or „Hallo Tim,“. Someone you call Sie: „Liebe Frau Schmidt,“.'],
          ['Three points', 'Pick the three points you can answer fastest. One or two sentences each.'],
          ['Sign-off and name', '„Viele Grüße“ or „Liebe Grüße“ and your first name. This point is almost free.'],
        ],
      },
      phrasesTitle: 'Useful phrases for short letters',
      examplesTitle: '6 sample letters',
      examplesLead: 'Each letter covers three of the four points in about 40 to 50 words. You do not need to write more.',
      labels: { formal: 'formal', semiformal: 'semi-formal', informal: 'personal', situation: 'Task', points: 'Choose three points:', letter: 'Sample letter', words: 'words' },
      mistakes: {
        title: 'Common mistakes',
        items: [
          ['Only two points', 'Forgetting a point costs three points at once. Tick off your three points at the end.'],
          ['No greeting or sign-off', 'Without „Liebe …“ and „Viele Grüße“ you lose the point for form, although it is so easy.'],
          ['Writing too much', '40 words are enough. A long letter earns no extra points, only more mistakes and less time for reading.'],
          ['Form: whole sentences', 'The form only takes the information, not a sentence. So „verheiratet“, not „Er ist verheiratet“.'],
          ['Mixing du and Sie', 'Use du with friends and Sie with neighbours, teachers or bosses, and keep it the same in the whole letter.'],
        ],
      },
      cta: {
        title: 'Practise the whole telc A2 exam',
        text: 'The app has the complete telc A2 exam, timed: Hören, Lesen, Schreiben and Sprechen. Your letter is scored automatically. Exam 1 is free.',
        button: 'telc A2 exam guide',
      },
    },
  },
};

export const WRITING: Record<WritingId, WritingGuide> = {
  'telc-b1': TELC_B1,
  'telc-a2': TELC_A2,
  dtz: {
    exam: 'dtz',
    letters: DTZ_LETTERS,
    phrases: DTZ_PHRASES,
    copy: {
      de: {
        slug: 'dtz-brief-schreiben',
        title: 'DTZ Brief schreiben: 6 Musterbriefe mit Redemitteln (A2/B1)',
        description: 'DTZ Schreiben: So funktioniert die Aufgabe, so ist ein Brief aufgebaut. 6 Musterbriefe zu typischen Themen, Redemittel für formelle und informelle Briefe und die häufigsten Fehler.',
        h1: 'DTZ Brief schreiben: 6 Musterbriefe',
        lede: 'Im DTZ schreiben Sie einen Brief oder eine E-Mail zu einer Alltagssituation. Hier sehen Sie, wie die Aufgabe funktioniert, wie ein guter Brief aufgebaut ist, und sechs Musterbriefe zu Themen, die oft vorkommen.',
        how: {
          title: 'So funktioniert die Aufgabe',
          paras: [
            'Sie bekommen zwei Aufgaben und wählen eine davon. Für den Brief haben Sie 30 Minuten. In der Aufgabe steht eine Situation, zum Beispiel ein Problem in der Wohnung oder eine Einladung, und vier Punkte, zu denen Sie etwas schreiben sollen.',
            'Bewertet wird, ob Sie alle vier Punkte bearbeiten, ob der Brief zur Situation passt (Anrede, Gruß, Sie oder du) und wie korrekt Ihr Deutsch ist. Die Prüfer entscheiden, ob Ihr Brief eher A2 oder B1 entspricht. Für B1 schreiben Sie am besten 80 Wörter oder mehr und verbinden Ihre Sätze mit weil, dass oder wenn. Die Musterbriefe unten haben etwa 110 bis 130 Wörter, das schaffen Sie in 30 Minuten gut.',
            'Die Reihenfolge der Punkte können Sie selbst wählen. Wichtig ist nur, dass Sie zu jedem Punkt mindestens einen oder zwei Sätze schreiben.',
          ],
        },
        structure: {
          title: 'So bauen Sie den Brief auf',
          steps: [
            ['Betreff', 'Nur bei formellen Briefen und E-Mails: worum es geht, in wenigen Wörtern.'],
            ['Anrede', 'Formell mit „Sehr geehrte …“, informell mit „Liebe …“ oder „Hallo …“. Danach ein Komma, und der Text beginnt klein.'],
            ['Einleitung', 'Ein Satz, warum Sie schreiben.'],
            ['Die vier Punkte', 'Zu jedem Punkt ein bis drei Sätze. Am besten ein Absatz pro Punkt oder pro zwei Punkte.'],
            ['Schluss', 'Ein Dank, eine Bitte um Antwort oder ein guter Wunsch.'],
            ['Gruß und Name', 'Formell „Mit freundlichen Grüßen“, informell „Liebe Grüße“ oder „Viele Grüße“, dann Ihr Name.'],
          ],
        },
        phrasesTitle: 'Redemittel für den Brief',
        examplesTitle: '6 Musterbriefe',
        examplesLead: 'Jeder Brief bearbeitet alle vier Punkte und entspricht dem Niveau B1. Lesen Sie zuerst die Aufgabe und überlegen Sie, was Sie selbst schreiben würden.',
        labels: { formal: 'formell', semiformal: 'halbformell', informal: 'informell', situation: 'Aufgabe', points: 'Schreiben Sie etwas zu diesen Punkten:', letter: 'Musterbrief', words: 'Wörter' },
        mistakes: {
          title: 'Die häufigsten Fehler',
          items: [
            ['Ein Punkt fehlt', 'Das kostet am meisten. Haken Sie die vier Punkte vor dem Abgeben einzeln ab.'],
            ['Sie und du gemischt', 'Wer „Sehr geehrte Frau Becker“ schreibt, bleibt beim Sie, auch bei Ihnen, Ihr und Ihre (groß).'],
            ['Falscher Gruß', '„Liebe Grüße“ an die Hausverwaltung oder „Mit freundlichen Grüßen“ an eine Freundin passt nicht.'],
            ['Nur kurze Hauptsätze', 'Für B1 brauchen Sie auch Nebensätze: weil, dass, wenn, ob. Achten Sie darauf, dass das Verb dann am Ende steht.'],
            ['Text auswendig gelernt', 'Ein auswendig gelernter Brief passt selten genau zur Aufgabe. Lernen Sie lieber die Redemittel und üben Sie mit vielen Situationen.'],
          ],
        },
        cta: {
          title: 'Den ganzen DTZ unter Prüfungsbedingungen üben',
          text: 'In der App machen Sie den kompletten DTZ: Hören, Lesen, Schreiben und Sprechen, mit Zeitlimit. Ihr Brief wird nach den Kriterien der Prüfung bewertet, und Sie sehen, ob er eher A2 oder B1 ist. Prüfung 1 ist kostenlos.',
          button: 'DTZ-Prüfungsseite',
        },
      },
      en: {
        slug: 'dtz-letter-writing',
        title: 'DTZ letter writing: 6 model letters with useful phrases (A2/B1)',
        description: 'DTZ Schreiben explained: how the task works and how to structure your letter. 6 model letters on common topics, phrases for formal and informal letters, and the most common mistakes.',
        h1: 'DTZ letter writing: 6 model letters',
        lede: 'In the DTZ you write a letter or email about an everyday situation. This page shows how the task works, how a good letter is built, and six model letters on topics that come up often.',
        how: {
          title: 'How the task works',
          paras: [
            'You get two tasks and choose one. You have 30 minutes for the letter. The task describes a situation, for example a problem in your flat or an invitation, and gives four points you have to write about.',
            'Examiners check whether you cover all four points, whether the letter fits the situation (greeting, sign-off, Sie or du) and how accurate your German is. They decide whether your letter is closer to A2 or B1. For B1, aim for 80 words or more and link your sentences with weil, dass or wenn. The model letters below have about 110 to 130 words, which is doable in 30 minutes.',
            'You can cover the points in any order. What matters is that each point gets at least one or two sentences.',
          ],
        },
        structure: {
          title: 'How to structure the letter',
          steps: [
            ['Betreff (subject)', 'Formal letters and emails only: what it is about, in a few words.'],
            ['Greeting', 'Formal: „Sehr geehrte …“. Informal: „Liebe …“ or „Hallo …“. Put a comma after it and start the next line with a lowercase letter.'],
            ['Opening', 'One sentence on why you are writing.'],
            ['The four points', 'One to three sentences for each point, ideally one paragraph per point or per two points.'],
            ['Closing', 'A thank you, a request for a reply or a good wish.'],
            ['Sign-off and name', 'Formal: „Mit freundlichen Grüßen“. Informal: „Liebe Grüße“ or „Viele Grüße“. Then your name.'],
          ],
        },
        phrasesTitle: 'Useful phrases (Redemittel)',
        examplesTitle: '6 model letters',
        examplesLead: 'Each letter covers all four points at B1 level. Read the task first and think about what you would write before you open the model letter.',
        labels: { formal: 'formal', semiformal: 'semi-formal', informal: 'informal', situation: 'Task', points: 'Write about these points:', letter: 'Model letter', words: 'words' },
        mistakes: {
          title: 'The most common mistakes',
          items: [
            ['A point is missing', 'This costs the most. Tick off the four points one by one before you hand in.'],
            ['Mixing Sie and du', 'If you start with „Sehr geehrte Frau Becker“, stay with Sie, including Ihnen, Ihr and Ihre with a capital I.'],
            ['Wrong sign-off', '„Liebe Grüße“ to the property management or „Mit freundlichen Grüßen“ to a friend does not fit.'],
            ['Only short main clauses', 'For B1 you also need subordinate clauses: weil, dass, wenn, ob. Remember that the verb goes to the end.'],
            ['A memorised letter', 'A letter learned by heart rarely fits the task exactly. Learn the phrases instead and practise with many situations.'],
          ],
        },
        cta: {
          title: 'Practise the whole DTZ under exam conditions',
          text: 'The app has the complete DTZ: Hören, Lesen, Schreiben and Sprechen, timed. Your letter is scored on the exam criteria, and you see whether it is closer to A2 or B1. Exam 1 is free.',
          button: 'DTZ exam guide',
        },
      },
    },
  },
};

export const writingPath = (lang: 'de' | 'en', id: WritingId) =>
  lang === 'de' ? `/de/${WRITING[id].copy.de.slug}/` : `/${WRITING[id].copy.en.slug}/`;

export const wordCount = (s: string) => s.split(/\s+/).filter((w) => /[A-Za-zÄÖÜäöüß0-9]/.test(w)).length;
