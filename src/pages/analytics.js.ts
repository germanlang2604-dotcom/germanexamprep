// /analytics.js: loads the Cloudflare Web Analytics beacon (cookieless) on the
// site and in the web app (app/web/index.html), when a token is set.
import type { APIRoute } from 'astro';
import { CF_ANALYTICS_TOKEN } from '../data/site';

export const GET: APIRoute = () => {
  const token = CF_ANALYTICS_TOKEN.trim();
  const body = token
    ? `(function(){var s=document.createElement('script');s.defer=true;s.src='https://static.cloudflareinsights.com/beacon.min.js';` +
      `s.setAttribute('data-cf-beacon',${JSON.stringify(JSON.stringify({ token, spa: true }))});document.head.appendChild(s);})();\n`
    : '// Cloudflare Web Analytics: no token set.\n';
  return new Response(body, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
};
