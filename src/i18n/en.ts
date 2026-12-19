import type { Dict, ExamCopy } from './types';
import { timeline } from '../data/exams';

const min = (n: number, approx?: boolean) => `${approx ? 'about ' : ''}${n} min`;
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const SD1_MODULES: ExamCopy['modules'] = {
  hoeren: {
    summary: 'Short everyday conversations, announcements and phone messages.',
    teile: [
      'Short everyday conversations. For each one you choose a, b or c.',
      'Announcements in public places, such as a station or a department store. You decide richtig or falsch.',
      'Phone messages and short announcements. You choose a, b or c.',
    ],
  },
  lesen: {
    summary: 'Short emails and letters, ads and signs.',
    teile: [
      'Two short texts, such as an email or a letter. You decide whether statements are richtig or falsch.',
      'Ads and short web pages. For each situation you pick the right text, a or b.',
      'Signs and notices, for example at a doctor’s office or in a shop. You decide richtig or falsch.',
    ],
  },
  schreiben: {
    summary: 'Fill in a form, then write a short personal message.',
    teile: [
      'Complete a form with five missing details, for example a course registration.',
      'Write a short message of about 30 words, such as an email or a note, that covers three points.',
    ],
  },
  sprechen: {
    summary: 'A speaking test in a small group: introduce yourself, ask and answer questions, make requests.',
    teile: [
      'Introduce yourself using word prompts: name, age, country, home, languages, job and hobbies. You may be asked to spell a word or say a number.',
      'Ask and answer questions about an everyday topic using word cards.',
      'Make requests and react to them using picture cards.',
    ],
  },
};

const SD1_TIPS: ExamCopy['tips'] = [
  { t: 'Learn your introduction by heart', d: 'Sprechen Teil 1 always asks for the same details: name, age, country, home, languages, job and hobbies. Prepare one clear sentence for each and practise spelling your name.' },
  { t: 'Read the questions before you listen', d: 'You get time to read the tasks before each recording. Underline days, times and prices, because those are what the recordings test.' },
  { t: 'Cover every point in the message', d: 'In Schreiben Teil 2 each of the three points counts. One simple sentence per point scores better than a long text that forgets one.' },
  { t: 'Get fast at numbers', d: 'Prices, phone numbers, dates and times come up in every part. Say them out loud until you understand them at normal speed.' },
];

export const en: Dict = {
  lang: 'en',
  meta: {
    homeTitle: 'German Exam Simulator | telc, Goethe & DTZ Mock Exams, App and Web',
    homeDescription: 'Full mock exams for telc A1, A2, B1, Goethe-Zertifikat A1 to C1 and the DTZ; Goethe B2 and C1 run in your browser (Web App). Timed like the real exam, scored like the certificate, including a simulated speaking exam. Exam 1 is free.',
  },

  fx: {
    min,
    parts: (n) => pl(n, 'part', 'parts'),
    tasks: (n) => pl(n, 'task', 'tasks'),
    items: (n) => pl(n, 'question', 'questions'),
    points: (n) => pl(n, 'point', 'points'),
    unit: (m) => m.unit === 'parts' ? pl(m.count, 'part', 'parts') : m.unit === 'tasks' ? pl(m.count, 'task', 'tasks') : m.unit === 'theme' ? "1 of 2 topics" : m.unit === 'letter' ? '1 letter' : '1 task, A or B',
    prep: (n) => `+ ${n} min preparation`,
    shared: (n, other) => `${n} min, shared with ${other}`,
    group: 'small group',
    pair: 'with a partner',
    playedOnce: 'played once',
    chip: (c) => {
      switch (c.t) {
        case 'total': return `${c.n} points in total`;
        case 'passFrom': return `pass from ${c.n}`;
        case 'writtenOral': return `${c.w} written + ${c.o} oral`;
        case 'sixtyEach': return '60 % in each part';
        case 'perSkill': return `4 × ${c.n} points`;
        case 'minWrittenOral': return `at least ${c.w} written + ${c.o} oral`;
        case 'modules': return `${c.n} modules × ${c.max}`;
        case 'passEach': return `pass from ${c.n} each`;
        case 'dtzResult': return 'result A2 or B1';
        case 'dtzSprechen': return 'Sprechen must be B1';
      }
    },
    passShort: (e) => {
      switch (e.id) {
        case 'telc-b1': return '135/225 written · 45/75 oral';
        case 'telc-b2': return "135/225 written · 45/75 oral";
        case 'telc-c1': return "99/166 written · 29/48 oral · 128/214 total";
        case 'goethe-a2': return '60/100, with 45 written + 15 oral';
        case 'goethe-b1': return '60/100 in each module';
        case 'dtz': return 'B1 in Sprechen + one more part';
        default: { const r = e.scoring.rows[0]; return `${r.pass} of ${r.max} points`; }
      }
    },
    list: (items) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`,
  },

  moduleName: { hoeren: 'Listening', lesen: 'Reading', sprachbausteine: 'Grammar & vocabulary', schreiben: 'Writing', sprechen: 'Speaking' },
  rowLabel: { total: 'Total', written: 'Written part', oral: 'Oral part', hl: 'Hören + Lesen', mustB1: 'must be B1' },
  family: {
    telc: { tag: 'telc Deutsch', desc: 'For visas, family reunion, permanent residence and citizenship.' },
    dtz: { tag: 'Deutsch-Test für Zuwanderer', desc: 'The final exam of the integration course. One test, and the result is A2 or B1.' },
    goethe: { tag: 'Goethe-Zertifikat', desc: 'Known worldwide. The B1 modules can be passed one at a time.' },
  },
  levels: { B2: 'Upper intermediate', C1: 'Advanced', integration: 'Integration course' },

  nav: { webApp: 'Web App', how: 'How it works', exams: 'Exams', pricing: 'Pricing', download: 'Download', language: 'Language', home: 'Home', skip: 'Skip to content', menu: 'Menu', close: 'Close', terms: 'Prices, renewal and cancellation' },
  store: { play: 'Google Play', apple: 'App Store', playLong: 'Get it on Google Play', appleLong: 'Download on the App Store' },

  hero: {
    eyebrow: 'telc · Goethe · DTZ | A1 – C1',
    web: { badge: 'New · Web App', text: 'Full German exam simulations now run in your browser, no app needed.', cta: 'Open the Web App', guide: 'German exams in your browser' },
    h1a: 'Know your score',
    h1em: 'before exam day.',
    lede: 'Full telc, Goethe and DTZ mock exams from A1 to C1. You do Lesen, Hören, Schreiben and Sprechen with the real time limits, and the score at the end shows what still needs work.',
    rating: '5.0 on the App Store and Google Play',
    free: 'Exam 1 is free',
  },
  story: {
    eyebrow: 'One exam, start to finish',
    h2: 'Every module. Every Teil. On the clock.',
    p: 'Pick your exam, then scroll. Parts, timings and scoring change with the exam you choose.',
    note: 'The phone shows sample tasks from the app. Parts, timings and scoring follow the published format of the exam you pick.',
    heads: {
      lesen: 'Read against the clock.',
      hoeren: 'Hear it at exam speed.',
      schreiben: 'Write the letter they will ask for.',
      sprechen: 'Take the oral exam with a simulated partner.',
      result: 'Scored like the certificate.',
    },
    sprechenLead: 'Most apps skip the oral exam. Here a simulated exam partner takes the other candidate’s seat.',
  },
  picker: { exam: 'Exam', level: 'Level', soon: 'soon', web: "Web" },
  formats: {
    eyebrow: 'Choose your format',
    h2: 'Three exam formats. One simulator.',
    p: 'Pick the exam you are registered for. Every level includes complete mock exams, and Exam 1 of each format is free.',
    guide: 'Guide',
    soon: 'SOON',
    dtzScale: 'Hören + Lesen, 45 points',
    below: 'below A2',
    dtzFoot: 'Sprechen decides: without B1 in the oral exam, the certificate says A2.',
  },
  scoring: {
    eyebrow: 'Honest scoring',
    h2: 'Know where the points went.',
    colModule: 'Module · Teil',
    colMax: 'Max. points',
    colPass: 'Pass from',
    source: 'Based on the published exam regulations of telc, the Goethe-Institut and g.a.s.t., checked in September 2026.',
  },
  pricing: {
    eyebrow: 'Pricing',
    h2: 'Start free. Upgrade for exam month.',
    free: 'Free', freePer: 'no account needed', freeList: ['Exam 1 of every format', 'No time limit', 'Speaking once per day'], freeBtn: 'Download',
    week: 'Weekly Pass', weekPer: '7 days full access', weekList: ['All exams unlocked', 'Speaking 2× per day', 'No long-term commitment'], weekBtn: 'Get the week',
    month: 'Monthly Premium', monthPer: 'per month · cancel anytime', monthList: ['All exams unlocked', 'Speaking 3× per day', 'Auto-renews monthly'], monthBtn: 'Go monthly',
    best: 'BEST VALUE',
    fine: 'Prices vary by region and are shown in your local currency in the app.',
    scope: "Web plans cover the web exams only (Goethe B2 and C1, telc B2 and C1). The mobile app (A1–B1 and DTZ) has its own subscription in the App Store / Google Play, and an app subscription does not unlock the web exams.",
    app: { title: 'Mobile App', sub: 'telc, Goethe and DTZ from A1 to B1 on your phone, bought in the App Store or on Google Play.' },
    web: {
      title: 'Web App',
      sub: 'One web subscription opens every web exam, telc and Goethe together: Goethe B2 and C1, telc B2 and C1. In your browser, no app needed.',
      freePer: 'with a free account', freeList: ['Exam 1: Lesen, Hören and Schreiben', 'Schreiben with automatic scoring against the official criteria (2 per day)', 'No time limit'], freeBtn: 'Start free',
      weekPer: 'per week · cancel anytime', weekList: ['All web exams, telc and Goethe', 'Sprechen exam simulation 2× per day', 'Schreiben scoring for all exams'],
      monthPer: 'per month · cancel anytime', monthList: ['All web exams, telc and Goethe', 'Sprechen exam simulation 3× per day', 'Schreiben scoring for all exams'],
      openBtn: 'Open the Web App',
      fine: 'Prices in US dollars, in Europe in euros (same amounts); depending on where you live, VAT or sales tax is added at checkout. Payment through Creem (Armitage Labs OÜ, Estonia).',
      details: 'Prices, renewal and cancellation',
    },
  },
  final: { h2a: 'Walk in having done it', h2em: 'before.', p: 'Download the app and take your first full mock exam today. Exam 1 is free, no account required.' },
  footer: {
    privacy: 'Privacy Policy',
    contact: 'Contact',
    disclaimer: 'German Exam Simulator is an independent preparation tool and is not affiliated with, approved by, or endorsed by telc gGmbH, g.a.s.t. e.V. or Goethe-Institut.',
    languages: 'Languages',
    exams: 'Exam guides',
    legal: "Legal",
    pricing: "Web prices",
    terms: "Terms",
    refund: "Refunds",
    impressum: "Imprint",
  },

  exam: {
    crumbExams: 'Exams',
    written: 'Written exam',
    oral: 'Oral exam',
    passMark: 'Pass mark',
    glanceTitle: 'Exam day at a glance',
    glanceNote: 'Depending on the test centre, the oral exam takes place on the same day as the written exam or on a different day.',
    prepLabel: 'Preparation',
    whoTitle: 'Who takes this exam?',
    modulesTitle: (e) => `${e.short} exam structure, part by part`,
    modulesLead: 'What each module asks you to do, in the order you take them.',
    scoringTitle: (e) => `How the ${e.short} exam is scored`,
    tipsTitle: (e) => `How to prepare for the ${e.short} exam`,
    faqTitle: (e) => `${e.short} exam: questions and answers`,
    guideLabel: (e) => `${e.short} exam`,
    sample: {
      title: (e) => `${e.short} sample tasks`,
      lead: 'Two short tasks in the format of the exam, written by us (not official exam material). The task texts are German, as in the real exam.',
      answer: 'Show the answer',
    },
    ctaTitle: (e) => `Practise the full ${e.short} exam`,
    ctaText: 'Timed mock exams with every part, including a simulated Sprechen exam, scored like the certificate. Exam 1 is free, no account needed.',
    relatedTitle: 'Other exams',
    checked: 'Checked against the official exam format in September 2026.',
    faqDuration: (e, d) => {
      const t = timeline(e);
      const parts = t.written.map((b) => `${b.mods.map((m) => m.de).join(' + ')} ${d.fx.min(b.minutes, b.approx)}`);
      const prep = t.oral.find((b) => b.prep);
      return {
        q: `How long does the ${e.short} exam take?`,
        a: `The written exam takes ${e.written} minutes: ${d.fx.list(parts)}. The oral exam takes about ${e.oral} minutes${prep ? `, after ${prep.minutes} minutes of preparation` : ''}.`,
      };
    },
    faqPass: (e, copy) => ({
      q: e.id === 'dtz' ? 'What result do I need in the DTZ?' : `How many points do I need to pass ${e.short}?`,
      a: copy.scoring,
    }),
    faqApp: (e) => ({
      q: `How can I practise for ${e.short} at home?`,
      a: `German Exam Simulator has complete ${e.short} mock exams with the same parts and timings as the real exam, including a simulated Sprechen exam, and scores them the way the certificate does. Exam 1 is free and needs no account.`,
    }),
    web: {
      badge: "Web exam · in your browser",
      start: "Start free",
      startNote: "Free account. Exam 1 Lesen, Hören and Schreiben are free. No app needed.",
      ctaTitle: (e) => `Take the full ${e.short} mock exam in your browser`,
      ctaText: "Four modules with the official timings. Lesen and Hören are scored at once; Schreiben and Sprechen are scored automatically against the official criteria, with feedback. Sprechen is a simulation of the pair exam, with a simulated examiner and exam partner.",
      startNoteTelc: "Free account. Exam 1 Leseverstehen, Sprachbausteine, Hörverstehen and Schriftlicher Ausdruck are free. No app needed.",
      ctaTextTelc: "Five parts with the official timings: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck and Mündlicher Ausdruck. The reading, grammar and listening tasks are scored at once; the letter and the oral exam are scored automatically against the official telc criteria, with feedback. The oral exam is a simulation of the pair exam, with a simulated examiner and exam partner.",
      ctaTextTelcC1: "Five parts with the official timings: Leseverstehen, Sprachbausteine, Hörverstehen, Schriftlicher Ausdruck and Mündlicher Ausdruck. The reading, grammar and listening tasks are scored at once; the text and the oral exam are scored automatically against the official telc criteria, with feedback. The oral exam is a simulation of the pair exam, with a simulated examiner and exam partner.",
      priceTitle: "Web plans",
      week: "Week", month: "Month", perWeek: "per week", perMonth: "per month",
      limitWeek: "Sprechen exam simulation: 2 times per day; Schreiben scoring for all exams", limitMonth: "Sprechen exam simulation: 3 times per day; Schreiben scoring for all exams",
      includes: ["All web exams, telc and Goethe: Goethe B2 and C1, telc B2 and C1", "Automatic scoring of Schreiben and Sprechen against the official criteria, with feedback", "Cancel anytime"],
      free: "Free with an account: Exam 1 Lesen, Hören and Schreiben (with automatic scoring, 2 Schreiben evaluations per day).",
      details: "Prices, renewal and cancellation",
      faqApp: { q: "Does my app subscription work on the web?", a: "No. The web app and the mobile app are separate products with separate subscriptions. A subscription from the App Store or Google Play unlocks the exams in the app (A1–B1 and DTZ), not the web exams; a web subscription unlocks the web exams (Goethe B2 and C1, telc B2 and C1), not the app." },
      faq: (e) => ({ q: `Can I practise ${e.short} online?`, a: `Yes. ${e.short} runs in your browser at germanexamprep.org/app/, so you need no app. With a free account you can take Exam 1 Lesen, Hören and Schreiben (with automatic scoring, 2 Schreiben evaluations per day). A web subscription ($10 per week or $15 per month until December 31 instead of $25 and $40, cancel anytime) unlocks every web exam, telc and Goethe, including the Sprechen exam simulation.` }),
    },
  },

  exams: {
    'telc-a1': {
      title: "telc A1 Exam 2026: Structure, Scoring & Free Mock Test",
      description: "telc A1 (Start Deutsch 1) explained: 65 min written, 15 min speaking, pass with 36 of 60 points. Practise with a free mock exam in our app.",
      h1: 'telc A1 exam: structure, scoring and preparation',
      lede: 'Start Deutsch 1 / telc Deutsch A1 checks that you can handle simple everyday situations in German: introducing yourself, understanding short announcements and filling in a form.',
      purpose: 'Most people take A1 for a spouse or family reunion visa, where German embassies usually ask for proof of basic German. telc and the Goethe-Institut use the same Start Deutsch 1 tasks and marking, so the preparation is identical.',
      modules: SD1_MODULES,
      scoring: 'Hören, Lesen, Schreiben and Sprechen are worth 15 points each. Only the total counts: 36 of 60 points passes, so a strong Sprechen can make up for a weaker Lesen.',
      tips: SD1_TIPS,
      faq: [
        { q: 'Is telc A1 the same as Goethe A1?', a: 'Both are Start Deutsch 1 and use the same tasks and marking. telc reports your result out of 60 points and the Goethe-Institut converts it to 100, but the pass mark is 60 % in both.' },
        { q: 'Do I need A1 for a spouse visa?', a: 'In most cases, yes. For a spouse or family reunion visa, German embassies usually ask for an A1 certificate such as Start Deutsch 1. Check the exact rules for your country with the embassy.' },
        { q: "How often can I retake the telc A1 exam?", a: "As often as you like. There is no limit; you register again at a telc test centre and pay the exam fee again." },
        { q: "How long is the telc A1 certificate valid?", a: "telc certificates do not expire. Some institutions, however, ask for a certificate issued after a certain date, so check with them if in doubt." },
      ],
    },
    'telc-a2': {
      title: "telc A2 Exam 2026: Structure, Scoring & Free Mock Test",
      description: "telc A2 (Start Deutsch 2): Hören, Lesen and Schreiben in 70 min, speaking 15 min, pass with 36 of 60 points. Free mock exam in our app.",
      h1: 'telc A2 exam: structure, scoring and preparation',
      lede: 'Start Deutsch 2 / telc Deutsch A2 shows that you can manage routine situations in German: appointments, shopping, and short messages from work, school or the doctor’s office.',
      purpose: 'Many learners take A2 as a milestone between A1 and B1. Some employers and training programmes ask for it, and it is a good check before you register for B1.',
      modules: {
        hoeren: {
          summary: 'Phone messages, radio announcements and one longer conversation.',
          teile: [
            'Phone messages. You complete short notes with the key information, such as a time or a number.',
            'Short radio announcements, for example news, weather or traffic.',
            'One everyday conversation with five tasks.',
          ],
        },
        lesen: { summary: 'Three parts with five tasks each. You read short letters, notices and ads.' },
        schreiben: {
          summary: 'Fill in a form, then write a short personal message.',
          teile: [
            'Complete a form with personal details.',
            'Write a short personal message, for example an email to a friend or colleague, that covers the given points.',
          ],
        },
        sprechen: {
          summary: 'A conversation with a partner and the examiner, usually straight after the written exam and without preparation time.',
          teile: [
            'Ask and answer questions about yourself.',
            'Talk about yourself and your everyday life.',
            'Agree on something with your partner, for example a time to meet.',
          ],
        },
      },
      scoring: 'Hören, Lesen, Schreiben and Sprechen are worth 15 points each. Only the total counts: 36 of 60 points passes.',
      tips: [
        { t: 'Practise phone notes', d: 'Phone messages are a big part of Hören. Train yourself to catch names, times and numbers the first time you hear them.' },
        { t: 'Plan your 50 minutes', d: 'Lesen and Schreiben share one time block. Many candidates spend too long reading, so keep at least 15 minutes for the form and the message.' },
        { t: 'Answer every point in the message', d: 'The message is marked on content first. Give each point its own clear sentence, and open and close the message properly.' },
        { t: 'Rehearse agreeing on a plan', d: 'In Sprechen Teil 3 you negotiate with your partner. Practise phrases for suggesting, accepting and declining: Wie wäre es mit …? Das passt mir gut. Leider kann ich da nicht.' },
      ],
      faq: [
        { q: 'Is there preparation time before the speaking test?', a: 'Usually not. The speaking test normally follows the written exam directly, so practise answering without notes.' },
        { q: 'What is the difference between telc A2 and Goethe A2?', a: 'Both test level A2 but use different tasks and scoring. telc A2 is scored out of 60 with one pass mark for the total. Goethe A2 gives 25 points per skill and asks for minimum scores in both the written and the oral part.' },
        { q: "How often can I retake the telc A2 exam?", a: "There is no limit. You register again at a telc test centre and pay the exam fee again." },
        { q: "How long is the telc A2 certificate valid?", a: "telc certificates do not expire. Some authorities or employers ask for a recent certificate, so check with them if in doubt." },
      ],
    },
    'telc-b1': {
      title: "telc B1 Exam 2026: Structure, Scoring & Free Mock Test",
      description: "telc B1 (Zertifikat Deutsch): 150 min written, 15 min oral. Pass with 135 of 225 written and 45 of 75 oral points. Free mock exam in our app.",
      h1: 'telc B1 exam: structure, scoring and preparation',
      lede: 'Zertifikat Deutsch / telc Deutsch B1 shows that you can deal with most everyday situations in German on your own: at work, at the authorities and in conversation.',
      purpose: 'B1 is the level required for German citizenship and, in most cases, for a permanent residence permit (Niederlassungserlaubnis). Many employers ask for it too.',
      modules: {
        lesen: {
          summary: 'Three reading tasks that test gist, detail and scanning.',
          teile: [
            'Globalverstehen: match five short texts to the right headline, out of ten.',
            'Detailverstehen: read a longer text and answer five questions (a, b or c).',
            'Selektives Verstehen: find the right ad for each of ten situations, out of twelve ads.',
          ],
        },
        sprachbausteine: {
          summary: 'Grammar and vocabulary in context: two letters with gaps.',
          teile: [
            'A letter with ten gaps. For each gap you choose a, b or c.',
            'A second letter with ten gaps, filled from a list of words.',
          ],
        },
        hoeren: {
          summary: 'Radio, announcements and conversations, tested for gist, detail and specific information.',
          teile: [
            'Globalverstehen: five short texts, each with a richtig/falsch statement.',
            'Detailverstehen: a longer conversation or interview with ten richtig/falsch statements.',
            'Selektives Verstehen: five short announcements or messages, richtig or falsch.',
          ],
        },
        schreiben: {
          summary: 'One letter, personal or semi-formal, that replies to a situation and covers four guiding points (Leitpunkte).',
        },
        sprechen: {
          summary: 'A pair exam with two examiners, after 20 minutes of preparation with all task sheets.',
          teile: [
            'Kontaktaufnahme: get to know your partner by asking and answering questions.',
            'Gespräch über ein Thema: each of you has read a different short text; you present it and discuss the topic.',
            'Gemeinsam etwas planen: plan an activity together and agree on the details.',
          ],
        },
      },
      scoring: 'Written and oral are scored separately: you need 135 of 225 written points and 45 of 75 oral points. In the oral exam, Teil 1 is worth 15 points while Teil 2 and Teil 3 are worth 30 each.',
      tips: [
        { t: 'Don’t let Sprachbausteine eat your reading time', d: 'Leseverstehen and Sprachbausteine share 90 minutes. Give each part a time limit so the ads task at the end doesn’t get rushed.' },
        { t: 'Use the 20 minutes of preparation', d: 'Before the oral exam you see all task sheets. Note key words for your text in Teil 2 and ideas for the plan in Teil 3, not full sentences.' },
        { t: 'Cover all four Leitpunkte', d: 'The letter is marked on whether you address every guiding point. Plan one short paragraph per point, then add a fitting greeting and closing.' },
        { t: 'Train Teil 2 and Teil 3 hardest', d: 'They are worth 60 of the 75 oral points. Practise presenting a short text in your own words and reacting to your partner’s suggestions.' },
      ],
      faq: [
        { q: 'Can I retake only the part I failed?', a: 'Yes. If you pass the written or the oral part, you can retake the other one on its own, usually once and within a deadline. Your test centre can tell you the exact conditions.' },
        { q: 'Is telc B1 accepted for German citizenship?', a: 'Yes. The telc B1 certificate is accepted as proof of German for naturalisation, as are the Goethe-Zertifikat B1 (all four modules) and a DTZ result at B1.' },
        { q: "How long is the telc B1 certificate valid?", a: "telc certificates do not expire. Some institutions, however, ask for a certificate issued after a certain date, so check with them if in doubt." },
        { q: "Is telc B1 enough for German citizenship?", a: "Naturalisation usually requires German at level B1, and telc Deutsch B1 is a common way to prove it. Your naturalisation authority can tell you which certificates it accepts." },
      ],
    },
    dtz: {
      title: "DTZ Exam 2026: Structure, Scoring & Free Mock Test",
      description: "Deutsch-Test für Zuwanderer (DTZ) explained: four parts, result A2 or B1, and B1 needs Sprechen at B1. Practise with a free DTZ mock exam in our app.",
      h1: 'DTZ exam: structure, scoring and how to reach B1',
      lede: 'The Deutsch-Test für Zuwanderer is the final German test of the integration course. You take one exam, and the result shows whether you reached A2 or B1.',
      purpose: 'A DTZ result at B1 counts as proof of German for naturalisation and for a permanent residence permit. The test was developed on behalf of the Federal Office for Migration and Refugees (BAMF).',
      modules: {
        hoeren: {
          summary: 'Four parts with 20 tasks. Every recording is played only once.',
          teile: [
            'Short announcements, for example on the phone.',
            'Short radio texts such as news, weather or traffic reports.',
            'Four everyday conversations.',
            'Several people give their opinion on a topic, and you match what they say.',
          ],
        },
        lesen: {
          summary: 'Five parts with 25 tasks, from directories to a formal letter.',
          teile: [
            'Directories and registers, such as a building sign or a catalogue.',
            'Ads: find the right one for each situation.',
            'Press texts and official notices.',
            'Information leaflets.',
            'A formal letter with gaps to fill.',
          ],
        },
        schreiben: {
          summary: 'One letter or email. You choose task A or B and cover all four points, for example writing to a landlord, an office or a company.',
        },
        sprechen: {
          summary: 'A pair exam of about 16 minutes. Sprechen decides whether you can reach B1.',
          teile: [
            'Introduce yourself; the examiner then asks follow-up questions.',
            'Describe a picture and talk about your own experience with the topic.',
            'Plan something together with your partner.',
          ],
        },
      },
      scoring: 'One test, two levels. You get B1 when Sprechen reaches B1 and either Hören + Lesen or Schreiben reaches B1 too. In Hören + Lesen, B1 starts at 33 of 45 points and A2 at 20.',
      tips: [
        { t: 'Put Sprechen first', d: 'Without B1 in the oral exam the certificate cannot say B1, however well you write. Practise all three parts out loud, ideally with a partner.' },
        { t: 'Listen once, like in the exam', d: 'Every recording is played only once. Read the tasks before each text and practise with audio you let yourself hear one time only.' },
        { t: 'Use the four points as your outline', d: 'In Schreiben every point in the task needs an answer. Write one or two sentences per point and use a formal greeting and closing.' },
        { t: 'Know the cut-offs', d: 'In Hören + Lesen you need 33 of 45 points for B1 and 20 for A2. Count your score in every mock exam so you know how far away you are.' },
      ],
      faq: [
        { q: 'Which DTZ result do I need for citizenship?', a: 'For naturalisation you need B1. In the DTZ that means B1 in Sprechen plus B1 in Hören + Lesen or in Schreiben.' },
        { q: 'Is the DTZ easier than telc B1?', a: 'Not easier, just different. The DTZ covers A2 and B1 in one test and places you at a level, while telc B1 is a pass-or-fail exam at B1 only.' },
        { q: "Do I need the DTZ for a settlement permit?", a: "A settlement permit (Niederlassungserlaubnis) usually requires German at level B1, and a DTZ result of B1 is a common way to prove it. Your immigration office can tell you the exact requirements." },
        { q: "Is each listening text played twice in the DTZ?", a: "No. In the DTZ you hear each text only once, so read the tasks before each text and practise with recordings you play only once." },
      ],
    },
    'goethe-a1': {
      title: "Goethe A1 Exam 2026: Structure, Scoring & Free Mock Test",
      description: "Goethe-Zertifikat A1 (Start Deutsch 1): about 65 min written, 15 min speaking, pass with 60 of 100 points. Free mock exam in our app.",
      h1: 'Goethe A1 exam: structure, scoring and preparation',
      lede: 'The Goethe-Zertifikat A1: Start Deutsch 1 checks that you can handle simple everyday situations in German, from introducing yourself to understanding short announcements.',
      purpose: 'It is one of the certificates German embassies accept as proof of basic German for a spouse or family reunion visa. The tasks are the same as in telc’s Start Deutsch 1.',
      modules: SD1_MODULES,
      scoring: 'Hören, Lesen, Schreiben and Sprechen are worth 25 points each. Only the total counts: 60 of 100 points passes.',
      tips: SD1_TIPS,
      faq: [
        { q: 'Can I take the Goethe A1 modules separately?', a: 'No. Unlike Goethe B1, Start Deutsch 1 is taken as a whole: you always sit all four parts.' },
        { q: 'Is Goethe A1 the same as telc A1?', a: 'Both are Start Deutsch 1 with the same tasks and marking. The Goethe-Institut reports the result out of 100 points and telc out of 60; the pass mark is 60 % in both.' },
      ],
    },
    'goethe-a2': {
      title: "Goethe A2 Exam 2026: Structure, Scoring & Free Mock Test",
      description: "Goethe-Zertifikat A2: Lesen, Hören and Schreiben in about 90 min, Sprechen 15 min. Pass with 60 of 100 points. Free mock exam in our app.",
      h1: 'Goethe A2 exam: structure, scoring and preparation',
      lede: 'The Goethe-Zertifikat A2 tests whether you can handle familiar, routine situations in German, from reading a notice board to arranging an appointment.',
      purpose: 'A2 is a common milestone between A1 and B1. Some employers and training programmes ask for it, and Goethe certificates are known worldwide.',
      modules: {
        lesen: {
          summary: 'Four parts: a newspaper article, an information board, an email and ads.',
          teile: [
            'A short newspaper article with five questions (a, b or c).',
            'An information board, for example a department store directory, with five questions.',
            'An email with five questions (a, b or c).',
            'Ads: match five situations to the right ad.',
          ],
        },
        hoeren: { summary: 'Four parts with five tasks each: radio programmes, conversations, answering-machine messages and announcements.' },
        schreiben: {
          summary: 'Two short texts: one to a friend, one semi-formal.',
          teile: [
            'A text message (SMS) of 20–30 words.',
            'An email of 30–40 words, for example to a teacher or a colleague.',
          ],
        },
        sprechen: {
          summary: 'A pair exam of about 15 minutes.',
          teile: [
            'Ask your partner questions about their life and answer theirs, using word cards.',
            'Talk about your own life: answer a question on a card, such as how you spend your weekends.',
            'Plan something together, for example find a time to meet using your calendars.',
          ],
        },
      },
      scoring: 'Each skill is worth 25 points. You need 60 of 100 in total, with at least 45 of 75 in the written part and 15 of 25 in Sprechen, so a strong written part cannot rescue a weak oral exam.',
      tips: [
        { t: 'Count your words', d: 'The SMS needs 20–30 words and the email 30–40. Practise hitting those ranges so you cover every point without running out of time.' },
        { t: 'Scan the information board', d: 'Lesen Teil 2 is about finding facts fast, like which floor sells what. Look for key words instead of reading every line.' },
        { t: 'Prepare your life in A2 sentences', d: 'In Sprechen Teil 2 you talk about yourself. Have simple sentences ready about work, family, free time and where you live.' },
        { t: 'Practise making appointments', d: 'Teil 3 is a scheduling task. Learn phrases like Hast du am Montag Zeit? and Um 10 Uhr kann ich leider nicht.' },
      ],
      faq: [
        { q: 'Can a good written result make up for a weak Sprechen?', a: 'Only partly. You need at least 15 of 25 points in Sprechen, however well you do in the written part.' },
        { q: 'Is the Goethe A2 exam modular?', a: 'No. Unlike Goethe B1, the A2 exam is taken as a whole.' },
      ],
    },
    'goethe-b1': {
      title: "Goethe B1 Exam 2026: Modules, Scoring & Free Mock Test",
      description: "Goethe-Zertifikat B1: four modules, each passed from 60 of 100 points. Lesen 65, Hören 40, Schreiben 60, Sprechen 15 min. Free mock exam in our app.",
      h1: 'Goethe B1 exam: structure, scoring and preparation',
      lede: 'The Goethe-Zertifikat B1 shows that you can use German independently: follow the main points of a discussion, write an email with your opinion and give a short presentation.',
      purpose: 'B1 is the level required for German citizenship and, in most cases, for permanent residence. The Goethe B1 is modular, so you can take the four modules together or one at a time.',
      modules: {
        lesen: {
          summary: 'Five parts with 30 tasks: a blog post, press articles, ads, readers’ opinions and house rules.',
          teile: [
            'A blog post or email: six statements, richtig or falsch.',
            'Two press articles, with three questions each (a, b or c).',
            'Ads: find the right ad for seven situations, from a choice of ten.',
            'Seven readers’ opinions on a topic: is each person for it or not (ja or nein)?',
            'Rules or instructions, such as house rules, with four questions (a, b or c).',
          ],
        },
        hoeren: {
          summary: 'Four parts with 30 tasks: short announcements, a talk, a conversation and a radio discussion.',
          teile: [
            'Five short texts such as announcements or messages, with two tasks each. Played twice.',
            'A talk, for example a guided tour, with five questions. Played once.',
            'A conversation with seven richtig/falsch statements. Played once.',
            'A radio discussion: match eight statements to the speakers. Played twice.',
          ],
        },
        schreiben: {
          summary: 'Two emails and a forum post in 60 minutes.',
          teile: [
            'An informal email to a friend, about 80 words.',
            'A forum post giving your opinion on a topic, about 80 words.',
            'A short formal email, for example to apologise or ask for something, about 40 words.',
          ],
        },
        sprechen: {
          summary: 'A pair exam after 15 minutes of preparation.',
          teile: [
            'Plan something together with your partner.',
            'Give a short presentation on a topic, guided by five slides.',
            'React to your partner’s presentation with feedback and a question, and answer questions about yours.',
          ],
        },
      },
      scoring: 'Each module is scored on its own, out of 100, and you pass it from 60 points. In Sprechen, the presentation in Teil 2 is worth 40 of the 100 points.',
      tips: [
        { t: 'Watch the clock in Lesen', d: '65 minutes for 30 tasks is tight. Do the ads task (Teil 3) by scanning, and keep enough time for the press articles.' },
        { t: 'Hit the word counts', d: 'Aufgabe 1 and 2 need about 80 words, Aufgabe 3 about 40. Answer every point: a missing point costs more than a few grammar mistakes.' },
        { t: 'Structure your presentation', d: 'Teil 2 is worth 40 points. Follow the five slides: the topic, your experience, the situation in your home country, pros and cons with your opinion, and a closing.' },
        { t: 'Have a question ready for your partner', d: 'In Teil 3 you react to your partner’s presentation. While they speak, note one detail you can ask about.' },
      ],
      faq: [
        { q: 'Can I take the Goethe B1 modules separately?', a: 'Yes. The exam is modular: you can take all four modules on one day or one at a time, and each module you pass is certified on its own.' },
        { q: 'Do I need all four modules for citizenship?', a: 'Yes. For naturalisation or permanent residence the authorities expect B1 in all four skills, so you need a pass in every module.' },
        { q: "How long is the Goethe-Zertifikat B1 valid?", a: "Goethe certificates do not expire. Some institutions, however, ask for a certificate issued after a certain date, so check with them if in doubt." },
        { q: "Where can I take the Goethe B1 exam?", a: "At Goethe-Instituts and Goethe exam partners in Germany and worldwide. Each test centre sets its own dates and fees." },
      ],
    },
    'goethe-b2': {
      title: "Goethe B2 Exam: Structure, Scoring & Online Mock Test",
      description: "Goethe-Zertifikat B2 explained: four modules, each passed from 60 of 100 points. Lesen 65 min, Hören 40, Schreiben 75, Sprechen 15. Practise online.",
      h1: "Goethe B2 exam: structure, scoring and online practice",
      lede: "The Goethe-Zertifikat B2 shows that you can follow complex texts and discussions, argue your point of view in writing and hold your own in a discussion. Practise every module in your browser, including a simulated Sprechen exam.",
      purpose: "B2 is asked for by many universities, employers and professional bodies, for example for nursing and other regulated professions, and for jobs where German is the working language. The Goethe B2 is modular: you can take the four modules together or one at a time.",
      modules: {
        lesen: {
          summary: "Five parts with 30 tasks: opinions, press articles, readers’ comments and rules.",
          teile: [
            "Four short texts with opinions, for example forum posts: match nine statements to the authors.",
            "A press article with six gaps: put the missing sentences back, choosing from eight.",
            "An article with six questions (a, b or c).",
            "Readers’ comments: match six statements to the comments.",
            "Rules or guidelines, for example at work: match three headings to the sections.",
          ],
        },
        hoeren: {
          summary: "Four parts with 30 tasks: everyday texts, a radio interview, a discussion and a talk.",
          teile: [
            "Five short texts from everyday life and the radio, with two tasks each. Played once.",
            "A radio interview with six questions (a, b or c). Played twice.",
            "A discussion with several speakers: who says what? Six tasks. Played once.",
            "A talk or lecture with eight questions (a, b or c). Played twice.",
          ],
        },
        schreiben: {
          summary: "A forum post and a formal message in 75 minutes.",
          teile: [
            "A forum post on a social topic: give and support your opinion on four points, about 150 words.",
            "A formal message in a work context, for example to a manager or a colleague, about 100 words.",
          ],
        },
        sprechen: {
          summary: "A pair exam after 15 minutes of preparation. In the web exam it is simulated: the examiner and your exam partner are simulated, with synthetic voices.",
          teile: [
            "Give a talk of about four minutes on one of two topics, then answer questions. Listen to your partner’s talk and ask a question about it.",
            "Discuss a question with your partner, exchange arguments and sum up your position at the end.",
          ],
        },
      },
      scoring: "Each module is scored on its own, out of 100, and you pass it from 60 points. You can take and pass the modules separately. In Sprechen, Teil 1 is worth 44 points (talk 32, questions 12), the discussion 40 and pronunciation 16.",
      tips: [
        { t: "Keep moving in Lesen", d: "65 minutes for 30 tasks and long texts is tight. Do not get stuck on the gaps in Teil 2: come back to them at the end." },
        { t: "Read ahead in Hören", d: "Teil 1 and Teil 3 are played only once. Use the reading time to underline what each task asks for." },
        { t: "Cover every point in Schreiben", d: "Teil 1 needs your opinion on four points in about 150 words. Teil 2 is formal: greeting, Sie, a clear request and a closing." },
        { t: "Structure your talk", d: "In Sprechen Teil 1 you talk for about four minutes: introduction, main part with examples, and a short conclusion. In the discussion, react to your partner’s arguments and sum up your view at the end." },
      ],
      faq: [
        { q: "Can I take the Goethe B2 modules separately?", a: "Yes. The exam is modular: you can take all four modules on one day or one at a time, and each module you pass is certified on its own." },
        { q: "Who asks for a B2 certificate?", a: "Many universities, employers and professional bodies, for example for nursing and other recognised professions. Check with the institution which certificates and modules it accepts." },
      ],
    },
    'telc-b2': {
      title: "telc B2 Exam: Structure, Scoring & Online Mock Test 2026",
      description: "telc Deutsch B2 explained: a 140-minute written exam and a 15-minute oral exam after 20 minutes of preparation. Pass with 135 of 225 written and 45 of 75 oral points. Practise online.",
      h1: "telc B2 exam: structure, scoring and online practice",
      lede: "telc Deutsch B2 shows that you can follow complex texts and conversations, write clear letters and take part in discussions with confidence. Practise every part in your browser, including a simulated oral exam with a partner.",
      purpose: "B2 is asked for by many employers, by professional associations and for some vocational and university programmes, for example for nursing and other recognised professions. The written and oral exams are passed separately.",
      modules: {
        lesen: {
          summary: "Three reading tasks with 20 questions, in one 90-minute block with the Sprachbausteine.",
          teile: [
            "Globalverstehen: match five texts to the right headline, out of ten.",
            "Detailverstehen: read two articles and answer five questions (a, b or c).",
            "Selektives Verstehen: find the right ad for each of ten situations, out of twelve ads; for some situations no ad fits (x).",
          ],
        },
        sprachbausteine: {
          summary: "Grammar and vocabulary in context: two texts with ten gaps each.",
          teile: [
            "A letter with ten gaps. For each gap you choose a, b or c.",
            "A text with ten gaps, filled from a box of fifteen words; each word fits only once.",
          ],
        },
        hoeren: {
          summary: "News, a longer conversation and short messages: 20 richtig/falsch statements. Each text is played once.",
          teile: [
            "Globalverstehen: radio news with five statements.",
            "Detailverstehen: a conversation or interview with ten statements.",
            "Selektives Verstehen: five short texts such as phone messages or announcements.",
          ],
        },
        schreiben: {
          summary: "One semi-formal letter of at least 150 words in 30 minutes: choose task A or B (for example a request for information or a complaint) and cover the guiding points.",
        },
        sprechen: {
          summary: "A pair exam after 20 minutes of preparation. In the web exam it is simulated: the examiner and your exam partner are simulated, with synthetic voices.",
          teile: [
            "Über Erfahrungen sprechen: tell your partner about your own experience with a topic you choose, answer questions, then listen to your partner’s story and ask questions yourself.",
            "Diskussion: discuss a topic from a short newspaper text, give your opinion and react to your partner’s arguments.",
            "Gemeinsam etwas planen: plan something together, make suggestions, react to objections and agree on a plan.",
          ],
        },
      },
      scoring: "Written and oral exams are scored separately: you need 135 of 225 written points (Leseverstehen 75, Sprachbausteine 30, Hörverstehen 75, Schriftlicher Ausdruck 45) and 45 of 75 oral points; each of the three oral parts is worth 25. The grade comes from the total of 300: sehr gut from 270, gut from 240, befriedigend from 210, ausreichend from 180.",
      tips: [
        { t: "Split the 90 minutes", d: "Leseverstehen and Sprachbausteine share one time block. Keep about 20 minutes for the Sprachbausteine so the ads task does not get rushed." },
        { t: "Listen once, read first", d: "Every text is played only once. Use the reading time to read the statements and underline the key words." },
        { t: "Choose the letter you can write best", d: "Read both tasks before you start. Cover the guiding points the task asks for, with a subject line, greeting, clear paragraphs and a closing." },
        { t: "Interact in the oral exam", d: "All three oral parts count the same. Ask your partner questions, react to what they say and make concrete suggestions when you plan together." },
      ],
      faq: [
        { q: "Can I retake only the part I failed?", a: "Yes. If you pass the written or the oral exam, you can usually retake the other one on its own within a deadline. Your test centre can tell you the exact conditions." },
        { q: "Is telc B2 accepted for work in Germany?", a: "Many employers and professional bodies accept telc Deutsch B2, and for some recognised professions (for example in nursing) a B2 certificate is required. Check with the institution which certificates it accepts." },
      ],
    },
    'telc-c1': {
      title: "telc C1 Exam: Structure, Scoring & Online Mock Test 2026",
      description: "telc Deutsch C1 explained: a 200-minute written exam and a 16-minute oral exam after 20 minutes of preparation. Pass with 99 of 166 written, 29 of 48 oral and 128 of 214 points in total. Practise online.",
      h1: "telc C1 exam: structure, scoring and online practice",
      lede: "telc Deutsch C1 shows that you can understand demanding texts and lectures, write a well-argued text, and present, summarise and discuss complex topics. Practise every part in your browser, including a simulated oral exam with a partner.",
      purpose: "C1 is asked for by many universities for degree programmes taught in German and by employers for jobs with high language demands. You must pass both the written and the oral exam.",
      modules: {
        lesen: {
          summary: "Three reading parts with 24 tasks, in one 90-minute block with the Sprachbausteine. In the web exam the listening part follows straight away, without a break.",
          teile: [
            "Textrekonstruktion: six sentences are missing from a longer text; choose the right one for each gap, out of eight.",
            "Selektives Verstehen: match six statements to the short texts they refer to.",
            "Detailverstehen: read a long text and decide for eleven statements whether the text says the same (+), the opposite (−) or nothing about it (x); then choose the best heading for the whole text.",
          ],
        },
        sprachbausteine: {
          summary: "Grammar and vocabulary in context: one text with 22 gaps.",
          teile: [
            "A text with 22 gaps. For each gap you choose the right word out of four (a, b, c or d).",
          ],
        },
        hoeren: {
          summary: "Short statements, an interview and a lecture: 28 tasks in about 40 minutes, including notes you write in your own words.",
          teile: [
            "Globalverstehen: eight short statements; match each speaker to the right summary, out of ten.",
            "Detailverstehen: an interview or radio programme with ten questions (a, b or c).",
            "Selektives Verstehen: a lecture; complete ten notes in your own words.",
          ],
        },
        schreiben: {
          summary: "One argumentative text of about 350 words in 70 minutes: choose one of two topics (for example a reader’s contribution or a statement), weigh up the arguments and give your own position.",
        },
        sprechen: {
          summary: "A pair exam of about 16 minutes after 20 minutes of preparation. In the web exam it is simulated: the examiner and your exam partner are simulated, with synthetic voices.",
          teile: [
            "Präsentation: you give a short talk on one of two topics; your partner sums it up and asks you questions.",
            "Zusammenfassung: you listen to your partner’s talk, sum up the main points and ask a question.",
            "Diskussion: you discuss a pointed statement with your partner, give reasons and examples and react to their arguments.",
          ],
        },
      },
      scoring: "Written and oral exams are scored separately: you need 99 of 166 written points (Leseverstehen 48, Sprachbausteine 22, Hörverstehen 48, Schriftlicher Ausdruck 48) and 29 of 48 oral points (the content of Teil 1A, 1B and 2 plus four language criteria). Together that is at least 128 of 214. The grade comes from the total: sehr gut from 193, gut from 172, befriedigend from 151, ausreichend from 128.",
      tips: [
        { t: "Keep time for the long text", d: "Leseverstehen and Sprachbausteine share 90 minutes. Teil 3 with its long text and twelve tasks takes the longest; keep about 15 minutes for the 22 Sprachbausteine gaps." },
        { t: "Key words, not sentences", d: "In Hörverstehen Teil 3 you complete notes about a lecture. Short key words in your own words are enough; what counts is that the content is right." },
        { t: "Plan your argument", d: "Choose the topic you have most to say about. Collect arguments for and against first, then structure your text: introduction, arguments with examples, your own position. Aim for about 350 words." },
        { t: "Summarise, then ask", d: "In Teil 1B you are scored on how you sum up your partner’s talk. Note the main points while you listen, put them in your own words and ask one real question." },
      ],
      faq: [
        { q: "Is telc C1 enough to study in Germany?", a: "It depends: many universities ask for telc Deutsch C1 Hochschule (a separate exam for university admission) or an equivalent certificate. Check with the admissions office which certificates it accepts." },
        { q: "Can I retake only the part I failed?", a: "Yes. If you pass the written or the oral exam, you can usually retake the other one on its own within a deadline. Your test centre can tell you the exact conditions." },
      ],
    },
    'goethe-c1': {
      title: "Goethe C1 Exam: Structure, Scoring & Online Mock Test",
      description: "Goethe-Zertifikat C1 explained: four modules, each passed from 60 of 100 points. Lesen 65 min, Hören 40, Schreiben 75, Sprechen 20. Practise online.",
      h1: "Goethe C1 exam: structure, scoring and online practice",
      lede: "The Goethe-Zertifikat C1 shows that you can understand demanding, longer texts, express yourself fluently and precisely, and argue in a structured way in writing and in discussion. Practise every module in your browser, including a simulated Sprechen exam.",
      purpose: "C1 is asked for by many universities and employers, for example for degree programmes taught in German and for jobs with high language demands. The Goethe C1 is modular: you can take the four modules together or one at a time.",
      modules: {
        lesen: {
          summary: "Four parts with 30 tasks: a gap text, a long article, a commentary and expert statements.",
          teile: [
            "A magazine article with eight gaps: choose the right word or phrase for each gap (a, b, c or d).",
            "A long article with seven questions (a, b or c).",
            "A commentary with eight gaps: put the missing sentences back, choosing from ten.",
            "Contributions by three experts: who says what? Seven statements; two of them fit no one (0).",
          ],
        },
        hoeren: {
          summary: "Four parts with 30 tasks: a podcast, an interview, a discussion and a lecture.",
          teile: [
            "A podcast about three films, projects or places: match six statements. Played once.",
            "An interview with nine statements: stimmt, stimmt nicht or dazu wird nichts gesagt. Played twice.",
            "A discussion with several speakers in four sections, with eight questions (a, b or c). Played once.",
            "A lecture with seven questions (a, b or c). Played twice.",
          ],
        },
        schreiben: {
          summary: "A forum post and a semi-formal message in 75 minutes.",
          teile: [
            "A forum post on a social topic: discuss four points and support your opinion, about 230 words.",
            "A message in a semi-formal or formal register, for example a request or a complaint, about 120 words.",
          ],
        },
        sprechen: {
          summary: "A pair exam after 15 minutes of preparation. In the web exam it is simulated: the examiner and your exam partner are simulated, with synthetic voices.",
          teile: [
            "Give a talk of about five minutes on one of two topics, each with a short text and four points, then answer questions for about two minutes. Listen to your partner’s talk and ask a question about it.",
            "Discuss a topic from a short newspaper text with your partner, exchange arguments and agree on a result at the end.",
          ],
        },
      },
      scoring: "Each module is scored on its own, out of 100, and you pass it from 60 points. You can take and pass the modules separately. In Sprechen, Teil 1 is worth 52 points (talk 40, questions 12), the discussion 32 and pronunciation 16.",
      tips: [
        { t: "Watch the small words in Lesen", d: "In Teil 1 every gap tests grammar or fine shades of meaning: connectors, prepositions, fixed phrases. Read the whole sentence before you choose." },
        { t: "Separate “stimmt nicht” from “nichts gesagt”", d: "In Hören Teil 2, “stimmt nicht” means the interview says the opposite; “dazu wird nichts gesagt” means it does not cover the point at all." },
        { t: "Write about 230 words in Teil 1", d: "Cover all four points with arguments and examples, and link your ideas clearly. Teil 2 needs the right register: greeting, Sie, a clear request and a closing." },
        { t: "Aim for an agreement", d: "In Sprechen Teil 2 you are expected to reach a joint result: react to your partner’s arguments, weigh them and propose a compromise if you disagree." },
      ],
      faq: [
        { q: "Can I take the Goethe C1 modules separately?", a: "Yes. The exam is modular: you can take all four modules on one day or one at a time, and each module you pass is certified on its own." },
        { q: "Who asks for a C1 certificate?", a: "Many universities and employers, for example for degree programmes taught in German and for jobs with high language demands. Check with the institution which certificates and modules it accepts." },
      ],
    },
  },
};
