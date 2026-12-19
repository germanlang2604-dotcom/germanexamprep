import type { APIRoute } from 'astro';
import { SITE, EXAM_IDS, LEGAL_IDS, type PageRef } from '../data/site';
import { alternates, pageLangs } from '../i18n';
import { WRITING_IDS } from '../data/writing';
import { SPEAKING_IDS } from '../data/speaking';

// Site pages only: the web app under /app/ is not listed.
const pages: PageRef[] = [
  { kind: 'home' },
  ...EXAM_IDS.map((id) => ({ kind: 'exam' as const, id })),
  ...LEGAL_IDS.map((id) => ({ kind: 'legal' as const, id })),
  ...WRITING_IDS.map((id) => ({ kind: 'writing' as const, id })),
  ...SPEAKING_IDS.map((id) => ({ kind: 'speaking' as const, id })),
];
// The build date (UTC): the site is rebuilt and deployed on every change.
const lastmod = new Date().toISOString().slice(0, 10);

export const GET: APIRoute = () => {
  const urls = pages.flatMap((page) => {
    const alt = alternates(page);
    const langs = pageLangs(page);
    const links = [
      ...langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${alt[l]}"/>`),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${alt.en}"/>`,
    ].join('\n');
    return langs.map((l) => `  <url>\n    <loc>${SITE}${alt[l]}</loc>\n    <lastmod>${lastmod}</lastmod>\n${links}\n  </url>`);
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
