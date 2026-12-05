// Pricing, terms, privacy, refund and imprint pages for the web exams, in
// English and German. Inline markup: {{Label}} is a placeholder the operator
// fills in (shown highlighted), [text](url) is a link.
import { CONTACT_EMAIL, PRIVACY_URL, WEB_PRICES, legalPath, type LegalId } from './site';

export interface LegalBlock { h?: string; p?: string[]; ul?: string[] }
export interface LegalDoc { title: string; description: string; h1: string; updated: string; intro?: string; blocks: LegalBlock[] }

const W = WEB_PRICES;
const mail = `[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})`;
const UPDATED = { en: 'Last updated: 5 December 2026', de: 'Stand: 5. Dezember 2026' };

const en: Record<LegalId, LegalDoc> = {
  pricing: {
    title: 'Web Prices: Goethe B2 Mock Exams in Your Browser',
    description: `Web subscription for the online German exams: $${W.week} per week or $${W.month} per month, cancel anytime. Exam 1 Lesen and Hören free with an account.`,
    h1: 'Prices for the web exams',
    updated: UPDATED.en,
    intro: 'The web exams run in your browser at germanexamprep.org/app/. They have their own plans, separate from the mobile app.',
    blocks: [
      { h: 'Plans', ul: [
        'Free: create an account and take Exam 1 Lesen and Hören of Goethe B2.',
        `Week: $${W.week} per week. Renews every 7 days until you cancel.`,
        `Month: $${W.month} per month. Renews every month until you cancel.`,
      ] },
      { h: 'What is included', ul: [
        'All exams in the web app: Goethe B2 now; Goethe C1, telc B2 and telc C1 as they are added, at no extra cost.',
        'All four modules with the official timings: Lesen, Hören, Schreiben and Sprechen.',
        'AI evaluation of Schreiben and Sprechen with the official criteria, and a Sprechen exam with an AI partner and examiner.',
        'Fair use: up to 4 Schreiben evaluations and 3 Sprechen sessions per day.',
      ] },
      { h: 'Payment, taxes and renewal', p: [
        'Payments are handled by Paddle.com, our reseller and Merchant of Record. Paddle charges your card or other payment method and issues the invoice.',
        'Prices are in US dollars. Depending on where you live, Paddle adds VAT or sales tax at checkout and may show the price in your local currency.',
        'A subscription renews automatically at the end of each period until you cancel it.',
      ] },
      { h: 'Cancel anytime', p: [
        'You can cancel at any time via the link in your Paddle receipt or by writing to us. You keep access until the end of the period you have paid for; there is no further charge.',
        `Refunds: see the [refund policy](${legalPath('en', 'refund')}).`,
      ] },
      { h: 'Mobile app', p: [
        'Subscriptions bought in the mobile app (App Store or Google Play) are separate: they unlock the exams in the app, not the web exams, and are managed in your store account.',
      ] },
    ],
  },
  terms: {
    title: 'Terms of Service · German Exam Simulator (web)',
    description: 'Terms of service for the web exams of German Exam Simulator: account, subscription, payment through Paddle, cancellation and AI evaluation.',
    h1: 'Terms of service',
    updated: UPDATED.en,
    intro: 'These terms apply to the web exams of German Exam Simulator at germanexamprep.org/app/ (the “service”). The mobile app has its own store terms.',
    blocks: [
      { h: '1. Who we are', p: [`The service is provided by {{Operator name}}, {{Address}} (“we”). Contact: ${mail}. Full details: [Imprint](${legalPath('en', 'impressum')}).`] },
      { h: '2. Merchant of Record', p: [
        'Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns.',
        'When you buy a subscription you also accept the Paddle buyer terms shown at checkout.',
      ] },
      { h: '3. The service', p: [
        'The service offers mock exams that follow the format of German language exams, for example the Goethe-Zertifikat B2. Lesen and Hören are scored automatically; Schreiben and Sprechen are evaluated by AI models with the published criteria.',
        'Results are an estimate for practice. They are not an official exam result, and we do not guarantee that you will pass a real exam.',
        'German Exam Simulator is an independent preparation tool and is not affiliated with, approved by or endorsed by Goethe-Institut, telc gGmbH or g.a.s.t. e.V.',
      ] },
      { h: '4. Account', p: [
        'You need an account with a valid email address. Keep your password secret; you are responsible for activity in your account. One account is for one person.',
        'You must be at least 16 years old, or have the consent of a parent or guardian.',
      ] },
      { h: '5. Free preview and subscription', p: [
        `With a free account you can take the free preview (Goethe B2 Exam 1 Lesen and Hören). A subscription ($${W.week} per week or $${W.month} per month) unlocks all web exams. It renews automatically until you cancel; you can cancel at any time and keep access until the end of the paid period.`,
        'We may change prices for future periods; we will tell you by email at least 30 days in advance, and you can cancel before the change takes effect.',
      ] },
      { h: '6. Fair use', p: [
        'AI evaluations cost us money for every use, so there are daily limits (currently 4 Schreiben evaluations and 3 Sprechen sessions per day). Do not share your account, automate the service or try to copy the exam content.',
        'The exam content (texts, recordings, tasks) is protected by copyright and is for your own practice only.',
      ] },
      { h: '7. Your content', p: [
        `You keep the rights to the texts and recordings you create. You allow us to process them to provide the service (for example to transcribe and evaluate them), as described in the [privacy policy](${legalPath('en', 'privacy')}).`,
      ] },
      { h: '8. Availability and changes', p: [
        'We work to keep the service available but cannot guarantee uninterrupted access. We may improve or change the exams and features; essential features of a paid period will not be removed.',
      ] },
      { h: '9. Liability', p: [
        'We are liable without limitation for intent and gross negligence and for injury to life, body or health. For slight negligence we are liable only for the breach of essential contractual obligations, limited to the foreseeable, typical damage. Mandatory consumer law remains unaffected.',
      ] },
      { h: '10. Termination', p: [
        'You can delete your account at any time by writing to us. We may suspend accounts that seriously break these terms.',
      ] },
      { h: '11. Law and disputes', p: [
        'The law of {{Country of the operator}} applies, without prejudice to mandatory consumer protection rules of the country where you live.',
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
      { h: 'Controller', p: [`{{Operator name}}, {{Address}}. Email: ${mail}.`] },
      { h: 'Website', p: [
        'The website is hosted on GitHub Pages (GitHub, Inc.), which processes your IP address and technical request data to deliver the pages. Fonts are loaded from Google Fonts (Google). We use no analytics or advertising cookies.',
      ] },
      { h: 'Web exams: what we store', ul: [
        'Account: your email address and a securely hashed password.',
        'Exam attempts: your answers, scores, results and the time of each attempt.',
        'Schreiben: the texts you write, with their evaluation.',
        'Sprechen: the written transcript of what you said, the partner’s and examiner’s turns, and the evaluation.',
        'Usage counters for the daily limits, and your subscription status (from Paddle).',
      ] },
      { h: 'Your texts and transcripts are private', p: [
        'Your written texts and Sprechen transcripts are stored in your account and shown only to you. We do not publish or sell them and do not use them to train AI models. We look at them only when needed to help you, to fix errors or when the law requires it.',
      ] },
      { h: 'Voice recordings are not stored', p: [
        'In Sprechen your browser records each answer and sends it to our server, which forwards it to OpenAI for transcription. The recording is not stored: it is discarded as soon as the text is back. For the pronunciation score, three short pieces of about 20 seconds are sent once with the evaluation and are not stored either.',
      ] },
      { h: 'Service providers', ul: [
        'Supabase (database, login and server functions), hosted in the EU (Stockholm, Sweden).',
        'OpenAI (transcription, voices of the AI partner and examiner, AI evaluation). According to OpenAI’s API terms, data sent through the API is not used to train models and may be kept for up to 30 days to detect abuse.',
        'Paddle (payments, as Merchant of Record; Paddle is responsible for the payment data it collects).',
        'Cloudflare (Turnstile protection against bots at sign-up, and storage of the exam audio and image files).',
      ] },
      { h: 'Legal basis', p: [
        'We process your data to provide the service you signed up for (Art. 6(1)(b) GDPR), to keep it secure and prevent abuse (Art. 6(1)(f) GDPR) and to meet legal obligations such as tax records kept by Paddle (Art. 6(1)(c) GDPR). Some providers are outside the EU (USA); transfers rely on the EU–US Data Privacy Framework or standard contractual clauses.',
      ] },
      { h: 'How long we keep data', p: [
        'We keep your account data, attempts, texts and transcripts until you delete your account. When the account is deleted, all of them are deleted with it. Paddle keeps payment records as required by tax law.',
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
    description: 'Refunds for web subscriptions of German Exam Simulator: full refund on request within 14 days, handled by Paddle, our Merchant of Record.',
    h1: 'Refund policy',
    updated: UPDATED.en,
    blocks: [
      { h: '14-day refund', p: [
        'If you are not happy with your subscription, you can ask for a full refund within 14 days of the payment. This applies to the first payment and to each renewal.',
      ] },
      { h: 'How to ask for a refund', p: [
        `Payments are handled by Paddle.com, our Merchant of Record. Use the link in your Paddle receipt or visit paddle.net to find your order, or write to us at ${mail} with the email address you used to pay. Refunds go back to the original payment method.`,
      ] },
      { h: 'After a refund', p: [
        'When a payment is refunded, the subscription for that period ends and the paid exams are locked again. Your account, results and the free preview stay available.',
      ] },
      { h: 'Cancelling', p: [
        `You can cancel at any time without a refund request; you keep access until the end of the paid period. See [prices](${legalPath('en', 'pricing')}).`,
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
      { h: 'Provider', p: ['{{Operator name / company name and legal form}}', '{{Street and number}}', '{{Postcode and city}}', '{{Country}}'] },
      { h: 'Represented by', p: ['{{Name of the managing director or owner}}'] },
      { h: 'Contact', p: [`Email: ${mail}`, 'Phone: {{Phone number}}'] },
      { h: 'Register and VAT', p: ['{{Commercial register, court and number (if any)}}', 'VAT ID: {{VAT identification number (if any)}}'] },
      { h: 'Responsible for content', p: ['{{Name and address (§ 18 (2) MStV)}}'] },
      { h: 'Consumer dispute resolution', p: ['We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.'] },
      { h: 'Disclaimer', p: ['German Exam Simulator is an independent preparation tool and is not affiliated with, approved by or endorsed by Goethe-Institut, telc gGmbH or g.a.s.t. e.V.'] },
    ],
  },
};

const de: Record<LegalId, LegalDoc> = {
  pricing: {
    title: 'Web-Preise: Goethe B2 Probeprüfungen im Browser',
    description: `Web-Abo für die Online-Deutschprüfungen: ${W.week} $ pro Woche oder ${W.month} $ pro Monat, jederzeit kündbar. Exam 1 Lesen und Hören gratis mit Konto.`,
    h1: 'Preise der Web-Prüfungen',
    updated: UPDATED.de,
    intro: 'Die Web-Prüfungen laufen im Browser unter germanexamprep.org/app/. Sie haben eigene Tarife, getrennt von der mobilen App.',
    blocks: [
      { h: 'Tarife', ul: [
        'Kostenlos: Konto anlegen und Exam 1 Lesen und Hören des Goethe B2 machen.',
        `Woche: ${W.week} $ pro Woche. Verlängert sich alle 7 Tage, bis Sie kündigen.`,
        `Monat: ${W.month} $ pro Monat. Verlängert sich monatlich, bis Sie kündigen.`,
      ] },
      { h: 'Was enthalten ist', ul: [
        'Alle Prüfungen der Web-App: jetzt Goethe B2; Goethe C1, telc B2 und telc C1, sobald sie hinzukommen, ohne Aufpreis.',
        'Alle vier Module mit den offiziellen Zeiten: Lesen, Hören, Schreiben und Sprechen.',
        'KI-Bewertung von Schreiben und Sprechen nach den offiziellen Kriterien und eine Sprechen-Prüfung mit KI-Partnerin und KI-Prüferin.',
        'Faire Nutzung: bis zu 4 Schreiben-Bewertungen und 3 Sprechen-Prüfungen pro Tag.',
      ] },
      { h: 'Zahlung, Steuern und Verlängerung', p: [
        'Die Zahlung übernimmt Paddle.com als unser Wiederverkäufer und Merchant of Record. Paddle belastet Ihre Karte oder andere Zahlungsart und stellt die Rechnung aus.',
        'Die Preise sind in US-Dollar. Je nach Wohnort schlägt Paddle an der Kasse Mehrwertsteuer oder Umsatzsteuer auf und zeigt den Preis eventuell in Ihrer Währung.',
        'Ein Abo verlängert sich am Ende jedes Zeitraums automatisch, bis Sie es kündigen.',
      ] },
      { h: 'Jederzeit kündbar', p: [
        'Sie können jederzeit über den Link in Ihrer Paddle-Rechnung oder per E-Mail an uns kündigen. Der Zugang bleibt bis zum Ende des bezahlten Zeitraums; danach wird nichts mehr abgebucht.',
        `Erstattungen: siehe [Erstattungsrichtlinie](${legalPath('de', 'refund')}).`,
      ] },
      { h: 'Mobile App', p: [
        'Abos aus der mobilen App (App Store oder Google Play) sind getrennt: Sie schalten die Prüfungen in der App frei, nicht die Web-Prüfungen, und werden in Ihrem Store-Konto verwaltet.',
      ] },
    ],
  },
  terms: {
    title: 'AGB · German Exam Simulator (Web)',
    description: 'Allgemeine Geschäftsbedingungen für die Web-Prüfungen von German Exam Simulator: Konto, Abo, Zahlung über Paddle, Kündigung und KI-Bewertung.',
    h1: 'Allgemeine Geschäftsbedingungen',
    updated: UPDATED.de,
    intro: 'Diese Bedingungen gelten für die Web-Prüfungen von German Exam Simulator unter germanexamprep.org/app/ (der „Dienst“). Für die mobile App gelten die Bedingungen der Stores.',
    blocks: [
      { h: '1. Anbieter', p: [`Anbieter ist {{Name des Betreibers}}, {{Anschrift}} („wir“). Kontakt: ${mail}. Vollständige Angaben: [Impressum](${legalPath('de', 'impressum')}).`] },
      { h: '2. Merchant of Record', p: [
        'Der Bestellvorgang wird von unserem Online-Wiederverkäufer Paddle.com abgewickelt. Paddle.com ist der Merchant of Record für alle unsere Bestellungen. Paddle beantwortet alle Kundenanfragen zu Zahlungen und wickelt Rückgaben ab.',
        'Beim Kauf eines Abos akzeptieren Sie zusätzlich die an der Kasse angezeigten Käuferbedingungen von Paddle.',
      ] },
      { h: '3. Der Dienst', p: [
        'Der Dienst bietet Probeprüfungen im Format von Deutschprüfungen, zum Beispiel des Goethe-Zertifikats B2. Lesen und Hören werden automatisch ausgewertet; Schreiben und Sprechen bewerten KI-Modelle nach den veröffentlichten Kriterien.',
        'Die Ergebnisse sind eine Einschätzung zum Üben. Sie sind kein offizielles Prüfungsergebnis, und wir garantieren nicht, dass Sie eine echte Prüfung bestehen.',
        'German Exam Simulator ist ein unabhängiges Vorbereitungsangebot und steht in keiner Verbindung zum Goethe-Institut, zur telc gGmbH oder zur g.a.s.t. e.V. und wird von diesen weder genehmigt noch unterstützt.',
      ] },
      { h: '4. Konto', p: [
        'Sie brauchen ein Konto mit einer gültigen E-Mail-Adresse. Halten Sie Ihr Passwort geheim; Sie sind für die Nutzung Ihres Kontos verantwortlich. Ein Konto ist für eine Person.',
        'Sie müssen mindestens 16 Jahre alt sein oder die Zustimmung eines Erziehungsberechtigten haben.',
      ] },
      { h: '5. Kostenlose Vorschau und Abo', p: [
        `Mit einem kostenlosen Konto können Sie die kostenlose Vorschau nutzen (Goethe B2 Exam 1 Lesen und Hören). Ein Abo (${W.week} $ pro Woche oder ${W.month} $ pro Monat) schaltet alle Web-Prüfungen frei. Es verlängert sich automatisch, bis Sie kündigen; Sie können jederzeit kündigen und behalten den Zugang bis zum Ende des bezahlten Zeitraums.`,
        'Preisänderungen für künftige Zeiträume kündigen wir mindestens 30 Tage vorher per E-Mail an; Sie können vor dem Inkrafttreten kündigen.',
      ] },
      { h: '6. Faire Nutzung', p: [
        'KI-Bewertungen verursachen bei jeder Nutzung Kosten, deshalb gibt es Tageslimits (derzeit 4 Schreiben-Bewertungen und 3 Sprechen-Prüfungen pro Tag). Teilen Sie Ihr Konto nicht, automatisieren Sie den Dienst nicht und kopieren Sie keine Prüfungsinhalte.',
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
        'Es gilt das Recht von {{Land des Betreibers}}, unbeschadet zwingender Verbraucherschutzvorschriften des Landes, in dem Sie wohnen.',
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
      { h: 'Verantwortlicher', p: [`{{Name des Betreibers}}, {{Anschrift}}. E-Mail: ${mail}.`] },
      { h: 'Website', p: [
        'Die Website wird bei GitHub Pages (GitHub, Inc.) gehostet; dabei werden Ihre IP-Adresse und technische Anfragedaten verarbeitet, um die Seiten auszuliefern. Schriften werden von Google Fonts (Google) geladen. Wir verwenden keine Analyse- oder Werbe-Cookies.',
      ] },
      { h: 'Web-Prüfungen: was wir speichern', ul: [
        'Konto: Ihre E-Mail-Adresse und ein sicher gehashtes Passwort.',
        'Prüfungsversuche: Ihre Antworten, Punkte, Ergebnisse und den Zeitpunkt jedes Versuchs.',
        'Schreiben: Ihre Texte mit ihrer Bewertung.',
        'Sprechen: das schriftliche Transkript Ihrer Beiträge, die Beiträge von Partnerin und Prüferin und die Bewertung.',
        'Nutzungszähler für die Tageslimits und Ihren Abo-Status (von Paddle).',
      ] },
      { h: 'Ihre Texte und Transkripte sind privat', p: [
        'Ihre Texte und Sprechen-Transkripte werden in Ihrem Konto gespeichert und nur Ihnen angezeigt. Wir veröffentlichen oder verkaufen sie nicht und nutzen sie nicht zum Training von KI-Modellen. Wir sehen sie nur ein, wenn es nötig ist, um Ihnen zu helfen, Fehler zu beheben, oder wenn das Gesetz es verlangt.',
      ] },
      { h: 'Sprachaufnahmen werden nicht gespeichert', p: [
        'In Sprechen nimmt Ihr Browser jeden Beitrag auf und sendet ihn an unseren Server, der ihn zur Transkription an OpenAI weiterleitet. Die Aufnahme wird nicht gespeichert: Sie wird verworfen, sobald der Text vorliegt. Für die Bewertung der Aussprache werden drei kurze Ausschnitte von etwa 20 Sekunden einmal mit der Bewertung übermittelt und ebenfalls nicht gespeichert.',
      ] },
      { h: 'Dienstleister', ul: [
        'Supabase (Datenbank, Anmeldung und Serverfunktionen), Hosting in der EU (Stockholm, Schweden).',
        'OpenAI (Transkription, Stimmen von KI-Partnerin und KI-Prüferin, KI-Bewertung). Nach den API-Bedingungen von OpenAI werden über die API gesendete Daten nicht zum Training verwendet und können bis zu 30 Tage zur Missbrauchserkennung aufbewahrt werden.',
        'Paddle (Zahlung als Merchant of Record; Paddle ist für die erhobenen Zahlungsdaten selbst verantwortlich).',
        'Cloudflare (Turnstile-Schutz vor Bots bei der Registrierung und Speicherung der Audio- und Bilddateien der Prüfungen).',
      ] },
      { h: 'Rechtsgrundlagen', p: [
        'Wir verarbeiten Ihre Daten, um den von Ihnen gewählten Dienst zu erbringen (Art. 6 Abs. 1 lit. b DSGVO), um ihn sicher zu halten und Missbrauch zu verhindern (Art. 6 Abs. 1 lit. f DSGVO) und um gesetzliche Pflichten zu erfüllen, etwa steuerliche Aufzeichnungen bei Paddle (Art. 6 Abs. 1 lit. c DSGVO). Einige Anbieter sitzen außerhalb der EU (USA); Übermittlungen stützen sich auf das EU-US Data Privacy Framework oder Standardvertragsklauseln.',
      ] },
      { h: 'Speicherdauer', p: [
        'Wir speichern Kontodaten, Versuche, Texte und Transkripte, bis Sie Ihr Konto löschen. Mit dem Konto werden alle diese Daten gelöscht. Paddle bewahrt Zahlungsbelege nach steuerrechtlichen Vorgaben auf.',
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
    description: 'Erstattungen für Web-Abos von German Exam Simulator: volle Erstattung auf Anfrage innerhalb von 14 Tagen, abgewickelt von Paddle als Merchant of Record.',
    h1: 'Erstattungsrichtlinie',
    updated: UPDATED.de,
    blocks: [
      { h: 'Erstattung innerhalb von 14 Tagen', p: [
        'Wenn Sie mit Ihrem Abo nicht zufrieden sind, können Sie innerhalb von 14 Tagen nach der Zahlung eine volle Erstattung verlangen. Das gilt für die erste Zahlung und für jede Verlängerung.',
      ] },
      { h: 'So beantragen Sie eine Erstattung', p: [
        `Die Zahlung wickelt Paddle.com als unser Merchant of Record ab. Nutzen Sie den Link in Ihrer Paddle-Rechnung oder paddle.net, um Ihre Bestellung zu finden, oder schreiben Sie uns an ${mail} mit der E-Mail-Adresse, mit der Sie bezahlt haben. Die Erstattung geht an die ursprüngliche Zahlungsart zurück.`,
      ] },
      { h: 'Nach einer Erstattung', p: [
        'Wird eine Zahlung erstattet, endet das Abo für diesen Zeitraum und die bezahlten Prüfungen werden wieder gesperrt. Ihr Konto, Ihre Ergebnisse und die kostenlose Vorschau bleiben erhalten.',
      ] },
      { h: 'Kündigen', p: [
        `Sie können jederzeit ohne Erstattungsantrag kündigen; der Zugang bleibt bis zum Ende des bezahlten Zeitraums. Siehe [Preise](${legalPath('de', 'pricing')}).`,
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
      { h: 'Anbieter', p: ['{{Name des Betreibers / Firma und Rechtsform}}', '{{Straße und Hausnummer}}', '{{PLZ und Ort}}', '{{Land}}'] },
      { h: 'Vertreten durch', p: ['{{Name der Geschäftsführung oder des Inhabers}}'] },
      { h: 'Kontakt', p: [`E-Mail: ${mail}`, 'Telefon: {{Telefonnummer}}'] },
      { h: 'Register und Umsatzsteuer', p: ['{{Handelsregister, Registergericht und Nummer (falls vorhanden)}}', 'USt-IdNr.: {{Umsatzsteuer-Identifikationsnummer (falls vorhanden)}}'] },
      { h: 'Verantwortlich für den Inhalt', p: ['{{Name und Anschrift (§ 18 Abs. 2 MStV)}}'] },
      { h: 'Verbraucherstreitbeilegung', p: ['Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'] },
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
