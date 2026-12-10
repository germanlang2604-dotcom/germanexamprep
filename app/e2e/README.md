# Browser tests (Playwright)

Run against a built site (`npm run build` + `scripts/app-assemble.sh`), served
on http://localhost:8080 by the scripts themselves.

| Script | Backend | Needs |
| --- | --- | --- |
| `auth.e2e.cjs` | stubbed Supabase + Turnstile | app built with `SUPABASE_URL=https://stub.supabase.test` and Turnstile test key `1x00000000000000000000AA` |
| `lesen.e2e.cjs` | stubbed Supabase, web-submit scoring from `supabase/functions/web-submit/scoring.js` | same build; `content-out/` from `scripts/content/convert.mjs` (local only, never committed) |
| `hoeren.e2e.cjs` | stubbed Supabase and media (one short test recording per Teil), web-submit scoring from `scoring.js` | same build plus `--dart-define=TEST_TIME_SCALE=0.05` (check time × 0.05); `content-out/` Hören files |
| `schreiben.e2e.cjs` | stubbed Supabase; evaluation by the real grading code (`web-evaluate/grader.js`) with a fake model | same build; `content-out/` Schreiben files |
| `sprechen.e2e.cjs` | stubbed Supabase and media; web-partner/web-transcribe/web-tts/web-submit stubs using the real `web-partner/partner.js`, `_shared/sprechen.js` and `web-evaluate/sprechen_grader.js` with fake models; Chromium's fake microphone | same build plus `--dart-define=TEST_TIME_SCALE=0.05`; `content-out/` Sprechen files |
| `sprechen.live.mjs` | the live project (real OpenAI) | app built with the live URL and publishable key; a German speech WAV (48 kHz, 16 bit) for the fake microphone; Management API access; creates a throw-away tester with an 'all' grant and removes it |
| `exam.live.mjs` | the live project (real recordings from R2, real OpenAI) | app built with the live URL and publishable key; a German speech WAV for the fake microphone; Management API access; walks Exam 1 Lesen → Hören (recordings at 16×) → Schreiben → Sprechen with a throw-away tester ('all' grant) and removes it; desktop and phone screenshots; fails on any picture request |
| `nav.live.mjs` | the live project (real recordings, real OpenAI for the Sprechen evaluation) | app built with the live URL and publishable key; a German speech WAV; Management API access; checks the mobile app's navigation at normal speed (Hören FERTIG while a recording plays, circles, Schreiben BEREITS ABGESCHLOSSEN, Sprechen "Teil 2 ›"/"Fertig ›") with a throw-away tester and removes it |
| `lesen.live.mjs` | the live project | app built with the live URL and publishable key; Management API access (network proxy); creates a throw-away tester and removes it |

Since the launch (December 2026) the live Edge Functions accept only https://germanexamprep.org as origin, not localhost: the `*.live.mjs` scripts need a route that sends their function calls with that origin and returns the response with the local origin allowed, or a temporary origin entry while they run.

```sh
node app/e2e/auth.e2e.cjs dist /tmp/shots
node app/e2e/lesen.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/hoeren.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/schreiben.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/sprechen.e2e.cjs dist /tmp/shots "$PWD"
NODE_USE_ENV_PROXY=1 node app/e2e/sprechen.live.mjs <dist built for live> /tmp/shots speech.wav
NODE_USE_ENV_PROXY=1 node app/e2e/lesen.live.mjs <dist built for live> /tmp/shots
NODE_USE_ENV_PROXY=1 node app/e2e/exam.live.mjs <dist built for live> /tmp/shots speech.wav
NODE_USE_ENV_PROXY=1 node app/e2e/nav.live.mjs <dist built for live> /tmp/shots speech.wav
```

Goethe B2 shows no pictures; the stubbed scripts and `exam.live.mjs` fail on any picture request to the media host.
