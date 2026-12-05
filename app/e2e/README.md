# Browser tests (Playwright)

Run against a built site (`npm run build` + `scripts/app-assemble.sh`), served
on http://localhost:8080 by the scripts themselves.

| Script | Backend | Needs |
| --- | --- | --- |
| `auth.e2e.cjs` | stubbed Supabase + Turnstile | app built with `SUPABASE_URL=https://stub.supabase.test` and Turnstile test key `1x00000000000000000000AA` |
| `lesen.e2e.cjs` | stubbed Supabase, web-submit scoring from `supabase/functions/web-submit/scoring.js` | same build; `content-out/` from `scripts/content/convert.mjs` (local only, never committed) |
| `hoeren.e2e.cjs` | stubbed Supabase and media (1 s test recordings), web-submit scoring from `scoring.js` | same build plus `--dart-define=TEST_TIME_SCALE=0.05` (reading, pause and check times × 0.05); `content-out/` Hören files |
| `schreiben.e2e.cjs` | stubbed Supabase; evaluation by the real grading code (`web-evaluate/grader.js`) with a fake model | same build; `content-out/` Schreiben files |
| `sprechen.e2e.cjs` | stubbed Supabase and media; web-partner/web-transcribe/web-tts/web-submit stubs using the real `web-partner/partner.js`, `_shared/sprechen.js` and `web-evaluate/sprechen_grader.js` with fake models; Chromium's fake microphone | same build plus `--dart-define=TEST_TIME_SCALE=0.05`; `content-out/` Sprechen files |
| `sprechen.live.mjs` | the live project (real OpenAI) | app built with the live URL and publishable key; a German speech WAV (48 kHz, 16 bit) for the fake microphone; Management API access; creates a throw-away tester with an 'all' grant and removes it |
| `lesen.live.mjs` | the live project | app built with the live URL and publishable key; Management API access (network proxy); creates a throw-away tester and removes it |

```sh
node app/e2e/auth.e2e.cjs dist /tmp/shots
node app/e2e/lesen.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/hoeren.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/schreiben.e2e.cjs dist /tmp/shots "$PWD"
node app/e2e/sprechen.e2e.cjs dist /tmp/shots "$PWD"
NODE_USE_ENV_PROXY=1 node app/e2e/sprechen.live.mjs <dist built for live> /tmp/shots speech.wav
NODE_USE_ENV_PROXY=1 node app/e2e/lesen.live.mjs <dist built for live> /tmp/shots
```
