// Pricing, terms, privacy, refund and imprint pages for the web exams, in
// English and German. Inline markup: [text](url) is a link; {{Label}} would
// mark a placeholder (shown highlighted) and must not be used on live pages.
import { CONTACT_EMAIL, PRIVACY_URL, WEB_PRICES, WEB_PRICES_REGULAR, SALE, legalPath, type LegalId } from './site';

export interface LegalBlock { h?: string; p?: string[]; ul?: string[] }
export interface LegalPlan { name: string; price: string; per: string; note: string; features: string[]; excluded?: string[]; featured?: boolean }
export interface LegalDoc { title: string; description: string; h1: string; updated: string; intro?: string; plans?: LegalPlan[]; blocks: LegalBlock[] }

const W = WEB_PRICES;
const R = WEB_PRICES_REGULAR;
// Daily Sprechen limits per plan, as in the mobile app (weekly 2, monthly 3):
// one speaking exam is counted when it is started. Schreiben has no daily
// limit (only a length cap per text).
const FAIR = { sprechenWeekly: 2, sprechenMonthly: 3 };
const mail = `[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})`;
const UPDATED = { en: 'Last updated: 20 December 2026', de: 'Stand: 20. Dezember 2026' };

// The operator: a private individual (no company), trading as GermanLang.
// The product is German Exam Simulator, at germanexamprep.org.
const OPERATOR = 'Canberk Kazancı';
const TRADING = 'GermanLang';
const ADDRESS = ['Lojman St. 2/3', '39750 Lüleburgaz, Kırklareli', 'Türkiye'];
const ADDRESS_LINE = ADDRESS.join(', ');

const en: Record<LegalId, LegalDoc> = {
  pricing: {
    title: 'Prices: Mobile App and Web App · German Exam Simulator',
    description: `Web passes for the online German exams: $${W.week} for 7 days or $${W.month} for 30 days, one payment, no subscription. Exam 1 Lesen, Hören and Schreiben free with an account. Mobile app plans in the App Store and on Google Play.`,
    h1: 'Prices',
    updated: UPDATED.en,
    intro: 'German Exam Simulator comes as a mobile app and as a web app in your browser. Each has its own plans: on the web, one pass opens every web exam, telc and Goethe together.',
    blocks: [
      { h: 'Web App passes', ul: [
        'Free: create an account and take Exam 1 Lesen, Hören and Schreiben (with automatic scoring, 2 Schreiben evaluations per day). Sprechen needs a pass.',
        `7-Day Pass: $${W.week}${SALE ? ` (year-end price for passes bought by December 31, 2026, instead of $${R.week})` : ''}. Full access for 7 days from the payment.`,
        `30-Day Pass: $${W.month}${SALE ? ` (year-end price for passes bought by December 31, 2026, instead of $${R.month})` : ''}. Full access for 30 days from the payment.`,
        'Each pass is a single payment. It is not a subscription and does not renew: when it ends, nothing is charged and the paid exams are locked again until you buy a new pass.',
        'If you buy a pass while another one is still running, the new pass starts when the current one ends, so no paid day is lost.',
      ] },
      { h: 'What a web pass includes', ul: [
        'All web exams, telc and Goethe: Goethe B2 and C1, telc B2 and C1, at no extra cost.',
        'All four modules with the official timings: Lesen, Hören, Schreiben and Sprechen.',
        'Automatic scoring of Schreiben and Sprechen against the official exam criteria, with feedback, and a Sprechen exam simulation with a simulated examiner and exam partner (official exam format).',
        `Daily limits: the speaking exam (Sprechen) can be started ${FAIR.sprechenWeekly} times per day with the 7-Day Pass and ${FAIR.sprechenMonthly} times per day with the 30-Day Pass; the count starts again every day at midnight (UTC+1). Schreiben: automatic scoring for all exams with a pass, 2 Schreiben evaluations per day with a free account; Lesen and Hören have no limit.`,
      ] },
      { h: 'Payment and taxes', p: [
        'Payments are handled by Creem (Armitage Labs OÜ, Estonia), our reseller and Merchant of Record. Creem charges your card or other payment method, collects any VAT or sales tax and issues the invoice; “CREEM.IO* STORE” may appear on your statement.',
        'Prices are in US dollars; visitors in Europe pay the same amounts in euros. Prices include VAT or sales tax where it applies.',
        '“My Access” in the web app shows until when your pass runs.',
        `Refunds: see the [refund policy](${legalPath('en', 'refund')}).`,
      ] },
      { h: 'Subscriptions bought before December 20, 2026', p: [
        'Web subscriptions bought before December 20, 2026 keep running until you cancel them. You can cancel at any time via the link in your Creem receipt (or at creem.io/my-orders/login) or by writing to us; you keep access until the end of the paid period.',
      ] },
      { h: 'Web and app purchases are separate', p: [
        'A web pass (bought through Creem) unlocks the web exams only: Goethe B2 and C1, telc B2 and C1. It does not unlock the mobile app (telc, Goethe and DTZ from A1 to B1).',
        'Subscriptions bought in the mobile app (App Store or Google Play) unlock the exams in the app only, not the web exams. They are sold, managed and refunded by Apple or Google under their own terms.',
      ] },
    ],
  },
  terms: {
    title: 'Terms of Service · German Exam Simulator (web)',
    description: 'Terms of service for the web exams of German Exam Simulator: account, passes, payment through Creem and automatic scoring.',
    h1: 'Terms of service',
    updated: UPDATED.en,
    intro: 'These terms apply to the web exams of German Exam Simulator at germanexamprep.org/app/ (the “service”). The mobile app has its own store terms.',
    blocks: [
      { h: '1. Who we are', p: [`The service German Exam Simulator is provided by ${OPERATOR}, trading as ${TRADING}, ${ADDRESS_LINE} (“we”), a private individual. Contact: ${mail}. Full details: [Imprint](${legalPath('en', 'impressum')}).`] },
      { h: '2. Merchant of Record', p: [
        'Our order process is conducted by our reseller Creem (Armitage Labs OÜ, Estonia). Creem is the Merchant of Record for all our orders: you buy the pass from Creem, which charges you, issues the invoice, collects taxes and handles payment questions, chargebacks and the payout of refunds.',
        'When you buy a pass you also accept the Creem terms shown at checkout.',
      ] },
      { h: '3. The service', p: [
        `The service is learning software for German exam preparation: it simulates exams in the format of German language exams, for example the Goethe-Zertifikat B2. Lesen and Hören are scored automatically with the answer key. Schreiben and Sprechen are scored automatically against the published exam criteria, with feedback; this scoring uses AI language models (see the [privacy policy](${legalPath('en', 'privacy')})).`,
        'Results are an estimate for practice. They are not an official exam result, and we do not guarantee that you will pass a real exam.',
        'German Exam Simulator is an independent preparation tool and is not affiliated with, approved by or endorsed by Goethe-Institut, telc gGmbH or g.a.s.t. e.V.',
      ] },
      { h: '4. Account', p: [
        'You need an account with a valid email address. Keep your password secret; you are responsible for activity in your account. One account is for one person.',
        'You must be at least 16 years old, or have the consent of a parent or guardian.',
      ] },
      { h: '5. Free preview and passes', p: [
        `With a free account you can take the free preview (Exam 1 Lesen, Hören and Schreiben, with automatic scoring of up to 2 Schreiben texts per day). A pass ($${W.week} for 7 days or $${W.month} for 30 days) unlocks all web exams for that time. A pass is a single payment and does not renew; a pass bought while another one runs starts when the current one ends. Subscriptions bought before December 20, 2026 renew until you cancel them and keep access until the end of the paid period.`,
        'A web pass covers the web exams only. It does not include the mobile app, and a subscription bought in the mobile app (App Store or Google Play) does not unlock the web exams: they are separate products, bought separately.',
      ] },
      { h: '6. Fair use', p: [
        `The speaking exam can be started a limited number of times per day, as shown on the [prices](${legalPath('en', 'pricing')}) page (currently ${FAIR.sprechenWeekly} times with the 7-Day Pass and ${FAIR.sprechenMonthly} with the 30-Day Pass). Do not share your account, automate the service or try to copy the exam content. To protect the service against abuse, unusually heavy automated use may be slowed down or stopped.`,
        'The exam content (texts, recordings, tasks) is protected by copyright and is for your own practice only.',
      ] },
      { h: '7. Your content', p: [
        `You keep the rights to the texts and recordings you create. You allow us to process them to provide the service (for example to transcribe and evaluate them), as described in the [privacy policy](${legalPath('en', 'privacy')}).`,
      ] },
      { h: '8. Availability and changes', p: [
        'We work to keep the service available but cannot guarantee uninterrupted access. We may improve or change the exams and features; essential features of a paid pass will not be removed while it runs.',
      ] },
      { h: '9. Liability', p: [
        'We are liable without limitation for intent and gross negligence and for injury to life, body or health. For slight negligence we are liable only for the breach of essential contractual obligations, limited to the foreseeable, typical damage. Mandatory consumer law remains unaffected.',
      ] },
      { h: '10. Termination', p: [
        'You can delete your account at any time by writing to us. We may suspend accounts that seriously break these terms.',
      ] },
      { h: '11. Law and disputes', p: [
        'These terms are governed by the law of the Republic of Türkiye. If you are a consumer living in the European Union, this choice of law does not deprive you of the protection of the mandatory consumer protection rules of the country where you live.',
      ] },
    ],
  },
  privacy: {
    title: 'Privacy Policy · German Exam Simulator',
    description: 'How German Exam Simulator handles your data: website, web exams (account, written texts, transcripts, voice recordings) and the mobile app.',
    h1: 'Privacy policy',
    updated: UPDATED.en,
    intro: 'This policy covers this website and the web exams at germanexamprep.org/app/. The mobile app has its own privacy policy (see the last section).',
    blocks: [
      { h: 'Controller', p: [`${OPERATOR}, trading as ${TRADING}, ${ADDRESS_LINE}. Email: ${mail}.`] },
      { h: 'Website', p: [
        'The website is hosted on GitHub Pages (GitHub, Inc.), which processes your IP address and technical request data to deliver the pages. Fonts are loaded from Google Fonts (Google). We use no analytics or advertising cookies. To count visits we use Cloudflare Web Analytics, which sets no cookies, does not track you across sites and gives us only aggregated figures (pages, referring sites, countries, devices).',
      ] },
      { h: 'Web exams: what we store', ul: [
        'Account: your email address and a securely hashed password.',
        'Exam attempts: your answers, scores, results and the time of each attempt.',
        'Schreiben: the texts you write, with their evaluation.',
        'Sprechen: the written transcript of what you said, the partner’s and examiner’s turns, and the evaluation.',
        'Usage counters for the daily limits, and your passes or subscription status (from Creem).',
        'Usage steps to improve the service (for example: an exam was started, a plan page was shown, a checkout was opened), linked to your account id only, without your email address or IP address.',
      ] },
      { h: 'Your texts and transcripts are private', p: [
        'Your written texts and Sprechen transcripts are stored in your account and shown only to you. We do not publish or sell them and do not use them to train AI models. We look at them only when needed to help you, to fix errors or when the law requires it.',
      ] },
      { h: 'Voice recordings are not stored', p: [
        'In Sprechen your browser records each answer and sends it to our server, which forwards it to OpenAI for transcription. The recording is not stored: it is discarded as soon as the text is back. For the pronunciation score, three short pieces of about 20 seconds are sent once with the evaluation and are not stored either.',
      ] },
      { h: 'Service providers', ul: [
        'Supabase (database, login and server functions), hosted in the EU (Stockholm, Sweden).',
        'OpenAI (speech-to-text transcription of spoken answers, the voices of the simulated examiner and exam partner, and the automatic scoring of written and spoken answers). According to OpenAI’s API terms, data sent through the API is not used to train models and may be kept for up to 30 days to detect abuse.',
        'Creem (Armitage Labs OÜ, Estonia; payments, as Merchant of Record). Creem collects your payment and billing data itself and is responsible for it under its own privacy policy; we receive your email address, pass or subscription status and order details from Creem.',
        'Cloudflare (Turnstile protection against bots at sign-up, and storage of the exam audio files).',
      ] },
      { h: 'Legal basis', p: [
        'We process your data to provide the service you signed up for (Art. 6(1)(b) GDPR), to keep it secure and prevent abuse (Art. 6(1)(f) GDPR) and to meet legal obligations such as tax records kept by Creem (Art. 6(1)(c) GDPR). Some providers are outside the EU (USA); transfers rely on the EU–US Data Privacy Framework or standard contractual clauses.',
      ] },
      { h: 'How long we keep data', p: [
        'We keep your account data, attempts, texts and transcripts until you delete your account. When the account is deleted, all of them are deleted with it; the usage steps stay only as anonymous counts, no longer linked to you. Creem keeps payment records as required by tax law.',
      ] },
      { h: 'Your rights', p: [
        `You can ask for access, correction, deletion, restriction, data portability and object to processing. To delete your account or use your rights, write to ${mail}. You can also complain to a data protection authority.`,
      ] },
      { h: 'Browser storage', p: [
        'The web app keeps your login session in your browser’s local storage. Notes you type during Sprechen preparation stay in your browser only. There are no tracking cookies.',
      ] },
      { h: 'Mobile app', p: [
        `The mobile app German Exam Simulator has its own [privacy policy](${PRIVACY_URL}). In the app, voice recordings and written answers are processed in real time and are not stored.`,
      ] },
    ],
  },
  refund: {
    title: 'Refund Policy · German Exam Simulator (web)',
    description: 'Refunds for web passes of German Exam Simulator: full refund on request within 14 days, paid out by Creem, our Merchant of Record.',
    h1: 'Refund policy',
    updated: UPDATED.en,
    blocks: [
      { h: '14-day refund', p: [
        'If you are not happy with your pass, you can ask for a full refund within 14 days of the payment. For subscriptions bought before December 20, 2026 this applies to the first payment and to each renewal.',
      ] },
      { h: 'How to ask for a refund', p: [
        `Payments are handled by Creem (Armitage Labs OÜ, Estonia), our Merchant of Record, which pays out refunds. Write to us at ${mail} with the email address you used to pay (you find your order in your Creem receipt or at creem.io/my-orders/login). Refunds go back to the original payment method.`,
      ] },
      { h: 'After a refund', p: [
        'When a payment is refunded, the pass (or the subscription period) it paid for ends at once and the paid exams are locked again. Your account, results and the free preview stay available.',
      ] },
      { h: 'Web and app purchases are separate', p: [
        `This policy covers web passes and subscriptions bought through Creem. A web pass unlocks the web exams only (Goethe B2 and C1, telc B2 and C1), not the mobile app; the [prices](${legalPath('en', 'pricing')}) page shows what each pass includes.`,
        'Purchases made in the mobile app (App Store or Google Play) do not unlock the web exams. They are refunded by Apple or Google under their own rules, not by us or Creem.',
      ] },
      { h: 'No renewal', p: [
        `Passes do not renew, so there is nothing to cancel. Subscriptions bought before December 20, 2026 can be cancelled at any time without a refund request; you keep access until the end of the paid period. See [prices](${legalPath('en', 'pricing')}).`,
        'Your statutory rights as a consumer, including the right of withdrawal, remain unaffected.',
      ] },
    ],
  },
  impressum: {
    title: 'Imprint · German Exam Simulator',
    description: 'Imprint (legal notice) of German Exam Simulator, germanexamprep.org.',
    h1: 'Imprint',
    updated: UPDATED.en,
    intro: 'Information according to § 5 DDG (German Digital Services Act).',
    blocks: [
      { h: 'Provider', p: [`${OPERATOR} (${TRADING})`, ...ADDRESS, `Private individual, trading as ${TRADING}. Product: German Exam Simulator (germanexamprep.org).`] },
      { h: 'Contact', p: [`Email: ${mail}`] },
      { h: 'Responsible for content according to § 18 (2) MStV', p: [OPERATOR, ...ADDRESS] },
      { h: 'Disclaimer', p: ['German Exam Simulator is an independent preparation tool and is not affiliated with, approved by or endorsed by Goethe-Institut, telc gGmbH or g.a.s.t. e.V.'] },
    ],
  },
};

const de: Record<LegalId, LegalDoc> = {
  pricing: {
    title: 'Preise: Mobile App und Web-App · German Exam Simulator',
    description: `Web-Pässe für die Online-Deutschprüfungen: ${W.week} $ für 7 Tage oder ${W.month} $ für 30 Tage, einmal zahlen, kein Abo. Exam 1 Lesen, Hören und Schreiben gratis mit Konto. Tarife der mobilen App im App Store und bei Google Play.`,
    h1: 'Preise',
    updated: UPDATED.de,
    intro: 'German Exam Simulator gibt es als mobile App und als Web-App im Browser, jeweils mit eigenen Tarifen: Im Web öffnet ein Pass alle Web-Prüfungen, telc und Goethe zusammen.',
    blocks: [
      { h: 'Pässe der Web-App', ul: [
        'Kostenlos: Konto anlegen und Exam 1 Lesen, Hören und Schreiben (mit automatischer Bewertung, 2 Schreiben-Bewertungen pro Tag) machen. Für Sprechen braucht es einen Pass.',
        `7-Tage-Pass: ${W.week} $${SALE ? ` (Jahresend-Preis für Pässe, die bis 31. Dezember 2026 gekauft werden, statt ${R.week} $)` : ''}. Voller Zugang für 7 Tage ab der Zahlung.`,
        `30-Tage-Pass: ${W.month} $${SALE ? ` (Jahresend-Preis für Pässe, die bis 31. Dezember 2026 gekauft werden, statt ${R.month} $)` : ''}. Voller Zugang für 30 Tage ab der Zahlung.`,
        'Jeder Pass ist eine einmalige Zahlung. Er ist kein Abo und verlängert sich nicht: Wenn er endet, wird nichts abgebucht, und die bezahlten Prüfungen sind wieder gesperrt, bis Sie einen neuen Pass kaufen.',
        'Kaufen Sie einen Pass, während noch einer läuft, beginnt der neue, wenn der laufende endet. So geht kein bezahlter Tag verloren.',
      ] },
      { h: 'Was ein Web-Pass enthält', ul: [
        'Alle Web-Prüfungen, telc und Goethe: Goethe B2 und C1, telc B2 und C1, ohne Aufpreis.',
        'Alle vier Module mit den offiziellen Zeiten: Lesen, Hören, Schreiben und Sprechen.',
        'Automatische Bewertung von Schreiben und Sprechen nach den offiziellen Prüfungskriterien, mit Rückmeldung, und eine Simulation der Sprechen-Prüfung mit simulierter Prüferin und Prüfungspartnerin (offizielles Prüfungsformat).',
        `Tageslimits: Die mündliche Prüfung (Sprechen) kann mit dem 7-Tage-Pass ${FAIR.sprechenWeekly}-mal und mit dem 30-Tage-Pass ${FAIR.sprechenMonthly}-mal pro Tag begonnen werden; die Zählung beginnt jeden Tag um Mitternacht (UTC+1) neu. Schreiben: automatische Bewertung für alle Prüfungen mit einem Pass, mit einem kostenlosen Konto 2 Schreiben-Bewertungen pro Tag; Lesen und Hören ohne Limit.`,
      ] },
      { h: 'Zahlung und Steuern', p: [
        'Die Zahlung übernimmt Creem (Armitage Labs OÜ, Estland) als unser Wiederverkäufer und Merchant of Record. Creem belastet Ihre Karte oder andere Zahlungsart, führt gegebenenfalls Mehrwert- oder Umsatzsteuer ab und stellt die Rechnung aus; auf Ihrem Kontoauszug kann „CREEM.IO* STORE“ erscheinen.',
        'Die Preise sind in US-Dollar; in Europa zahlen Sie dieselben Beträge in Euro. Die Preise enthalten die Mehrwert- oder Umsatzsteuer, soweit sie anfällt.',
        'Unter „My Access“ in der Web-App sehen Sie, bis wann Ihr Pass läuft.',
        `Erstattungen: siehe [Erstattungsrichtlinie](${legalPath('de', 'refund')}).`,
      ] },
      { h: 'Abos, die vor dem 20. Dezember 2026 abgeschlossen wurden', p: [
        'Web-Abos, die vor dem 20. Dezember 2026 abgeschlossen wurden, laufen weiter, bis Sie sie kündigen. Sie können jederzeit über den Link in Ihrer Creem-Rechnung (oder unter creem.io/my-orders/login) oder per E-Mail an uns kündigen; der Zugang bleibt bis zum Ende des bezahlten Zeitraums.',
      ] },
      { h: 'Web-Käufe und App-Käufe sind getrennt', p: [
        'Ein Web-Pass (gekauft über Creem) schaltet nur die Web-Prüfungen frei: Goethe B2 und C1, telc B2 und C1. Die mobile App (telc, Goethe und DTZ von A1 bis B1) ist darin nicht enthalten.',
        'Abos aus der mobilen App (App Store oder Google Play) schalten nur die Prüfungen in der App frei, nicht die Web-Prüfungen. Sie werden von Apple oder Google nach deren eigenen Bedingungen verkauft, verwaltet und erstattet.',
      ] },
    ],
  },
  terms: {
    title: 'AGB · German Exam Simulator (Web)',
    description: 'Allgemeine Geschäftsbedingungen für die Web-Prüfungen von German Exam Simulator: Konto, Pässe, Zahlung über Creem und automatische Bewertung.',
    h1: 'Allgemeine Geschäftsbedingungen',
    updated: UPDATED.de,
    intro: 'Diese Bedingungen gelten für die Web-Prüfungen von German Exam Simulator unter germanexamprep.org/app/ (der „Dienst“). Für die mobile App gelten die Bedingungen der Stores.',
    blocks: [
      { h: '1. Anbieter', p: [`Anbieter des Dienstes German Exam Simulator ist ${OPERATOR} (${TRADING}), ${ADDRESS_LINE} („wir“), eine Privatperson. Kontakt: ${mail}. Vollständige Angaben: [Impressum](${legalPath('de', 'impressum')}).`] },
      { h: '2. Merchant of Record', p: [
        'Der Bestellvorgang wird von unserem Wiederverkäufer Creem (Armitage Labs OÜ, Estland) abgewickelt. Creem ist der Merchant of Record für alle unsere Bestellungen: Sie kaufen den Pass bei Creem, das die Zahlung einzieht, die Rechnung ausstellt, Steuern abführt und Fragen zu Zahlungen und Rückbuchungen bearbeitet sowie Erstattungen auszahlt.',
        'Beim Kauf eines Passes akzeptieren Sie zusätzlich die an der Kasse angezeigten Bedingungen von Creem.',
      ] },
      { h: '3. Der Dienst', p: [
        `Der Dienst ist eine Lernsoftware zur Vorbereitung auf Deutschprüfungen: Er simuliert Prüfungen im Format von Deutschprüfungen, zum Beispiel des Goethe-Zertifikats B2. Lesen und Hören werden automatisch mit dem Lösungsschlüssel ausgewertet. Schreiben und Sprechen werden automatisch nach den veröffentlichten Prüfungskriterien bewertet, mit Rückmeldung; dafür werden KI-Sprachmodelle eingesetzt (siehe [Datenschutzerklärung](${legalPath('de', 'privacy')})).`,
        'Die Ergebnisse sind eine Einschätzung zum Üben. Sie sind kein offizielles Prüfungsergebnis, und wir garantieren nicht, dass Sie eine echte Prüfung bestehen.',
        'German Exam Simulator ist ein unabhängiges Vorbereitungsangebot und steht in keiner Verbindung zum Goethe-Institut, zur telc gGmbH oder zur g.a.s.t. e.V. und wird von diesen weder genehmigt noch unterstützt.',
      ] },
      { h: '4. Konto', p: [
        'Sie brauchen ein Konto mit einer gültigen E-Mail-Adresse. Halten Sie Ihr Passwort geheim; Sie sind für die Nutzung Ihres Kontos verantwortlich. Ein Konto ist für eine Person.',
        'Sie müssen mindestens 16 Jahre alt sein oder die Zustimmung eines Erziehungsberechtigten haben.',
      ] },
      { h: '5. Kostenlose Vorschau und Pässe', p: [
        `Mit einem kostenlosen Konto können Sie die kostenlose Vorschau nutzen (Exam 1 Lesen, Hören und Schreiben, mit automatischer Bewertung von bis zu 2 Schreiben-Texten pro Tag). Ein Pass (${W.week} $ für 7 Tage oder ${W.month} $ für 30 Tage) schaltet für diese Zeit alle Web-Prüfungen frei. Ein Pass ist eine einmalige Zahlung und verlängert sich nicht; ein Pass, der gekauft wird, während noch einer läuft, beginnt, wenn der laufende endet. Abos, die vor dem 20. Dezember 2026 abgeschlossen wurden, verlängern sich, bis Sie sie kündigen, und der Zugang bleibt bis zum Ende des bezahlten Zeitraums.`,
        'Ein Web-Pass gilt nur für die Web-Prüfungen. Er umfasst nicht die mobile App, und ein in der mobilen App gekauftes Abo (App Store oder Google Play) schaltet die Web-Prüfungen nicht frei: Beides sind getrennte Produkte, die getrennt gekauft werden.',
      ] },
      { h: '6. Faire Nutzung', p: [
        `Die mündliche Prüfung kann pro Tag begrenzt oft begonnen werden, wie auf der Seite [Preise](${legalPath('de', 'pricing')}) angegeben (derzeit ${FAIR.sprechenWeekly}-mal mit dem 7-Tage-Pass und ${FAIR.sprechenMonthly}-mal mit dem 30-Tage-Pass). Teilen Sie Ihr Konto nicht, automatisieren Sie den Dienst nicht und kopieren Sie keine Prüfungsinhalte. Zum Schutz vor Missbrauch kann ungewöhnlich starke automatisierte Nutzung gebremst oder gestoppt werden.`,
        'Die Prüfungsinhalte (Texte, Aufnahmen, Aufgaben) sind urheberrechtlich geschützt und nur für Ihre eigene Übung bestimmt.',
      ] },
      { h: '7. Ihre Inhalte', p: [
        `Die Rechte an Ihren Texten und Aufnahmen bleiben bei Ihnen. Sie erlauben uns, sie zur Erbringung des Dienstes zu verarbeiten (zum Beispiel zu transkribieren und zu bewerten), wie in der [Datenschutzerklärung](${legalPath('de', 'privacy')}) beschrieben.`,
      ] },
      { h: '8. Verfügbarkeit und Änderungen', p: [
        'Wir bemühen uns um eine hohe Verfügbarkeit, können aber keinen unterbrechungsfreien Zugang garantieren. Wir dürfen Prüfungen und Funktionen verbessern oder ändern; wesentliche Funktionen eines bezahlten Zeitraums entfallen nicht.',
      ] },
      { h: '9. Haftung', p: [
        'Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie bei Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Vertragspflichten, begrenzt auf den vorhersehbaren, vertragstypischen Schaden. Zwingendes Verbraucherrecht bleibt unberührt.',
      ] },
      { h: '10. Beendigung', p: [
        'Sie können Ihr Konto jederzeit per E-Mail an uns löschen lassen. Bei schweren Verstößen gegen diese Bedingungen können wir Konten sperren.',
      ] },
      { h: '11. Recht und Streitigkeiten', p: [
        'Für diese Bedingungen gilt das Recht der Republik Türkei. Sind Sie Verbraucher mit Wohnsitz in der Europäischen Union, bleibt Ihnen der Schutz der zwingenden Verbraucherschutzvorschriften Ihres Wohnsitzstaates erhalten.',
      ] },
    ],
  },
  privacy: {
    title: 'Datenschutzerklärung · German Exam Simulator',
    description: 'Wie German Exam Simulator mit Ihren Daten umgeht: Website, Web-Prüfungen (Konto, Texte, Transkripte, Sprachaufnahmen) und mobile App.',
    h1: 'Datenschutzerklärung',
    updated: UPDATED.de,
    intro: 'Diese Erklärung gilt für diese Website und die Web-Prüfungen unter germanexamprep.org/app/. Für die mobile App gibt es eine eigene Datenschutzerklärung (siehe letzter Abschnitt).',
    blocks: [
      { h: 'Verantwortlicher', p: [`${OPERATOR} (${TRADING}), ${ADDRESS_LINE}. E-Mail: ${mail}.`] },
      { h: 'Website', p: [
        'Die Website wird bei GitHub Pages (GitHub, Inc.) gehostet; dabei werden Ihre IP-Adresse und technische Anfragedaten verarbeitet, um die Seiten auszuliefern. Schriften werden von Google Fonts (Google) geladen. Wir verwenden keine Analyse- oder Werbe-Cookies. Um Besuche zu zählen, nutzen wir Cloudflare Web Analytics; es setzt keine Cookies, verfolgt Sie nicht über andere Websites und liefert uns nur zusammengefasste Zahlen (Seiten, verweisende Websites, Länder, Geräte).',
      ] },
      { h: 'Web-Prüfungen: was wir speichern', ul: [
        'Konto: Ihre E-Mail-Adresse und ein sicher gehashtes Passwort.',
        'Prüfungsversuche: Ihre Antworten, Punkte, Ergebnisse und den Zeitpunkt jedes Versuchs.',
        'Schreiben: Ihre Texte mit ihrer Bewertung.',
        'Sprechen: das schriftliche Transkript Ihrer Beiträge, die Beiträge von Partnerin und Prüferin und die Bewertung.',
        'Nutzungszähler für die Tageslimits und Ihre Pässe oder Ihren Abo-Status (von Creem).',
        'Nutzungsschritte zur Verbesserung des Dienstes (zum Beispiel: Prüfung gestartet, Tarifseite angezeigt, Checkout geöffnet), nur mit Ihrer Konto-ID verknüpft, ohne E-Mail-Adresse oder IP-Adresse.',
      ] },
      { h: 'Ihre Texte und Transkripte sind privat', p: [
        'Ihre Texte und Sprechen-Transkripte werden in Ihrem Konto gespeichert und nur Ihnen angezeigt. Wir veröffentlichen oder verkaufen sie nicht und nutzen sie nicht zum Training von KI-Modellen. Wir sehen sie nur ein, wenn es nötig ist, um Ihnen zu helfen, Fehler zu beheben, oder wenn das Gesetz es verlangt.',
      ] },
      { h: 'Sprachaufnahmen werden nicht gespeichert', p: [
        'In Sprechen nimmt Ihr Browser jeden Beitrag auf und sendet ihn an unseren Server, der ihn zur Transkription an OpenAI weiterleitet. Die Aufnahme wird nicht gespeichert: Sie wird verworfen, sobald der Text vorliegt. Für die Bewertung der Aussprache werden drei kurze Ausschnitte von etwa 20 Sekunden einmal mit der Bewertung übermittelt und ebenfalls nicht gespeichert.',
      ] },
      { h: 'Dienstleister', ul: [
        'Supabase (Datenbank, Anmeldung und Serverfunktionen), Hosting in der EU (Stockholm, Schweden).',
        'OpenAI (Transkription der mündlichen Antworten, Stimmen der simulierten Prüferin und Prüfungspartnerin sowie automatische Bewertung der schriftlichen und mündlichen Antworten). Nach den API-Bedingungen von OpenAI werden über die API gesendete Daten nicht zum Training verwendet und können bis zu 30 Tage zur Missbrauchserkennung aufbewahrt werden.',
        'Creem (Armitage Labs OÜ, Estland; Zahlung als Merchant of Record). Creem erhebt Ihre Zahlungs- und Rechnungsdaten selbst und ist dafür nach seiner eigenen Datenschutzerklärung verantwortlich; wir erhalten von Creem Ihre E-Mail-Adresse, Pass- oder Abo-Status und Bestelldaten.',
        'Cloudflare (Turnstile-Schutz vor Bots bei der Registrierung und Speicherung der Audiodateien der Prüfungen).',
      ] },
      { h: 'Rechtsgrundlagen', p: [
        'Wir verarbeiten Ihre Daten, um den von Ihnen gewählten Dienst zu erbringen (Art. 6 Abs. 1 lit. b DSGVO), um ihn sicher zu halten und Missbrauch zu verhindern (Art. 6 Abs. 1 lit. f DSGVO) und um gesetzliche Pflichten zu erfüllen, etwa steuerliche Aufzeichnungen bei Creem (Art. 6 Abs. 1 lit. c DSGVO). Einige Anbieter sitzen außerhalb der EU (USA); Übermittlungen stützen sich auf das EU-US Data Privacy Framework oder Standardvertragsklauseln.',
      ] },
      { h: 'Speicherdauer', p: [
        'Wir speichern Kontodaten, Versuche, Texte und Transkripte, bis Sie Ihr Konto löschen. Mit dem Konto werden alle diese Daten gelöscht; die Nutzungsschritte bleiben nur als anonyme Zählwerte, nicht mehr mit Ihnen verknüpft. Creem bewahrt Zahlungsbelege nach steuerrechtlichen Vorgaben auf.',
      ] },
      { h: 'Ihre Rechte', p: [
        `Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Um Ihr Konto zu löschen oder Ihre Rechte auszuüben, schreiben Sie an ${mail}. Sie können sich außerdem bei einer Datenschutzaufsichtsbehörde beschweren.`,
      ] },
      { h: 'Speicher im Browser', p: [
        'Die Web-App speichert Ihre Anmeldesitzung im lokalen Speicher Ihres Browsers. Notizen aus der Sprechen-Vorbereitung bleiben nur in Ihrem Browser. Es gibt keine Tracking-Cookies.',
      ] },
      { h: 'Mobile App', p: [
        `Die mobile App German Exam Simulator hat eine eigene [Datenschutzerklärung](${PRIVACY_URL}). In der App werden Sprachaufnahmen und schriftliche Antworten in Echtzeit verarbeitet und nicht gespeichert.`,
      ] },
    ],
  },
  refund: {
    title: 'Erstattung · German Exam Simulator (Web)',
    description: 'Erstattungen für Web-Pässe von German Exam Simulator: volle Erstattung auf Anfrage innerhalb von 14 Tagen, ausgezahlt von Creem als Merchant of Record.',
    h1: 'Erstattungsrichtlinie',
    updated: UPDATED.de,
    blocks: [
      { h: 'Erstattung innerhalb von 14 Tagen', p: [
        'Wenn Sie mit Ihrem Pass nicht zufrieden sind, können Sie innerhalb von 14 Tagen nach der Zahlung eine volle Erstattung verlangen. Bei Abos, die vor dem 20. Dezember 2026 abgeschlossen wurden, gilt das für die erste Zahlung und für jede Verlängerung.',
      ] },
      { h: 'So beantragen Sie eine Erstattung', p: [
        `Die Zahlung wickelt Creem (Armitage Labs OÜ, Estland) als unser Merchant of Record ab; Creem zahlt auch die Erstattung aus. Schreiben Sie uns an ${mail} mit der E-Mail-Adresse, mit der Sie bezahlt haben (Ihre Bestellung finden Sie in Ihrer Creem-Rechnung oder unter creem.io/my-orders/login). Die Erstattung geht an die ursprüngliche Zahlungsart zurück.`,
      ] },
      { h: 'Nach einer Erstattung', p: [
        'Wird eine Zahlung erstattet, endet der bezahlte Pass (oder der Abo-Zeitraum) sofort, und die bezahlten Prüfungen werden wieder gesperrt. Ihr Konto, Ihre Ergebnisse und die kostenlose Vorschau bleiben erhalten.',
      ] },
      { h: 'Web- und App-Käufe sind getrennt', p: [
        `Diese Regelung gilt für Web-Pässe und Web-Abos, die über Creem gekauft wurden. Ein Web-Pass schaltet nur die Web-Prüfungen frei (Goethe B2 und C1, telc B2 und C1), nicht die mobile App; was jeder Tarif enthält, steht auf der Seite [Preise](${legalPath('de', 'pricing')}).`,
        'Käufe in der mobilen App (App Store oder Google Play) schalten die Web-Prüfungen nicht frei. Sie werden von Apple oder Google nach deren eigenen Regeln erstattet, nicht von uns oder Creem.',
      ] },
      { h: 'Keine Verlängerung', p: [
        `Pässe verlängern sich nicht, Sie müssen also nichts kündigen. Abos, die vor dem 20. Dezember 2026 abgeschlossen wurden, können Sie jederzeit ohne Erstattungsantrag kündigen; der Zugang bleibt bis zum Ende des bezahlten Zeitraums. Siehe [Preise](${legalPath('de', 'pricing')}).`,
        'Ihre gesetzlichen Rechte als Verbraucher, einschließlich des Widerrufsrechts, bleiben unberührt.',
      ] },
    ],
  },
  impressum: {
    title: 'Impressum · German Exam Simulator',
    description: 'Impressum von German Exam Simulator, germanexamprep.org.',
    h1: 'Impressum',
    updated: UPDATED.de,
    intro: 'Angaben gemäß § 5 DDG.',
    blocks: [
      { h: 'Anbieter', p: [`${OPERATOR} (${TRADING})`, ...ADDRESS, `Privatperson, Handelsname ${TRADING}. Produkt: German Exam Simulator (germanexamprep.org).`] },
      { h: 'Kontakt', p: [`E-Mail: ${mail}`] },
      { h: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV', p: [OPERATOR, ...ADDRESS] },
      { h: 'Hinweis', p: ['German Exam Simulator ist ein unabhängiges Vorbereitungsangebot und steht in keiner Verbindung zum Goethe-Institut, zur telc gGmbH oder zur g.a.s.t. e.V.'] },
    ],
  },
};

export const LEGAL: Record<'en' | 'de', Record<LegalId, LegalDoc>> = { en, de };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Escapes text, then turns {{Label}} into a highlighted placeholder and [text](url) into a link. */
export function inline(s: string): string {
  return esc(s)
    .replace(/\{\{([^}]+)\}\}/g, (_, l) => `<mark class="ph">[${l}]</mark>`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u}"${/^https?:/.test(u) ? ' rel="noopener"' : ''}>${t}</a>`);
}
