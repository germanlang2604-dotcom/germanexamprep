// Languages, URLs and store links. Every page URL on the site is defined here.

export const SITE = 'https://germanexamprep.org';

export const LANGS = ['en', 'de', 'tr', 'ar', 'uk', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_META: Record<Lang, { name: string; dir: 'ltr' | 'rtl'; ogLocale: string }> = {
  en: { name: 'English', dir: 'ltr', ogLocale: 'en_US' },
  de: { name: 'Deutsch', dir: 'ltr', ogLocale: 'de_DE' },
  tr: { name: 'Türkçe', dir: 'ltr', ogLocale: 'tr_TR' },
  ar: { name: 'العربية', dir: 'rtl', ogLocale: 'ar_AR' },
  uk: { name: 'Українська', dir: 'ltr', ogLocale: 'uk_UA' },
  ru: { name: 'Русский', dir: 'ltr', ogLocale: 'ru_RU' },
};

export const EXAM_IDS = ['telc-a1', 'telc-a2', 'telc-b1', 'telc-b2', 'telc-c1', 'dtz', 'goethe-a1', 'goethe-a2', 'goethe-b1', 'goethe-b2', 'goethe-c1'] as const;
export type ExamId = (typeof EXAM_IDS)[number];

/** Exams taken in the browser (germanexamprep.org/app/), not in the mobile app. */
export const WEB_EXAMS: readonly ExamId[] = ['telc-b2', 'telc-c1', 'goethe-b2', 'goethe-c1'];
export const isWeb = (id: ExamId) => WEB_EXAMS.includes(id);
/**
 * Cloudflare Web Analytics (cookieless). The site is not proxied through
 * Cloudflare, so the beacon is loaded by /analytics.js on the site and in the
 * web app. The token is public (it is in every page); empty = no beacon.
 */
export const CF_ANALYTICS_TOKEN = '690169ebe7e2456babcd78cc664835e6';
/** The web app (sign-in and sign-up). */
export const WEB_APP = 'https://germanexamprep.org/app/';
/** Web subscription prices in US dollars (Creem; Paddle can be switched back on). */
export const WEB_PRICES = { week: 25, month: 40 };

/** Legal and pricing pages: English and German only; other languages link to English. */
export const LEGAL_IDS = ['pricing', 'terms', 'privacy', 'refund', 'impressum'] as const;
export type LegalId = (typeof LEGAL_IDS)[number];
export const LEGAL_LANGS = ['en', 'de'] as const;
const LEGAL_DE: Record<LegalId, string> = { pricing: 'preise', terms: 'agb', privacy: 'datenschutz', refund: 'erstattung', impressum: 'impressum' };

export function legalPath(lang: Lang, id: LegalId): string {
  return lang === 'de' ? `/de/${LEGAL_DE[id]}/` : `/${id}/`;
}

/** Home page of each language. English lives at the root and is the x-default. */
export function homePath(lang: Lang): string {
  return lang === 'en' ? '/' : `/${lang}/`;
}

/**
 * Exam page URLs. English and German keep the URLs the site already ranks with
 * (/telc-b1-exam-guide/, /telc-b1-pruefung/); the other languages live under a prefix.
 */
export function examPath(lang: Lang, id: ExamId): string {
  switch (lang) {
    case 'en': return `/${id}-exam-guide/`;
    case 'de': return `/${id}-pruefung/`;
    case 'tr': return `/tr/${id}-sinavi/`;
    default: return `/${lang}/${id}/`;
  }
}

export type PageRef = { kind: 'home' } | { kind: 'exam'; id: ExamId } | { kind: 'legal'; id: LegalId };

export function pathFor(lang: Lang, page: PageRef): string {
  if (page.kind === 'legal') return legalPath(lang, page.id);
  return page.kind === 'home' ? homePath(lang) : examPath(lang, page.id);
}

export function alternatesFor(page: PageRef): Record<Lang, string> {
  return Object.fromEntries(LANGS.map((l) => [l, pathFor(l, page)])) as Record<Lang, string>;
}

export const STORE = {
  play: 'https://play.google.com/store/apps/details?id=com.germanexamsimulator.examapp',
  apple: 'https://apps.apple.com/app/id6777960267',
};

export const CONTACT_EMAIL = 'germanlang2604@gmail.com';
/** Privacy policy of the mobile app (separate site); the web privacy page links to it. */
export const PRIVACY_URL = 'https://germanlang2604-dotcom.github.io/privacy-policy/';
