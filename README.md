# germanexamprep.org

Website for the German Exam Simulator app, built with [Astro](https://astro.build) and deployed to GitHub Pages.

Every page is generated from two kinds of files:

| What | Where |
| --- | --- |
| Exam facts: parts, minutes, points, pass rules | `src/data/exams.ts` |
| URLs, languages, store links | `src/data/site.ts` |
| All text, one file per language | `src/i18n/en.ts`, `de.ts`, `tr.ts`, `ar.ts`, `uk.ts`, `ru.ts` |
| Page layouts | `src/components/HomePage.astro`, `src/components/ExamPage.astro` |
| Design (colours, fonts, spacing) | `src/styles/global.css` |

The site has 6 languages × 8 pages (home + 7 exams) = 48 pages. English and German keep the URLs the old site already ranked with (`/telc-b1-exam-guide/`, `/telc-b1-pruefung/`); Turkish, Arabic, Ukrainian and Russian live under `/tr/`, `/ar/`, `/uk/` and `/ru/`. The old Russian page `/podgotovka-dtz-telc/` redirects to `/ru/dtz/`.

## Common edits

- **Change a sentence**: edit it in the language file, for example `src/i18n/tr.ts`. TypeScript checks that every language has every text, so a missing translation fails the build instead of showing an empty spot.
- **An exam changes its format**: update the numbers once in `src/data/exams.ts`; the timeline, module cards, scoring tables, FAQ answers and the home page picker all follow.
- **Add B2 or C1 later**: add the exam to `EXAM_IDS` in `src/data/site.ts`, its facts to `src/data/exams.ts`, its level to `FAMILIES`, and its text to each language file.
- **Web exams** (taken in the browser, e.g. Goethe B2): also list the id in `WEB_EXAMS` and set `web: true` in `exams.ts`. The page then shows "Start free" (sign-up of the web app), the web price box and the web FAQ instead of the store buttons; the home picker shows a "Web" badge.
- **Pricing, terms, privacy, refund, imprint**: text in `src/data/legal.ts` (English and German; the other languages link to English). `{{...}}` marks details the operator fills in (shown highlighted). Web prices are `WEB_PRICES` in `site.ts`.

## Run locally

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # writes the static site to dist/
npm run check    # type check
```

## Web exam app (`/app/`)

A Flutter Web app in `app/`, served at `germanexamprep.org/app/`. It hosts the web-only exams (Goethe B2 first, C1 later) on shared tables and functions, all prefixed `web_` (Edge Functions `web-*`). Not linked from the site and not indexed until launch (`noindex` in `app/web/index.html`, `Disallow: /app/` in `public/robots.txt`).

| What | Where |
| --- | --- |
| App code (routes, pages, auth, launch gate) | `app/lib/` |
| Exam levels shown in the panel (moves to the database in phase 2) | `app/lib/exams/catalog.dart` |
| Routes that need an `index.html` copy on GitHub Pages | `app/web-routes.txt` |
| Database changes (only `web_` objects) and their tests | `supabase/migrations/`, `supabase/tests/` |
| Auth email templates (pasted in the Supabase dashboard) | `supabase/email-templates/` |

Flutter is pinned to **3.50.2** (same version in both workflows).

```sh
cd app
flutter test
flutter build web --release --base-href /app/ --no-web-resources-cdn --web-content-hash \
  --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_PUBLISHABLE_KEY=... --dart-define=TURNSTILE_SITE_KEY=...
cd .. && npm run build && scripts/app-assemble.sh app/build/web dist
```

`scripts/compare-site.sh` builds `main` and the working tree and lists every file outside `/app/` that differs; the `Check` workflow runs it on each pull request.

Data model (phase 2, `supabase/migrations/20261205130000_web_data_model.sql`): `web_exam_modules` (content without answers, readable only through RLS), `web_solutions` (service role only), `web_subscriptions`, `web_manual_grants`, `web_attempts` (clients write only answers/texts while in progress), `web_usage`, `web_webhook_events`; access through `web_has_access()` and the panel list through `web_catalog()`. `supabase/tests/web_rls_matrix.mjs` checks the access rules for 16 kinds of user; `npm run test:live` runs the same matrix on the live project inside a transaction that is rolled back.

Exams (phase 3): routes `/app/exam/<provider>/<level>/<n>/<module>` with `/intro` and `/result`. Answers are saved to `web_attempts` as the user works; the timer runs from the attempt's server start time; `supabase/functions/web-submit` scores on the server (answers never reach the browser before submitting). Deploy it with the Supabase CLI: `supabase functions deploy web-submit --use-api --no-verify-jwt` (it checks the user's token itself).

Exam content: sources with answers live in `content-src/` and generated files in `content-out/`; both are gitignored and must never be committed (the `Check` workflow fails if they are). `node scripts/content/convert.mjs content-src/<file>.json` converts and checks a source; `SUPABASE_PROJECT_REF=<ref> node scripts/content/upload.mjs content-src/<file>.json` uploads it (upsert) and reads it back. Free previews are set in `scripts/content/modules.mjs`.

The `web_` database objects are applied with `supabase/apply-migrations.sh` (Supabase Management API) and tested without Supabase by `cd supabase/tests && npm ci && npm test`. Before launch only addresses in `web_testers` get into the panel; launch is `update public.web_config set value = 'true'::jsonb where key = 'launched';`.

## Deploy

`.github/workflows/deploy.yml` builds the site and the app, puts the app under `dist/app/` and publishes it on every push to `main`. It needs the repository secrets `WEB_SUPABASE_URL`, `WEB_SUPABASE_PUBLISHABLE_KEY` and `WEB_TURNSTILE_SITE_KEY` (Settings → Secrets and variables → Actions) and stops if one is missing.
One-time setting: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The custom domain comes from `public/CNAME`.
