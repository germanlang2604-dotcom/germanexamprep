import type { Dict, ExamCopy } from './types';
import { timeline } from '../data/exams';

const min = (n: number, approx?: boolean) => `${approx ? 'ca. ' : ''}${n} Min.`;
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const SD1_MODULES: ExamCopy['modules'] = {
  hoeren: {
    summary: 'Kurze Alltagsgespräche, Durchsagen und Telefonansagen.',
    teile: [
      'Kurze Alltagsgespräche. Zu jedem wählen Sie a, b oder c.',
      'Durchsagen an öffentlichen Orten, zum Beispiel am Bahnhof oder im Kaufhaus. Sie entscheiden: richtig oder falsch.',
      'Nachrichten am Telefon und kurze Ansagen. Sie wählen a, b oder c.',
    ],
  },
  lesen: {
    summary: 'Kurze E-Mails und Briefe, Anzeigen und Schilder.',
    teile: [
      'Zwei kurze Texte, zum Beispiel eine E-Mail oder ein Brief. Sie entscheiden, ob die Aussagen richtig oder falsch sind.',
      'Anzeigen und kurze Internetseiten. Zu jeder Situation wählen Sie den passenden Text, a oder b.',
      'Schilder und Aushänge, zum Beispiel in einer Arztpraxis oder einem Geschäft. Sie entscheiden: richtig oder falsch.',
    ],
  },
  schreiben: {
    summary: 'Ein Formular ausfüllen, dann eine kurze persönliche Nachricht schreiben.',
    teile: [
      'Ein Formular mit fünf fehlenden Angaben ergänzen, zum Beispiel eine Kursanmeldung.',
      'Eine kurze Nachricht mit etwa 30 Wörtern schreiben, etwa eine E-Mail oder eine Notiz, zu drei vorgegebenen Punkten.',
    ],
  },
  sprechen: {
    summary: 'Eine Sprechprüfung in der Kleingruppe: sich vorstellen, Fragen stellen und beantworten, Bitten äußern.',
    teile: [
      'Sich anhand von Stichwörtern vorstellen: Name, Alter, Land, Wohnort, Sprachen, Beruf und Hobbys. Dazu kann gehören, ein Wort zu buchstabieren oder eine Zahl zu nennen.',
      'Mit Wortkarten Fragen zu einem Alltagsthema stellen und beantworten.',
      'Mit Bildkarten Bitten formulieren und darauf reagieren.',
    ],
  },
};

const SD1_TIPS: ExamCopy['tips'] = [
  { t: 'Die Vorstellung auswendig lernen', d: 'Sprechen Teil 1 fragt immer dieselben Angaben ab: Name, Alter, Land, Wohnort, Sprachen, Beruf und Hobbys. Bereiten Sie für jeden Punkt einen klaren Satz vor und üben Sie, Ihren Namen zu buchstabieren.' },
  { t: 'Erst die Aufgaben lesen, dann hören', d: 'Vor jedem Hörtext haben Sie Zeit, die Aufgaben zu lesen. Unterstreichen Sie Tage, Uhrzeiten und Preise, denn genau danach wird gefragt.' },
  { t: 'Jeden Punkt in der Nachricht beantworten', d: 'In Schreiben Teil 2 zählt jeder der drei Punkte. Ein einfacher Satz pro Punkt bringt mehr als ein langer Text, der einen Punkt vergisst.' },
  { t: 'Zahlen sicher verstehen', d: 'Preise, Telefonnummern, Daten und Uhrzeiten kommen in allen Teilen vor. Sprechen Sie sie laut, bis Sie sie im normalen Tempo verstehen.' },
];

export const de: Dict = {
  lang: 'de',
  meta: {
    homeTitle: 'German Exam Simulator | Übungsprüfungen für telc, Goethe & DTZ, App und Web',
    homeDescription: 'Komplette Übungsprüfungen für telc A1, A2, B1, Goethe-Zertifikat A1 bis C1 und den DTZ; Goethe B2 und C1 laufen im Browser (Web-App). Mit Zeitlimit wie in der echten Prüfung, bewertet wie das Zertifikat, mit simulierter mündlicher Prüfung. Prüfung 1 ist kostenlos.',
  },

  fx: {
    min,
    parts: (n) => pl(n, 'Teil', 'Teile'),
    tasks: (n) => pl(n, 'Aufgabe', 'Aufgaben'),
    items: (n) => pl(n, 'Aufgabe', 'Aufgaben'),
    points: (n) => pl(n, 'Punkt', 'Punkte'),
    unit: (m) => m.unit === 'parts' ? pl(m.count, 'Teil', 'Teile') : m.unit === 'tasks' ? pl(m.count, 'Aufgabe', 'Aufgaben') : m.unit === 'theme' ? "1 von 2 Themen" : m.unit === 'letter' ? '1 Brief' : '1 Aufgabe, A oder B',
    prep: (n) => `+ ${n} Min. Vorbereitung`,
    shared: (n, other) => `${n} Min. inkl. ${other}`,
    group: 'Kleingruppe',
    pair: 'Paarprüfung',
    playedOnce: 'jeder Text nur einmal',
    chip: (c) => {
      switch (c.t) {
        case 'total': return `${c.n} Punkte insgesamt`;
        case 'passFrom': return `bestanden ab ${c.n}`;
        case 'writtenOral': return `${c.w} schriftlich + ${c.o} mündlich`;
        case 'sixtyEach': return '60 % in jedem Teil';
        case 'perSkill': return `4 × ${c.n} Punkte`;
        case 'minWrittenOral': return `mind. ${c.w} schriftlich + ${c.o} mündlich`;
        case 'modules': return `${c.n} Module × ${c.max}`;
        case 'passEach': return `je ab ${c.n} bestanden`;
        case 'dtzResult': return 'Ergebnis A2 oder B1';
        case 'dtzSprechen': return 'Sprechen muss B1 sein';
      }
    },
    passShort: (e) => {
      switch (e.id) {
        case 'telc-b1': return '135/225 schriftlich · 45/75 mündlich';
        case 'telc-b2': return "135/225 schriftlich · 45/75 mündlich";
        case 'telc-c1': return "99/166 schriftlich · 29/48 mündlich · 128/214 gesamt";
        case 'goethe-a2': return '60/100, davon 45 schriftlich + 15 mündlich';
        case 'goethe-b1': return '60/100 in jedem Modul';
        case 'dtz': return 'B1 im Sprechen + ein weiterer Teil';
        default: { const r = e.scoring.rows[0]; return `${r.pass} von ${r.max} Punkten`; }
      }
    },
    list: (items) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`,
  },

  moduleName: { hoeren: 'Hörverstehen', lesen: 'Leseverstehen', sprachbausteine: 'Grammatik und Wortschatz', schreiben: 'Schriftlicher Ausdruck', sprechen: 'Mündliche Prüfung' },
  rowLabel: { total: 'Gesamt', written: 'Schriftliche Prüfung', oral: 'Mündliche Prüfung', hl: 'Hören + Lesen', mustB1: 'muss B1 sein' },
  family: {
    telc: { tag: 'telc Deutsch', desc: 'Für Visum, Familiennachzug, Niederlassungserlaubnis und Einbürgerung.' },
    dtz: { tag: 'Deutsch-Test für Zuwanderer', desc: 'Die Abschlussprüfung des Integrationskurses. Ein Test, das Ergebnis ist A2 oder B1.' },
    goethe: { tag: 'Goethe-Zertifikat', desc: 'Weltweit bekannt. Die B1-Module lassen sich einzeln ablegen.' },
  },
  levels: { B2: 'Mittelstufe', C1: 'Fortgeschritten', integration: 'Integrationskurs' },

  nav: { webApp: 'Web-App', how: 'So funktioniert’s', exams: 'Prüfungen', pricing: 'Preise', download: 'App laden', language: 'Sprache', home: 'Start', skip: 'Zum Inhalt springen', menu: 'Menü', close: 'Schließen', terms: 'Preise und Bedingungen' },
  store: { play: 'Google Play', apple: 'App Store', playLong: 'Jetzt bei Google Play', appleLong: 'Laden im App Store' },

  hero: {
    eyebrow: 'telc · Goethe · DTZ | A1 – C1',
    web: { badge: 'Neu · Web-App', text: 'Komplette Simulationen von Deutschprüfungen laufen jetzt im Browser, ohne App.', cta: 'Web-App öffnen', guide: 'Deutschprüfungen im Browser' },
    h1a: 'Wissen, wo Sie stehen,',
    h1em: 'bevor es ernst wird.',
    lede: 'Komplette Modelltests für telc, Goethe und DTZ von A1 bis C1. Lesen, Hören, Schreiben und Sprechen mit der echten Zeit, und am Ende zeigt die Punktzahl, woran Sie noch arbeiten sollten.',
    rating: '5,0 im App Store und bei Google Play',
    free: 'Prüfung 1 ist kostenlos',
  },
  story: {
    eyebrow: 'Eine Prüfung, von Anfang bis Ende',
    h2: 'Jedes Modul. Jeder Teil. Mit Zeitlimit.',
    p: 'Wählen Sie Ihre Prüfung und scrollen Sie. Teile, Zeiten und Bewertung passen sich an.',
    note: 'Das Handy zeigt Beispielaufgaben aus der App. Teile, Zeiten und Bewertung folgen dem offiziellen Format der gewählten Prüfung.',
    heads: {
      lesen: 'Lesen gegen die Uhr.',
      hoeren: 'Hören im Prüfungstempo.',
      schreiben: 'Den Brief schreiben, der verlangt wird.',
      sprechen: 'Die mündliche Prüfung mit simuliertem Partner.',
      result: 'Bewertet wie das Zertifikat.',
    },
    sprechenLead: 'Die meisten Apps lassen die mündliche Prüfung weg. Hier übernimmt ein simulierter Prüfungspartner die Rolle des zweiten Prüflings.',
  },
  picker: { exam: 'Prüfung', level: 'Niveau', soon: 'bald', web: "Web" },
  formats: {
    eyebrow: 'Prüfung wählen',
    h2: 'Drei Prüfungsformate. Ein Simulator.',
    p: 'Wählen Sie die Prüfung, für die Sie angemeldet sind. Jedes Niveau enthält komplette Übungsprüfungen, und Prüfung 1 jedes Formats ist kostenlos.',
    guide: 'Ratgeber',
    soon: 'BALD',
    dtzScale: 'Hören + Lesen, 45 Punkte',
    below: 'unter A2',
    dtzFoot: 'Das Sprechen entscheidet: Ohne B1 in der mündlichen Prüfung steht A2 auf dem Zertifikat.',
  },
  scoring: {
    eyebrow: 'Ehrliche Bewertung',
    h2: 'Wissen, wo die Punkte geblieben sind.',
    colModule: 'Modul · Teil',
    colMax: 'Max. Punkte',
    colPass: 'Bestanden ab',
    source: 'Auf Grundlage der veröffentlichten Prüfungsordnungen von telc, Goethe-Institut und g.a.s.t., geprüft im September 2026.',
  },
  pricing: {
    eyebrow: 'Preise',
    h2: 'Kostenlos starten. Für den Prüfungsmonat upgraden.',
    free: 'Kostenlos', freePer: 'ohne Konto', freeList: ['Prüfung 1 jedes Formats', 'Ohne Zeitlimit', 'Sprechen einmal pro Tag'], freeBtn: 'App laden',
    week: 'Wochenpass', weekPer: '7 Tage voller Zugriff', weekList: ['Alle Prüfungen freigeschaltet', 'Sprechen 2× pro Tag', 'Keine lange Bindung'], weekBtn: 'Woche freischalten',
    month: 'Monatsabo Premium', monthPer: 'pro Monat · jederzeit kündbar', monthList: ['Alle Prüfungen freigeschaltet', 'Sprechen 3× pro Tag', 'Verlängert sich monatlich'], monthBtn: 'Monat freischalten',
    best: 'BESTER WERT',
    fine: 'Die Preise variieren je nach Region und werden in der App in Ihrer Währung angezeigt.',
    scope: "Web-Pässe gelten nur für die Web-Prüfungen (Goethe B2 und C1, telc B2 und C1). Die mobile App (A1–B1 und DTZ) hat ein eigenes Abo im App Store / bei Google Play, und ein App-Abo schaltet die Web-Prüfungen nicht frei.",
    app: { title: 'Mobile App', sub: 'telc, Goethe und DTZ von A1 bis B1 auf dem Handy, gekauft im App Store oder bei Google Play.' },
    web: {
      title: 'Web-App',
      sub: 'Ein Web-Pass öffnet alle Web-Prüfungen, telc und Goethe zusammen: Goethe B2 und C1, telc B2 und C1. Im Browser, ohne App.',
      freePer: 'mit kostenlosem Konto', freeList: ['Exam 1: Lesen, Hören und Schreiben', 'Schreiben mit automatischer Bewertung nach den offiziellen Kriterien (2 pro Tag)', 'Ohne Zeitlimit'], freeBtn: 'Kostenlos starten',
      weekPer: '7 Tage · einmal zahlen, keine Verlängerung', weekList: ['Alle Web-Prüfungen, telc und Goethe', 'Simulation der Sprechen-Prüfung 2× pro Tag', 'Schreiben-Bewertung für alle Prüfungen'],
      monthPer: '30 Tage · einmal zahlen, keine Verlängerung', monthList: ['Alle Web-Prüfungen, telc und Goethe', 'Simulation der Sprechen-Prüfung 3× pro Tag', 'Schreiben-Bewertung für alle Prüfungen'],
      openBtn: 'Web-App öffnen',
      fine: 'Preise in US-Dollar, in Europa in Euro (gleiche Beträge); Mehrwert- oder Umsatzsteuer ist enthalten, soweit sie anfällt. Zahlung über Creem (Armitage Labs OÜ, Estland).',
      details: 'Preise und Bedingungen',
    },
  },
  final: { h2a: 'In die Prüfung gehen, als wäre es', h2em: 'nicht das erste Mal.', p: 'Laden Sie die App und machen Sie noch heute Ihre erste komplette Übungsprüfung. Prüfung 1 ist kostenlos, ohne Konto.' },
  footer: {
    privacy: 'Datenschutz',
    contact: 'Kontakt',
    disclaimer: 'German Exam Simulator ist ein unabhängiges Vorbereitungstool. Es steht in keiner Verbindung zu telc gGmbH, g.a.s.t. e.V. oder dem Goethe-Institut und wird von diesen weder genehmigt noch unterstützt.',
    languages: 'Sprachen',
    exams: 'Prüfungsratgeber',
    legal: "Rechtliches",
    pricing: "Web-Preise",
    terms: "AGB",
    refund: "Erstattung",
    impressum: "Impressum",
  },

  exam: {
    crumbExams: 'Prüfungen',
    written: 'Schriftliche Prüfung',
    oral: 'Mündliche Prüfung',
    passMark: 'Bestehensgrenze',
    glanceTitle: 'Der Prüfungstag auf einen Blick',
    glanceNote: 'Je nach Prüfungszentrum findet die mündliche Prüfung am selben Tag wie die schriftliche statt oder an einem anderen Tag.',
    prepLabel: 'Vorbereitung',
    whoTitle: 'Für wen ist diese Prüfung?',
    modulesTitle: (e) => (e.id === 'dtz' ? 'Aufbau des DTZ, Teil für Teil' : `Aufbau der ${e.short} Prüfung, Teil für Teil`),
    modulesLead: 'Was jedes Modul von Ihnen verlangt, in der Reihenfolge der Prüfung.',
    scoringTitle: (e) => (e.id === 'dtz' ? 'So wird der DTZ bewertet' : `So wird die ${e.short} Prüfung bewertet`),
    tipsTitle: (e) => (e.id === 'dtz' ? 'So bereiten Sie sich auf den DTZ vor' : `So bereiten Sie sich auf die ${e.short} Prüfung vor`),
    faqTitle: (e) => `${e.short} Prüfung: Fragen und Antworten`,
    guideLabel: (e) => `${e.short} Prüfung`,
    sample: {
      title: (e) => `${e.short} Beispielaufgaben`,
      lead: 'Zwei kurze Aufgaben im Format der Prüfung, von uns erstellt (keine Originalaufgaben).',
      answer: 'Lösung anzeigen',
    },
    ctaTitle: (e) => (e.id === 'dtz' ? 'Den kompletten DTZ üben' : `Die komplette ${e.short} Prüfung üben`),
    ctaText: 'Übungsprüfungen mit Zeitlimit und allen Teilen, auch einer simulierten Sprechen-Prüfung, bewertet wie das Zertifikat. Prüfung 1 ist kostenlos, ohne Konto.',
    relatedTitle: 'Weitere Prüfungen',
    checked: 'Abgeglichen mit dem offiziellen Prüfungsformat im September 2026.',
    faqDuration: (e, d) => {
      const t = timeline(e);
      const parts = t.written.map((b) => `${b.mods.map((m) => m.de).join(' + ')} ${d.fx.min(b.minutes, b.approx)}`);
      const prep = t.oral.find((b) => b.prep);
      return {
        q: e.id === 'dtz' ? 'Wie lange dauert der DTZ?' : `Wie lange dauert die ${e.short} Prüfung?`,
        a: `Die schriftliche Prüfung dauert ${e.written} Minuten: ${d.fx.list(parts)}. Die mündliche Prüfung dauert etwa ${e.oral} Minuten${prep ? `, nach ${prep.minutes} Minuten Vorbereitung` : ''}.`,
      };
    },
    faqPass: (e, copy) => ({
      q: e.id === 'dtz' ? 'Welches Ergebnis brauche ich im DTZ?' : `Wie viele Punkte brauche ich für ${e.short}?`,
      a: copy.scoring,
    }),
    faqApp: (e) => ({
      q: e.id === 'dtz' ? 'Wie kann ich mich zu Hause auf den DTZ vorbereiten?' : `Wie kann ich mich zu Hause auf ${e.short} vorbereiten?`,
      a: `German Exam Simulator enthält komplette ${e.short}-Übungsprüfungen mit denselben Teilen und Zeiten wie die echte Prüfung, einschließlich einer simulierten Sprechen-Prüfung, und bewertet sie wie das Zertifikat. Prüfung 1 ist kostenlos und ohne Konto nutzbar.`,
    }),
    web: {
      badge: "Web-Prüfung · im Browser",
      start: "Kostenlos starten",
      startNote: "Kostenloses Konto. Exam 1 Lesen, Hören und Schreiben sind gratis. Keine App nötig.",
      ctaTitle: (e) => `Die komplette ${e.short}-Probeprüfung im Browser`,
      ctaText: "Vier Module mit den offiziellen Zeiten. Lesen und Hören werden sofort ausgewertet; Schreiben und Sprechen werden automatisch nach den offiziellen Kriterien bewertet, mit Rückmeldung. Sprechen ist eine Simulation der Paarprüfung mit simulierter Prüferin und Prüfungspartnerin.",
      startNoteTelc: "Kostenloses Konto. Exam 1 Leseverstehen, Sprachbausteine, Hörverstehen und Schriftlicher Ausdruck sind gratis. Keine App nötig.",
      ctaTextTelc: "Fünf Teile mit den offiziellen Zeiten: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck und Mündlicher Ausdruck. Lesen, Sprachbausteine und Hören werden sofort ausgewertet; Brief und mündliche Prüfung werden automatisch nach den offiziellen telc-Kriterien bewertet, mit Rückmeldung. Die mündliche Prüfung ist eine Simulation der Paarprüfung mit simulierter Prüferin und Prüfungspartner.",
      ctaTextTelcC1: "Fünf Teile mit den offiziellen Zeiten: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck und Mündlicher Ausdruck. Lesen, Sprachbausteine und Hören werden sofort ausgewertet; Text und mündliche Prüfung werden automatisch nach den offiziellen telc-Kriterien bewertet, mit Rückmeldung. Die mündliche Prüfung ist eine Simulation der Paarprüfung mit simulierter Prüferin und Prüfungspartner.",
      priceTitle: "Web-Tarife",
      week: "7-Tage-Pass", month: "30-Tage-Pass", perWeek: "einmal zahlen, 7 Tage", perMonth: "einmal zahlen, 30 Tage",
      limitWeek: "Simulation der Sprechen-Prüfung: 2-mal pro Tag; Schreiben-Bewertung für alle Prüfungen", limitMonth: "Simulation der Sprechen-Prüfung: 3-mal pro Tag; Schreiben-Bewertung für alle Prüfungen",
      includes: ["Alle Web-Prüfungen, telc und Goethe: Goethe B2 und C1, telc B2 und C1", "Automatische Bewertung von Schreiben und Sprechen nach den offiziellen Kriterien, mit Rückmeldung", "Einmal zahlen, kein Abo: nichts verlängert sich"],
      free: "Kostenlos mit Konto: Exam 1 Lesen, Hören und Schreiben (mit automatischer Bewertung, 2 Schreiben-Bewertungen pro Tag).",
      details: "Preise und Bedingungen",
      faqApp: { q: "Gilt mein App-Abo auch im Web?", a: "Nein. Web-App und mobile App sind getrennte Produkte und werden getrennt gekauft. Ein Abo aus dem App Store oder von Google Play schaltet die Prüfungen in der App frei (A1–B1 und DTZ), nicht die Web-Prüfungen; ein Web-Pass schaltet die Web-Prüfungen frei (Goethe B2 und C1, telc B2 und C1), nicht die App." },
      faq: (e) => ({ q: `Kann ich ${e.short} online üben?`, a: `Ja. ${e.short} läuft im Browser unter germanexamprep.org/app/, eine App brauchen Sie nicht. Mit einem kostenlosen Konto können Sie Exam 1 Lesen, Hören und Schreiben (mit automatischer Bewertung, 2 Schreiben-Bewertungen pro Tag) machen. Ein Web-Pass (bis 31. Dezember 10 $ für 7 Tage oder 15 $ für 30 Tage statt 25 $ und 40 $, einmal zahlen, keine Verlängerung) schaltet alle Web-Prüfungen frei, telc und Goethe, auch die Simulation der Sprechen-Prüfung.` }),
    },
  },

  exams: {
    'telc-a1': {
      title: "telc A1 Prüfung 2026: Aufbau, Punkte & Modelltest",
      description: "telc A1 Prüfung (Start Deutsch 1): 65 Min. schriftlich, 15 Min. Sprechen, bestanden ab 36 von 60 Punkten. Kostenloser Modelltest in der App.",
      h1: 'telc A1 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Start Deutsch 1 / telc Deutsch A1 prüft, ob Sie einfache Alltagssituationen auf Deutsch bewältigen: sich vorstellen, kurze Durchsagen verstehen und ein Formular ausfüllen.',
      purpose: 'Die meisten legen A1 für den Ehegatten- oder Familiennachzug ab, denn die deutschen Botschaften verlangen dafür in der Regel einfache Deutschkenntnisse. telc und das Goethe-Institut nutzen für Start Deutsch 1 dieselben Aufgaben und dieselbe Bewertung, die Vorbereitung ist also identisch.',
      modules: SD1_MODULES,
      scoring: 'Hören, Lesen, Schreiben und Sprechen bringen je 15 Punkte. Es zählt nur die Gesamtpunktzahl: Mit 36 von 60 Punkten haben Sie bestanden, ein starkes Sprechen kann also ein schwächeres Lesen ausgleichen.',
      tips: SD1_TIPS,
      faq: [
        { q: 'Ist telc A1 dasselbe wie Goethe A1?', a: 'Beide sind Start Deutsch 1 mit denselben Aufgaben und derselben Bewertung. telc gibt das Ergebnis in 60 Punkten an, das Goethe-Institut rechnet es auf 100 um. Die Bestehensgrenze liegt in beiden Fällen bei 60 %.' },
        { q: 'Brauche ich A1 für den Ehegattennachzug?', a: 'In den meisten Fällen ja. Für den Ehegatten- oder Familiennachzug verlangen die deutschen Botschaften in der Regel ein A1-Zertifikat wie Start Deutsch 1. Die genauen Regeln für Ihr Land erfahren Sie bei der Botschaft.' },
        { q: "Wie oft kann ich die telc A1 Prüfung wiederholen?", a: "So oft Sie möchten. Es gibt keine Begrenzung; Sie melden sich bei einem telc-Prüfungszentrum einfach erneut an und zahlen die Prüfungsgebühr noch einmal." },
        { q: "Wie lange ist das telc A1 Zertifikat gültig?", a: "telc-Zertifikate haben kein Ablaufdatum. Manche Stellen verlangen aber ein Zertifikat, das nicht älter als ein bestimmtes Datum ist. Fragen Sie im Zweifel dort nach." },
      ],
    },
    'telc-a2': {
      title: "telc A2 Prüfung 2026: Aufbau, Punkte & Modelltest",
      description: "telc Deutsch A2 (Start Deutsch 2): Hören, Lesen, Schreiben in 70 Min., Sprechen 15 Min., bestanden ab 36 von 60. Kostenloser Modelltest in der App.",
      h1: 'telc A2 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Start Deutsch 2 / telc Deutsch A2 zeigt, dass Sie Routinesituationen auf Deutsch meistern: Termine, Einkäufe und kurze Nachrichten von der Arbeit, der Schule oder der Arztpraxis.',
      purpose: 'Viele legen A2 als Etappe zwischen A1 und B1 ab. Manche Arbeitgeber und Ausbildungsprogramme verlangen es, und es ist ein guter Test, bevor Sie sich für B1 anmelden.',
      modules: {
        hoeren: {
          summary: 'Telefonansagen, Radiodurchsagen und ein längeres Gespräch.',
          teile: [
            'Telefonansagen. Sie ergänzen kurze Notizen mit den wichtigsten Informationen, etwa einer Uhrzeit oder einer Nummer.',
            'Kurze Radiodurchsagen, zum Beispiel Nachrichten, Wetter oder Verkehr.',
            'Ein Alltagsgespräch mit fünf Aufgaben.',
          ],
        },
        lesen: { summary: 'Drei Teile mit je fünf Aufgaben. Sie lesen kurze Briefe, Aushänge und Anzeigen.' },
        schreiben: {
          summary: 'Ein Formular ausfüllen, dann eine kurze persönliche Nachricht schreiben.',
          teile: [
            'Ein Formular mit persönlichen Angaben ausfüllen.',
            'Eine kurze persönliche Nachricht schreiben, zum Beispiel eine E-Mail an Freunde oder Kollegen, zu den vorgegebenen Punkten.',
          ],
        },
        sprechen: {
          summary: 'Ein Gespräch mit Partner und Prüfer, meist direkt nach der schriftlichen Prüfung und ohne Vorbereitungszeit.',
          teile: [
            'Fragen zur Person stellen und beantworten.',
            'Über sich und Ihren Alltag sprechen.',
            'Mit dem Partner etwas aushandeln, zum Beispiel einen Termin.',
          ],
        },
      },
      scoring: 'Hören, Lesen, Schreiben und Sprechen bringen je 15 Punkte. Es zählt nur die Gesamtpunktzahl: Mit 36 von 60 Punkten haben Sie bestanden.',
      tips: [
        { t: 'Telefonnotizen üben', d: 'Telefonansagen sind ein großer Teil des Hörens. Trainieren Sie, Namen, Uhrzeiten und Nummern schon beim ersten Hören zu erfassen.' },
        { t: 'Die 50 Minuten einteilen', d: 'Lesen und Schreiben teilen sich einen Zeitblock. Viele lesen zu lange, planen Sie deshalb mindestens 15 Minuten für Formular und Nachricht ein.' },
        { t: 'Jeden Punkt der Nachricht beantworten', d: 'Die Nachricht wird vor allem nach Inhalt bewertet. Geben Sie jedem Punkt einen eigenen, klaren Satz und denken Sie an Anrede und Gruß.' },
        { t: 'Verabreden üben', d: 'In Sprechen Teil 3 verhandeln Sie mit Ihrem Partner. Üben Sie Wendungen zum Vorschlagen, Zusagen und Absagen: Wie wäre es mit …? Das passt mir gut. Leider kann ich da nicht.' },
      ],
      faq: [
        { q: 'Gibt es vor dem Sprechen Vorbereitungszeit?', a: 'In der Regel nicht. Die mündliche Prüfung folgt meist direkt auf die schriftliche, üben Sie also, ohne Notizen zu antworten.' },
        { q: 'Was ist der Unterschied zwischen telc A2 und Goethe A2?', a: 'Beide prüfen das Niveau A2, aber mit unterschiedlichen Aufgaben und Bewertungen. telc A2 wird mit 60 Punkten und einer Bestehensgrenze für die Gesamtpunktzahl bewertet. Goethe A2 vergibt 25 Punkte pro Fertigkeit und verlangt Mindestpunktzahlen im schriftlichen und im mündlichen Teil.' },
        { q: "Wie oft kann ich die telc A2 Prüfung wiederholen?", a: "Ohne Begrenzung. Sie melden sich bei einem telc-Prüfungszentrum erneut an und zahlen die Prüfungsgebühr noch einmal." },
        { q: "Wie lange ist das telc A2 Zertifikat gültig?", a: "telc-Zertifikate haben kein Ablaufdatum. Manche Behörden oder Arbeitgeber verlangen aber ein aktuelles Zertifikat. Fragen Sie im Zweifel dort nach." },
      ],
    },
    'telc-b1': {
      title: "telc B1 Prüfung 2026: Aufbau, Punkte & Modelltest",
      description: "telc B1 Prüfung (Zertifikat Deutsch): 150 Min. schriftlich, 15 Min. mündlich, bestanden ab 135/225 und 45/75. Kostenloser Modelltest in der App.",
      h1: 'telc B1 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Das Zertifikat Deutsch / telc Deutsch B1 zeigt, dass Sie die meisten Alltagssituationen selbstständig auf Deutsch bewältigen: im Beruf, bei Behörden und im Gespräch.',
      purpose: 'B1 ist das Sprachniveau für die Einbürgerung und in den meisten Fällen für die Niederlassungserlaubnis. Auch viele Arbeitgeber verlangen es.',
      modules: {
        lesen: {
          summary: 'Drei Leseaufgaben zu Global-, Detail- und selektivem Verstehen.',
          teile: [
            'Globalverstehen: fünf kurze Texte der passenden Überschrift zuordnen, zehn stehen zur Auswahl.',
            'Detailverstehen: einen längeren Text lesen und fünf Fragen beantworten (a, b oder c).',
            'Selektives Verstehen: zu zehn Situationen die passende Anzeige finden, zwölf stehen zur Auswahl.',
          ],
        },
        sprachbausteine: {
          summary: 'Grammatik und Wortschatz im Kontext: zwei Briefe mit Lücken.',
          teile: [
            'Ein Brief mit zehn Lücken. Für jede Lücke wählen Sie a, b oder c.',
            'Ein zweiter Brief mit zehn Lücken, die Sie aus einer Wortliste füllen.',
          ],
        },
        hoeren: {
          summary: 'Radio, Durchsagen und Gespräche, geprüft auf Global-, Detail- und selektives Verstehen.',
          teile: [
            'Globalverstehen: fünf kurze Texte mit je einer Aussage, richtig oder falsch.',
            'Detailverstehen: ein längeres Gespräch oder Interview mit zehn Aussagen, richtig oder falsch.',
            'Selektives Verstehen: fünf kurze Durchsagen oder Ansagen, richtig oder falsch.',
          ],
        },
        schreiben: {
          summary: 'Ein persönlicher oder halbformeller Brief, der auf eine Situation antwortet und vier Leitpunkte behandelt.',
        },
        sprechen: {
          summary: 'Eine Paarprüfung mit zwei Prüfenden, nach 20 Minuten Vorbereitung mit allen Aufgabenblättern.',
          teile: [
            'Kontaktaufnahme: Ihren Partner durch Fragen und Antworten kennenlernen.',
            'Gespräch über ein Thema: Jeder hat einen anderen kurzen Text gelesen. Sie stellen ihn vor und diskutieren das Thema.',
            'Gemeinsam etwas planen: eine Aktivität zusammen planen und sich auf die Details einigen.',
          ],
        },
      },
      scoring: 'Schriftlich und mündlich werden getrennt bewertet: Sie brauchen 135 von 225 Punkten in der schriftlichen und 45 von 75 Punkten in der mündlichen Prüfung. In der mündlichen Prüfung bringt Teil 1 nur 15 Punkte, Teil 2 und Teil 3 je 30.',
      tips: [
        { t: 'Zeit für die Sprachbausteine begrenzen', d: 'Leseverstehen und Sprachbausteine teilen sich 90 Minuten. Setzen Sie sich pro Teil ein Zeitlimit, damit die Anzeigenaufgabe am Ende nicht zu kurz kommt.' },
        { t: 'Die 20 Minuten Vorbereitung nutzen', d: 'Vor der mündlichen Prüfung sehen Sie alle Aufgabenblätter. Notieren Sie Stichwörter zu Ihrem Text in Teil 2 und Ideen für die Planung in Teil 3, keine ganzen Sätze.' },
        { t: 'Alle vier Leitpunkte behandeln', d: 'Der Brief wird danach bewertet, ob Sie jeden Leitpunkt aufgreifen. Planen Sie einen kurzen Absatz pro Punkt und ergänzen Sie eine passende Anrede und einen Gruß.' },
        { t: 'Teil 2 und Teil 3 am meisten üben', d: 'Sie bringen 60 der 75 mündlichen Punkte. Üben Sie, einen kurzen Text in eigenen Worten vorzustellen und auf die Vorschläge Ihres Partners einzugehen.' },
      ],
      faq: [
        { q: 'Kann ich nur den nicht bestandenen Teil wiederholen?', a: 'Ja. Wenn Sie den schriftlichen oder den mündlichen Teil bestanden haben, können Sie den anderen einzeln wiederholen, in der Regel einmal und innerhalb einer Frist. Die genauen Bedingungen nennt Ihnen Ihr Prüfungszentrum.' },
        { q: 'Wird telc B1 für die Einbürgerung anerkannt?', a: 'Ja. Das telc-B1-Zertifikat wird als Sprachnachweis für die Einbürgerung anerkannt, ebenso das Goethe-Zertifikat B1 (alle vier Module) und ein DTZ-Ergebnis auf B1.' },
        { q: "Wie lange ist das telc B1 Zertifikat gültig?", a: "telc-Zertifikate haben kein Ablaufdatum. Manche Stellen verlangen aber ein Zertifikat, das nicht älter als ein bestimmtes Datum ist. Fragen Sie im Zweifel dort nach." },
        { q: "Reicht telc B1 für die Einbürgerung?", a: "Für die Einbürgerung wird in der Regel Deutsch auf Niveau B1 verlangt, und telc Deutsch B1 ist dafür ein üblicher Nachweis. Welche Zertifikate genau anerkannt werden, sagt Ihnen Ihre Einbürgerungsbehörde." },
      ],
    },
    dtz: {
      title: "DTZ Prüfung 2026: Aufbau, Bewertung & Modelltest",
      description: "DTZ (Deutsch-Test für Zuwanderer): Hören, Lesen, Schreiben, Sprechen, Ergebnis A2 oder B1. Aufbau, Punkte und kostenloser Modelltest in der App.",
      h1: 'DTZ Prüfung: Aufbau, Bewertung und der Weg zu B1',
      lede: 'Der Deutsch-Test für Zuwanderer ist die Abschlussprüfung des Integrationskurses. Sie legen eine Prüfung ab, und das Ergebnis zeigt, ob Sie A2 oder B1 erreicht haben.',
      purpose: 'Ein DTZ-Ergebnis auf B1 gilt als Sprachnachweis für die Einbürgerung und die Niederlassungserlaubnis. Der Test wurde im Auftrag des Bundesamts für Migration und Flüchtlinge (BAMF) entwickelt.',
      modules: {
        hoeren: {
          summary: 'Vier Teile mit 20 Aufgaben. Jeder Hörtext wird nur einmal abgespielt.',
          teile: [
            'Kurze Ansagen, zum Beispiel am Telefon.',
            'Kurze Radiotexte wie Nachrichten, Wetter oder Verkehrsmeldungen.',
            'Vier Alltagsgespräche.',
            'Mehrere Personen äußern ihre Meinung zu einem Thema, und Sie ordnen die Aussagen zu.',
          ],
        },
        lesen: {
          summary: 'Fünf Teile mit 25 Aufgaben, vom Verzeichnis bis zum formellen Brief.',
          teile: [
            'Verzeichnisse und Register, etwa eine Hinweistafel im Haus oder ein Katalog.',
            'Anzeigen: für jede Situation die passende Anzeige finden.',
            'Pressetexte und amtliche Mitteilungen.',
            'Informationsbroschüren.',
            'Ein formeller Brief mit Lücken.',
          ],
        },
        schreiben: {
          summary: 'Ein Brief oder eine E-Mail. Sie wählen Aufgabe A oder B und behandeln alle vier Punkte, zum Beispiel in einem Schreiben an Vermieter, Behörde oder Firma.',
        },
        sprechen: {
          summary: 'Eine Paarprüfung von etwa 16 Minuten. Das Sprechen entscheidet, ob Sie B1 erreichen können.',
          teile: [
            'Sich vorstellen; der Prüfer stellt anschließend Nachfragen.',
            'Ein Bild beschreiben und über eigene Erfahrungen zum Thema sprechen.',
            'Gemeinsam mit dem Partner etwas planen.',
          ],
        },
      },
      scoring: 'Ein Test, zwei Niveaus. B1 bekommen Sie, wenn Sie im Sprechen B1 erreichen und zusätzlich in Hören + Lesen oder im Schreiben. In Hören + Lesen beginnt B1 bei 33 von 45 Punkten, A2 bei 20.',
      tips: [
        { t: 'Das Sprechen zuerst', d: 'Ohne B1 in der mündlichen Prüfung steht nicht B1 auf dem Zertifikat, egal wie gut Sie schreiben. Üben Sie alle drei Teile laut, am besten mit einem Partner.' },
        { t: 'Einmal hören, wie in der Prüfung', d: 'Jeder Hörtext wird nur einmal abgespielt. Lesen Sie vor jedem Text die Aufgaben und üben Sie mit Aufnahmen, die Sie sich nur einmal anhören.' },
        { t: 'Die vier Punkte als Gliederung nutzen', d: 'Im Schreiben braucht jeder Punkt der Aufgabe eine Antwort. Schreiben Sie ein bis zwei Sätze pro Punkt und verwenden Sie eine formelle Anrede und einen Gruß.' },
        { t: 'Die Grenzen kennen', d: 'In Hören + Lesen brauchen Sie 33 von 45 Punkten für B1 und 20 für A2. Zählen Sie Ihre Punkte in jeder Übungsprüfung, damit Sie wissen, wie viel noch fehlt.' },
      ],
      faq: [
        { q: 'Welches DTZ-Ergebnis brauche ich für die Einbürgerung?', a: 'Für die Einbürgerung brauchen Sie B1. Im DTZ heißt das: B1 im Sprechen und B1 in Hören + Lesen oder im Schreiben.' },
        { q: 'Ist der DTZ leichter als telc B1?', a: 'Nicht leichter, sondern anders. Der DTZ prüft A2 und B1 in einem Test und stuft Sie ein, während telc B1 eine reine B1-Prüfung ist, die man besteht oder nicht.' },
        { q: "Brauche ich den DTZ für die Niederlassungserlaubnis?", a: "Für die Niederlassungserlaubnis wird in der Regel Deutsch auf Niveau B1 verlangt. Der DTZ mit dem Ergebnis B1 ist dafür ein üblicher Nachweis. Die genauen Anforderungen nennt Ihnen Ihre Ausländerbehörde." },
        { q: "Wird jeder Hörtext im DTZ zweimal abgespielt?", a: "Nein. Im DTZ hören Sie jeden Text nur einmal. Lesen Sie deshalb vor jedem Text die Aufgaben und üben Sie mit Aufnahmen, die Sie nur einmal hören." },
      ],
    },
    'goethe-a1': {
      title: "Goethe A1 Prüfung 2026: Aufbau, Punkte & Modelltest",
      description: "Goethe A1 Prüfung (Start Deutsch 1): ca. 65 Min. schriftlich, 15 Min. Sprechen, bestanden ab 60 von 100. Kostenloser Modelltest in der App.",
      h1: 'Goethe A1 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Das Goethe-Zertifikat A1: Start Deutsch 1 prüft, ob Sie einfache Alltagssituationen auf Deutsch bewältigen, von der Vorstellung bis zum Verstehen kurzer Durchsagen.',
      purpose: 'Es gehört zu den Zertifikaten, die deutsche Botschaften als Nachweis einfacher Deutschkenntnisse für den Ehegatten- oder Familiennachzug anerkennen. Die Aufgaben sind dieselben wie bei Start Deutsch 1 von telc.',
      modules: SD1_MODULES,
      scoring: 'Hören, Lesen, Schreiben und Sprechen bringen je 25 Punkte. Es zählt nur die Gesamtpunktzahl: Mit 60 von 100 Punkten haben Sie bestanden.',
      tips: SD1_TIPS,
      faq: [
        { q: 'Kann ich die Goethe-A1-Module einzeln ablegen?', a: 'Nein. Anders als Goethe B1 wird Start Deutsch 1 als Ganzes abgelegt: Sie machen immer alle vier Teile.' },
        { q: 'Ist Goethe A1 dasselbe wie telc A1?', a: 'Beide sind Start Deutsch 1 mit denselben Aufgaben und derselben Bewertung. Das Goethe-Institut gibt das Ergebnis in 100 Punkten an, telc in 60. Die Bestehensgrenze liegt in beiden Fällen bei 60 %.' },
      ],
    },
    'goethe-a2': {
      title: "Goethe A2 Prüfung 2026: Aufbau, Punkte & Modelltest",
      description: "Goethe-Zertifikat A2: Lesen, Hören, Schreiben in ca. 90 Min., Sprechen 15 Min., bestanden ab 60 von 100. Kostenloser Modelltest in der App.",
      h1: 'Goethe A2 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Das Goethe-Zertifikat A2 prüft, ob Sie vertraute Routinesituationen auf Deutsch bewältigen, vom Lesen einer Informationstafel bis zur Terminabsprache.',
      purpose: 'A2 ist eine häufige Etappe zwischen A1 und B1. Manche Arbeitgeber und Ausbildungsprogramme verlangen es, und Goethe-Zertifikate sind weltweit bekannt.',
      modules: {
        lesen: {
          summary: 'Vier Teile: ein Zeitungsartikel, eine Informationstafel, eine E-Mail und Anzeigen.',
          teile: [
            'Ein kurzer Zeitungsartikel mit fünf Fragen (a, b oder c).',
            'Eine Informationstafel, zum Beispiel ein Kaufhauswegweiser, mit fünf Fragen.',
            'Eine E-Mail mit fünf Fragen (a, b oder c).',
            'Anzeigen: fünf Situationen der passenden Anzeige zuordnen.',
          ],
        },
        hoeren: { summary: 'Vier Teile mit je fünf Aufgaben: Radiosendungen, Gespräche, Nachrichten auf dem Anrufbeantworter und Durchsagen.' },
        schreiben: {
          summary: 'Zwei kurze Texte: einer an Freunde, einer halbformell.',
          teile: [
            'Eine SMS mit 20–30 Wörtern.',
            'Eine E-Mail mit 30–40 Wörtern, zum Beispiel an eine Lehrerin oder einen Kollegen.',
          ],
        },
        sprechen: {
          summary: 'Eine Paarprüfung von etwa 15 Minuten.',
          teile: [
            'Mit Wortkarten Ihrem Partner Fragen zur Person stellen und seine Fragen beantworten.',
            'Über Ihr Leben sprechen: eine Frage auf einer Karte beantworten, zum Beispiel wie Sie Ihr Wochenende verbringen.',
            'Gemeinsam etwas planen, zum Beispiel mit Ihren Terminkalendern eine Zeit für ein Treffen finden.',
          ],
        },
      },
      scoring: 'Jede Fertigkeit bringt 25 Punkte. Sie brauchen insgesamt 60 von 100 Punkten, davon mindestens 45 von 75 im schriftlichen Teil und 15 von 25 im Sprechen. Ein starker schriftlicher Teil kann ein schwaches Sprechen also nicht retten.',
      tips: [
        { t: 'Wörter zählen', d: 'Die SMS braucht 20–30 Wörter, die E-Mail 30–40. Üben Sie, diese Längen zu treffen, damit Sie jeden Punkt behandeln, ohne dass die Zeit knapp wird.' },
        { t: 'Die Informationstafel überfliegen', d: 'In Lesen Teil 2 geht es darum, Informationen schnell zu finden, etwa welche Etage was verkauft. Suchen Sie nach Schlüsselwörtern, statt jede Zeile zu lesen.' },
        { t: 'Ihr Leben in A2-Sätzen vorbereiten', d: 'In Sprechen Teil 2 erzählen Sie von sich. Legen Sie sich einfache Sätze zu Arbeit, Familie, Freizeit und Wohnort zurecht.' },
        { t: 'Termine vereinbaren üben', d: 'Teil 3 ist eine Terminaufgabe. Lernen Sie Wendungen wie Hast du am Montag Zeit? und Um 10 Uhr kann ich leider nicht.' },
      ],
      faq: [
        { q: 'Kann ein gutes schriftliches Ergebnis ein schwaches Sprechen ausgleichen?', a: 'Nur teilweise. Sie brauchen mindestens 15 von 25 Punkten im Sprechen, egal wie gut Ihr schriftlicher Teil ist.' },
        { q: 'Ist die Goethe-A2-Prüfung modular?', a: 'Nein. Anders als Goethe B1 wird die A2-Prüfung als Ganzes abgelegt.' },
      ],
    },
    'goethe-b1': {
      title: "Goethe B1 Prüfung 2026: Module, Punkte & Modelltest",
      description: "Goethe B1 Prüfung: vier Module, je bestanden ab 60 von 100. Lesen 65, Hören 40, Schreiben 60, Sprechen 15 Min. Kostenloser Modelltest in der App.",
      h1: 'Goethe B1 Prüfung: Aufbau, Bewertung und Vorbereitung',
      lede: 'Das Goethe-Zertifikat B1 zeigt, dass Sie Deutsch selbstständig verwenden: den Hauptpunkten einer Diskussion folgen, eine E-Mail mit Ihrer Meinung schreiben und eine kurze Präsentation halten.',
      purpose: 'B1 ist das Sprachniveau für die Einbürgerung und in den meisten Fällen für die Niederlassungserlaubnis. Das Goethe-Zertifikat B1 ist modular: Sie können die vier Module zusammen oder einzeln ablegen.',
      modules: {
        lesen: {
          summary: 'Fünf Teile mit 30 Aufgaben: ein Blogeintrag, Presseartikel, Anzeigen, Leserbeiträge und eine Hausordnung.',
          teile: [
            'Ein Blogeintrag oder eine E-Mail: sechs Aussagen, richtig oder falsch.',
            'Zwei Presseartikel mit je drei Fragen (a, b oder c).',
            'Anzeigen: für sieben Situationen die passende Anzeige finden, zehn stehen zur Auswahl.',
            'Sieben Leserbeiträge zu einem Thema: Ist die Person dafür oder nicht (ja oder nein)?',
            'Regeln oder Anleitungen, etwa eine Hausordnung, mit vier Fragen (a, b oder c).',
          ],
        },
        hoeren: {
          summary: 'Vier Teile mit 30 Aufgaben: kurze Durchsagen, ein Vortrag, ein Gespräch und eine Radiodiskussion.',
          teile: [
            'Fünf kurze Texte wie Durchsagen oder Nachrichten mit je zwei Aufgaben. Sie hören sie zweimal.',
            'Ein Vortrag, zum Beispiel eine Führung, mit fünf Fragen. Sie hören ihn einmal.',
            'Ein Gespräch mit sieben Aussagen, richtig oder falsch. Sie hören es einmal.',
            'Eine Radiodiskussion: acht Aussagen den Sprechenden zuordnen. Sie hören sie zweimal.',
          ],
        },
        schreiben: {
          summary: 'Zwei E-Mails und ein Forumsbeitrag in 60 Minuten.',
          teile: [
            'Eine persönliche E-Mail an Freunde, etwa 80 Wörter.',
            'Ein Forumsbeitrag mit Ihrer Meinung zu einem Thema, etwa 80 Wörter.',
            'Eine kurze formelle E-Mail, zum Beispiel eine Entschuldigung oder eine Bitte, etwa 40 Wörter.',
          ],
        },
        sprechen: {
          summary: 'Eine Paarprüfung nach 15 Minuten Vorbereitung.',
          teile: [
            'Gemeinsam mit Ihrem Partner etwas planen.',
            'Eine kurze Präsentation zu einem Thema halten, gegliedert in fünf Folien.',
            'Auf die Präsentation Ihres Partners mit einer Rückmeldung und einer Frage reagieren und Fragen zu Ihrer eigenen beantworten.',
          ],
        },
      },
      scoring: 'Jedes Modul wird einzeln mit 100 Punkten bewertet und ist ab 60 Punkten bestanden. Im Sprechen bringt die Präsentation in Teil 2 allein 40 der 100 Punkte.',
      tips: [
        { t: 'Im Lesen auf die Zeit achten', d: '65 Minuten für 30 Aufgaben sind knapp. Lösen Sie die Anzeigenaufgabe (Teil 3) durch Überfliegen und behalten Sie genug Zeit für die Presseartikel.' },
        { t: 'Die Wortzahl treffen', d: 'Aufgabe 1 und 2 brauchen etwa 80 Wörter, Aufgabe 3 etwa 40. Beantworten Sie jeden Punkt: Ein fehlender Punkt kostet mehr als ein paar Grammatikfehler.' },
        { t: 'Die Präsentation gliedern', d: 'Teil 2 bringt 40 Punkte. Folgen Sie den fünf Folien: Thema, eigene Erfahrung, Situation im Heimatland, Vor- und Nachteile mit Ihrer Meinung, Abschluss.' },
        { t: 'Eine Frage für den Partner parat haben', d: 'In Teil 3 reagieren Sie auf die Präsentation Ihres Partners. Notieren Sie sich während des Vortrags ein Detail, zu dem Sie fragen können.' },
      ],
      faq: [
        { q: 'Kann ich die Goethe-B1-Module einzeln ablegen?', a: 'Ja. Die Prüfung ist modular: Sie können alle vier Module an einem Tag oder einzeln ablegen, und jedes bestandene Modul wird für sich bescheinigt.' },
        { q: 'Brauche ich für die Einbürgerung alle vier Module?', a: 'Ja. Für Einbürgerung und Niederlassungserlaubnis erwarten die Behörden B1 in allen vier Fertigkeiten, Sie brauchen also jedes Modul bestanden.' },
        { q: "Wie lange ist das Goethe-Zertifikat B1 gültig?", a: "Goethe-Zertifikate haben kein Ablaufdatum. Manche Stellen verlangen aber ein Zertifikat, das nicht älter als ein bestimmtes Datum ist. Fragen Sie im Zweifel dort nach." },
        { q: "Wo kann ich die Goethe B1 Prüfung ablegen?", a: "An Goethe-Instituten und bei Prüfungspartnern des Goethe-Instituts in Deutschland und weltweit. Termine und Gebühren legt das jeweilige Prüfungszentrum fest." },
      ],
    },
    'goethe-b2': {
      title: "Goethe B2 Prüfung: Aufbau, Bewertung & Online-Probetest",
      description: "Goethe-Zertifikat B2 erklärt: vier Module, jedes ab 60 von 100 Punkten bestanden. Lesen 65 Min., Hören 40, Schreiben 75, Sprechen 15. Online üben.",
      h1: "Goethe B2 Prüfung: Aufbau, Bewertung und Online-Training",
      lede: "Das Goethe-Zertifikat B2 zeigt, dass Sie anspruchsvollen Texten und Diskussionen folgen, Ihren Standpunkt schriftlich begründen und in einer Diskussion bestehen können. Üben Sie jedes Modul im Browser, auch eine simulierte Sprechen-Prüfung.",
      purpose: "B2 verlangen viele Hochschulen, Arbeitgeber und Berufsverbände, zum Beispiel in der Pflege und in anderen reglementierten Berufen, und oft dort, wo Deutsch Arbeitssprache ist. Das Goethe-Zertifikat B2 ist modular: Sie können die vier Module zusammen oder einzeln ablegen.",
      modules: {
        lesen: {
          summary: "Fünf Teile mit 30 Aufgaben: Meinungen, Presseartikel, Leserkommentare und Regeln.",
          teile: [
            "Vier kurze Texte mit Meinungen, zum Beispiel Forumsbeiträge: neun Aussagen den Personen zuordnen.",
            "Ein Presseartikel mit sechs Lücken: die fehlenden Sätze aus acht Sätzen einsetzen.",
            "Ein Artikel mit sechs Fragen (a, b oder c).",
            "Leserkommentare: sechs Aussagen den Kommentaren zuordnen.",
            "Regeln oder Richtlinien, zum Beispiel am Arbeitsplatz: drei Überschriften den Abschnitten zuordnen.",
          ],
        },
        hoeren: {
          summary: "Vier Teile mit 30 Aufgaben: Alltagstexte, ein Radiointerview, eine Diskussion und ein Vortrag.",
          teile: [
            "Fünf kurze Texte aus dem Alltag und dem Radio mit je zwei Aufgaben. Sie hören sie einmal.",
            "Ein Radiointerview mit sechs Fragen (a, b oder c). Sie hören es zweimal.",
            "Eine Diskussion mit mehreren Personen: Wer sagt was? Sechs Aufgaben. Sie hören sie einmal.",
            "Ein Vortrag mit acht Fragen (a, b oder c). Sie hören ihn zweimal.",
          ],
        },
        schreiben: {
          summary: "Ein Forumsbeitrag und eine formelle Nachricht in 75 Minuten.",
          teile: [
            "Ein Forumsbeitrag zu einem gesellschaftlichen Thema: Ihre Meinung zu vier Punkten begründen, etwa 150 Wörter.",
            "Eine formelle Nachricht im beruflichen Kontext, zum Beispiel an die Vorgesetzte, etwa 100 Wörter.",
          ],
        },
        sprechen: {
          summary: "Eine Paarprüfung nach 15 Minuten Vorbereitung. In der Web-Prüfung wird sie simuliert: Prüferin und Prüfungspartnerin sind simuliert, mit synthetischen Stimmen.",
          teile: [
            "Ein Vortrag von etwa vier Minuten zu einem von zwei Themen, danach Fragen. Sie hören den Vortrag Ihrer Partnerin und stellen eine Frage dazu.",
            "Eine Diskussion mit Ihrer Partnerin: Argumente austauschen und am Ende den eigenen Standpunkt zusammenfassen.",
          ],
        },
      },
      scoring: "Jedes Modul wird einzeln mit 100 Punkten bewertet und ist ab 60 Punkten bestanden. Sie können die Module einzeln ablegen und bestehen. In Sprechen zählt Teil 1 44 Punkte (Vortrag 32, Fragen 12), die Diskussion 40 und die Aussprache 16.",
      tips: [
        { t: "In Lesen zügig bleiben", d: "65 Minuten für 30 Aufgaben und lange Texte sind knapp. Bleiben Sie nicht an den Lücken in Teil 2 hängen, sondern kommen Sie am Ende darauf zurück." },
        { t: "In Hören vorauslesen", d: "Teil 1 und Teil 3 hören Sie nur einmal. Nutzen Sie die Lesezeit und markieren Sie, wonach jede Aufgabe fragt." },
        { t: "In Schreiben alle Punkte behandeln", d: "Teil 1 verlangt Ihre Meinung zu vier Punkten in etwa 150 Wörtern. Teil 2 ist formell: Anrede, Sie-Form, ein klares Anliegen und ein Gruß." },
        { t: "Den Vortrag gliedern", d: "In Sprechen Teil 1 sprechen Sie etwa vier Minuten: Einleitung, Hauptteil mit Beispielen und ein kurzer Schluss. In der Diskussion reagieren Sie auf die Argumente Ihrer Partnerin und fassen am Ende Ihren Standpunkt zusammen." },
      ],
      faq: [
        { q: "Kann ich die Module des Goethe B2 einzeln ablegen?", a: "Ja. Die Prüfung ist modular: Sie können alle vier Module an einem Tag oder einzeln ablegen, und jedes bestandene Modul wird einzeln bescheinigt." },
        { q: "Wer verlangt ein B2-Zertifikat?", a: "Viele Hochschulen, Arbeitgeber und Berufsverbände, zum Beispiel in der Pflege und in anderen anerkennungspflichtigen Berufen. Fragen Sie bei der Stelle nach, welche Zertifikate und Module sie anerkennt." },
      ],
    },
    'telc-b2': {
      title: "telc B2 Prüfung: Aufbau, Bewertung & Online-Modelltest 2026",
      description: "telc Deutsch B2 erklärt: 140 Minuten schriftliche Prüfung und 15 Minuten mündliche Prüfung nach 20 Minuten Vorbereitung. Bestanden ab 135 von 225 (schriftlich) und 45 von 75 (mündlich). Online üben.",
      h1: "telc B2 Prüfung: Aufbau, Bewertung und Online-Training",
      lede: "telc Deutsch B2 zeigt, dass Sie komplexen Texten und Gesprächen folgen, klare Briefe schreiben und sich sicher an Diskussionen beteiligen können. Üben Sie jeden Teil im Browser, auch die mündliche Prüfung mit einem simulierten Partner.",
      purpose: "B2 verlangen viele Arbeitgeber, Berufsverbände und manche Ausbildungs- und Studiengänge, zum Beispiel für die Pflege und andere anerkannte Berufe. Schriftliche und mündliche Prüfung werden getrennt bestanden.",
      modules: {
        lesen: {
          summary: "Drei Leseaufgaben mit 20 Aufgaben, in einem 90-Minuten-Block zusammen mit den Sprachbausteinen.",
          teile: [
            "Globalverstehen: fünf Texten die passende Überschrift zuordnen, aus zehn.",
            "Detailverstehen: zwei Artikel lesen und fünf Fragen beantworten (a, b oder c).",
            "Selektives Verstehen: für zehn Situationen die passende Anzeige finden, aus zwölf; für manche Situationen passt keine Anzeige (x).",
          ],
        },
        sprachbausteine: {
          summary: "Grammatik und Wortschatz im Kontext: zwei Texte mit je zehn Lücken.",
          teile: [
            "Ein Brief mit zehn Lücken. Für jede Lücke wählen Sie a, b oder c.",
            "Ein Text mit zehn Lücken, gefüllt aus einem Kasten mit fünfzehn Wörtern; jedes Wort passt nur einmal.",
          ],
        },
        hoeren: {
          summary: "Nachrichten, ein längeres Gespräch und kurze Mitteilungen: 20 Aussagen richtig/falsch. Jeder Text wird einmal gehört.",
          teile: [
            "Globalverstehen: Radionachrichten mit fünf Aussagen.",
            "Detailverstehen: ein Gespräch oder Interview mit zehn Aussagen.",
            "Selektives Verstehen: fünf kurze Texte, etwa Nachrichten auf dem Anrufbeantworter oder Durchsagen.",
          ],
        },
        schreiben: {
          summary: "Ein halbformeller Brief mit mindestens 150 Wörtern in 30 Minuten: Sie wählen Aufgabe A oder B (zum Beispiel Bitte um Informationen oder Beschwerde) und behandeln die Leitpunkte.",
        },
        sprechen: {
          summary: "Paarprüfung nach 20 Minuten Vorbereitung. In der Web-Prüfung wird sie simuliert: Prüferin und Prüfungspartner sind simuliert, mit synthetischen Stimmen.",
          teile: [
            "Über Erfahrungen sprechen: Sie erzählen von eigenen Erfahrungen zu einem gewählten Thema, beantworten Fragen, hören dann die Geschichte Ihres Partners und stellen selbst Fragen.",
            "Diskussion: Sie diskutieren über ein Thema aus einem kurzen Zeitungstext, äußern Ihre Meinung und gehen auf die Argumente Ihres Partners ein.",
            "Gemeinsam etwas planen: Sie planen etwas zusammen, machen Vorschläge, reagieren auf Einwände und einigen sich.",
          ],
        },
      },
      scoring: "Schriftliche und mündliche Prüfung werden getrennt bewertet: Sie brauchen 135 von 225 Punkten schriftlich (Leseverstehen 75, Sprachbausteine 30, Hörverstehen 75, Schriftlicher Ausdruck 45) und 45 von 75 Punkten mündlich; jeder der drei mündlichen Teile zählt 25 Punkte. Die Note ergibt sich aus der Summe von 300: sehr gut ab 270, gut ab 240, befriedigend ab 210, ausreichend ab 180.",
      tips: [
        { t: "Die 90 Minuten einteilen", d: "Leseverstehen und Sprachbausteine teilen sich einen Zeitblock. Planen Sie etwa 20 Minuten für die Sprachbausteine ein, damit die Anzeigenaufgabe nicht zu kurz kommt." },
        { t: "Einmal hören, vorher lesen", d: "Jeder Text wird nur einmal gespielt. Nutzen Sie die Lesezeit, um die Aussagen zu lesen und Schlüsselwörter zu markieren." },
        { t: "Die passende Aufgabe wählen", d: "Lesen Sie beide Aufgaben, bevor Sie beginnen. Behandeln Sie die verlangten Leitpunkte, mit Betreff, Anrede, klaren Absätzen und Schluss." },
        { t: "Im Gespräch interagieren", d: "Alle drei mündlichen Teile zählen gleich. Stellen Sie Fragen, reagieren Sie auf Ihren Partner und machen Sie beim Planen konkrete Vorschläge." },
      ],
      faq: [
        { q: "Kann ich nur den nicht bestandenen Teil wiederholen?", a: "Ja. Wenn Sie die schriftliche oder die mündliche Prüfung bestehen, können Sie die andere in der Regel innerhalb einer Frist allein wiederholen. Die genauen Bedingungen nennt Ihr Prüfungszentrum." },
        { q: "Wird telc B2 für die Arbeit in Deutschland anerkannt?", a: "Viele Arbeitgeber und Berufsverbände akzeptieren telc Deutsch B2; für manche anerkannte Berufe (zum Beispiel in der Pflege) wird ein B2-Zertifikat verlangt. Fragen Sie bei der Stelle nach, welche Zertifikate sie anerkennt." },
      ],
    },
    'telc-c1': {
      title: "telc C1 Prüfung: Aufbau, Bewertung & Online-Modelltest 2026",
      description: "telc Deutsch C1 erklärt: 200 Minuten schriftliche Prüfung und etwa 16 Minuten mündliche Prüfung nach 20 Minuten Vorbereitung. Bestanden ab 99 von 166 (schriftlich), 29 von 48 (mündlich) und 128 von 214 insgesamt. Online üben.",
      h1: "telc C1 Prüfung: Aufbau, Bewertung und Online-Training",
      lede: "telc Deutsch C1 zeigt, dass Sie anspruchsvolle Texte und Vorträge verstehen, einen gut begründeten Text schreiben und komplexe Themen präsentieren, zusammenfassen und diskutieren können. Üben Sie jeden Teil im Browser, auch die mündliche Prüfung mit einem simulierten Partner.",
      purpose: "C1 verlangen viele Hochschulen für deutschsprachige Studiengänge und Arbeitgeber für Stellen mit hohen sprachlichen Anforderungen. Schriftliche und mündliche Prüfung müssen beide bestanden werden.",
      modules: {
        lesen: {
          summary: "Drei Leseteile mit 24 Aufgaben, in einem 90-Minuten-Block zusammen mit den Sprachbausteinen. In der Web-Prüfung folgt das Hörverstehen direkt, ohne Pause.",
          teile: [
            "Textrekonstruktion: In einem längeren Text fehlen sechs Sätze; Sie setzen für jede Lücke den passenden Satz ein, aus acht.",
            "Selektives Verstehen: Sie ordnen sechs Aussagen den kurzen Texten zu, auf die sie sich beziehen.",
            "Detailverstehen: Sie lesen einen langen Text und entscheiden bei elf Aussagen, ob der Text dasselbe sagt (+), das Gegenteil (−) oder nichts dazu (x); zum Schluss wählen Sie die beste Überschrift für den ganzen Text.",
          ],
        },
        sprachbausteine: {
          summary: "Grammatik und Wortschatz im Kontext: ein Text mit 22 Lücken.",
          teile: [
            "Ein Text mit 22 Lücken. Für jede Lücke wählen Sie das passende Wort aus vier (a, b, c oder d).",
          ],
        },
        hoeren: {
          summary: "Kurze Aussagen, ein Interview und ein Vortrag: 28 Aufgaben in etwa 40 Minuten, darunter Notizen, die Sie mit eigenen Worten schreiben.",
          teile: [
            "Globalverstehen: acht kurze Aussagen; Sie ordnen jeder Person die passende Zusammenfassung zu, aus zehn.",
            "Detailverstehen: ein Interview oder eine Radiosendung mit zehn Fragen (a, b oder c).",
            "Selektives Verstehen: ein Vortrag; Sie ergänzen zehn Notizen mit eigenen Worten.",
          ],
        },
        schreiben: {
          summary: "Ein argumentativer Text mit etwa 350 Wörtern in 70 Minuten: Sie wählen eines von zwei Themen (zum Beispiel Leserbeitrag oder Stellungnahme), wägen Argumente ab und begründen Ihren eigenen Standpunkt.",
        },
        sprechen: {
          summary: "Paarprüfung von etwa 16 Minuten nach 20 Minuten Vorbereitung. In der Web-Prüfung wird sie simuliert: Prüferin und Prüfungspartner sind simuliert, mit synthetischen Stimmen.",
          teile: [
            "Präsentation: Sie halten einen kurzen Vortrag zu einem von zwei Themen; Ihr Partner fasst ihn zusammen und stellt Ihnen Fragen.",
            "Zusammenfassung: Sie hören den Vortrag Ihres Partners, fassen die Hauptpunkte zusammen und stellen eine Frage.",
            "Diskussion: Sie diskutieren mit Ihrem Partner über eine zugespitzte Aussage, begründen Ihre Meinung mit Beispielen und gehen auf seine Argumente ein.",
          ],
        },
      },
      scoring: "Schriftliche und mündliche Prüfung werden getrennt bewertet: Sie brauchen 99 von 166 Punkten schriftlich (Leseverstehen 48, Sprachbausteine 22, Hörverstehen 48, Schriftlicher Ausdruck 48) und 29 von 48 Punkten mündlich (Inhalt von Teil 1A, 1B und 2 sowie vier sprachliche Kriterien). Zusammen sind das mindestens 128 von 214. Die Note ergibt sich aus der Summe: sehr gut ab 193, gut ab 172, befriedigend ab 151, ausreichend ab 128.",
      tips: [
        { t: "Zeit für den langen Text einplanen", d: "Leseverstehen und Sprachbausteine teilen sich 90 Minuten. Teil 3 mit dem langen Text und zwölf Aufgaben braucht am meisten Zeit; planen Sie etwa 15 Minuten für die 22 Lücken der Sprachbausteine ein." },
        { t: "Stichpunkte statt Sätze", d: "Im Hörverstehen Teil 3 ergänzen Sie Notizen zu einem Vortrag. Kurze Stichpunkte in eigenen Worten genügen; entscheidend ist, dass der Inhalt stimmt." },
        { t: "Die Argumentation planen", d: "Wählen Sie das Thema, zu dem Ihnen am meisten einfällt. Sammeln Sie zuerst Argumente dafür und dagegen und gliedern Sie dann: Einleitung, Argumente mit Beispielen, eigener Standpunkt. Ziel sind etwa 350 Wörter." },
        { t: "Erst zusammenfassen, dann fragen", d: "In Teil 1B wird bewertet, wie Sie den Vortrag Ihres Partners zusammenfassen. Notieren Sie beim Zuhören die Hauptpunkte, geben Sie sie mit eigenen Worten wieder und stellen Sie eine echte Frage." },
      ],
      faq: [
        { q: "Reicht telc C1 für ein Studium in Deutschland?", a: "Das ist unterschiedlich: Viele Hochschulen verlangen telc Deutsch C1 Hochschule (eine eigene Prüfung für den Hochschulzugang) oder ein gleichwertiges Zertifikat. Fragen Sie bei der Hochschule nach, welche Zertifikate sie anerkennt." },
        { q: "Kann ich nur den nicht bestandenen Teil wiederholen?", a: "Ja. Wenn Sie die schriftliche oder die mündliche Prüfung bestehen, können Sie die andere in der Regel innerhalb einer Frist allein wiederholen. Die genauen Bedingungen nennt Ihr Prüfungszentrum." },
      ],
    },
    'goethe-c1': {
      title: "Goethe C1 Prüfung: Aufbau, Bewertung & Online-Probetest",
      description: "Goethe-Zertifikat C1 erklärt: vier Module, jedes ab 60 von 100 Punkten bestanden. Lesen 65 Min., Hören 40, Schreiben 75, Sprechen 20. Online üben.",
      h1: "Goethe C1 Prüfung: Aufbau, Bewertung und Online-Training",
      lede: "Das Goethe-Zertifikat C1 zeigt, dass Sie anspruchsvolle, längere Texte verstehen, sich fließend und präzise ausdrücken und schriftlich wie im Gespräch strukturiert argumentieren können. Üben Sie jedes Modul im Browser, auch eine simulierte Sprechen-Prüfung.",
      purpose: "C1 verlangen viele Hochschulen und Arbeitgeber, zum Beispiel für deutschsprachige Studiengänge und für Stellen mit hohen sprachlichen Anforderungen. Das Goethe-Zertifikat C1 ist modular: Sie können die vier Module zusammen oder einzeln ablegen.",
      modules: {
        lesen: {
          summary: "Vier Teile mit 30 Aufgaben: ein Lückentext, ein langer Artikel, ein Kommentar und Expertenbeiträge.",
          teile: [
            "Ein Zeitschriftenartikel mit acht Lücken: für jede Lücke das passende Wort oder die passende Wendung wählen (a, b, c oder d).",
            "Ein langer Artikel mit sieben Fragen (a, b oder c).",
            "Ein Kommentar mit acht Lücken: die fehlenden Sätze aus zehn Sätzen einsetzen.",
            "Beiträge von drei Fachleuten: Wer sagt was? Sieben Aussagen, zwei davon passen zu niemandem (0).",
          ],
        },
        hoeren: {
          summary: "Vier Teile mit 30 Aufgaben: ein Podcast, ein Interview, eine Diskussion und ein Vortrag.",
          teile: [
            "Ein Podcast über drei Filme, Projekte oder Orte: sechs Aussagen zuordnen. Sie hören ihn einmal.",
            "Ein Interview mit neun Aussagen: stimmt, stimmt nicht oder dazu wird nichts gesagt. Sie hören es zweimal.",
            "Eine Diskussion mit mehreren Personen in vier Abschnitten, mit acht Fragen (a, b oder c). Sie hören sie einmal.",
            "Ein Vortrag mit sieben Fragen (a, b oder c). Sie hören ihn zweimal.",
          ],
        },
        schreiben: {
          summary: "Ein Forumsbeitrag und eine halbformelle Nachricht in 75 Minuten.",
          teile: [
            "Ein Forumsbeitrag zu einem gesellschaftlichen Thema: vier Punkte behandeln und Ihre Meinung begründen, etwa 230 Wörter.",
            "Eine Nachricht im halbformellen oder formellen Register, zum Beispiel eine Anfrage oder eine Beschwerde, etwa 120 Wörter.",
          ],
        },
        sprechen: {
          summary: "Eine Paarprüfung nach 15 Minuten Vorbereitung. In der Web-Prüfung wird sie simuliert: Prüferin und Prüfungspartner sind simuliert, mit synthetischen Stimmen.",
          teile: [
            "Ein Vortrag von etwa fünf Minuten zu einem von zwei Themen, jeweils mit kurzem Text und vier Punkten, danach etwa zwei Minuten Fragen. Sie hören den Vortrag Ihres Partners und stellen eine Frage dazu.",
            "Eine Diskussion mit Ihrem Partner zu einem kurzen Zeitungstext: Argumente austauschen und sich am Ende auf ein Ergebnis einigen.",
          ],
        },
      },
      scoring: "Jedes Modul wird einzeln mit 100 Punkten bewertet und ist ab 60 Punkten bestanden. Sie können die Module einzeln ablegen und bestehen. In Sprechen zählt Teil 1 52 Punkte (Vortrag 40, Fragen 12), die Diskussion 32 und die Aussprache 16.",
      tips: [
        { t: "In Lesen auf die kleinen Wörter achten", d: "In Teil 1 prüft jede Lücke Grammatik oder feine Bedeutungsunterschiede: Konnektoren, Präpositionen, feste Wendungen. Lesen Sie den ganzen Satz, bevor Sie wählen." },
        { t: "„stimmt nicht“ und „nichts gesagt“ unterscheiden", d: "In Hören Teil 2 heißt „stimmt nicht“, dass im Interview das Gegenteil gesagt wird; „dazu wird nichts gesagt“ heißt, dass der Punkt gar nicht vorkommt." },
        { t: "In Teil 1 etwa 230 Wörter schreiben", d: "Behandeln Sie alle vier Punkte mit Argumenten und Beispielen und verknüpfen Sie Ihre Gedanken klar. Teil 2 verlangt das passende Register: Anrede, Sie-Form, ein klares Anliegen und ein Gruß." },
        { t: "Eine Einigung anstreben", d: "In Sprechen Teil 2 sollen Sie zu einem gemeinsamen Ergebnis kommen: auf die Argumente Ihres Partners eingehen, abwägen und bei Uneinigkeit einen Kompromiss vorschlagen." },
      ],
      faq: [
        { q: "Kann ich die Module des Goethe C1 einzeln ablegen?", a: "Ja. Die Prüfung ist modular: Sie können alle vier Module an einem Tag oder einzeln ablegen, und jedes bestandene Modul wird einzeln bescheinigt." },
        { q: "Wer verlangt ein C1-Zertifikat?", a: "Viele Hochschulen und Arbeitgeber, zum Beispiel für deutschsprachige Studiengänge und für Stellen mit hohen sprachlichen Anforderungen. Fragen Sie bei der Stelle nach, welche Zertifikate und Module sie anerkennt." },
      ],
    },
  },
};
