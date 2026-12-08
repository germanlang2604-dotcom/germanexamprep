// End-to-end check of the B2 app against a stubbed Supabase + Turnstile.
// Usage: node e2e.js <dist dir> <screenshot dir>
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');

const DIST = process.argv[2];
const SHOTS = process.argv[3];
const BASE = 'http://localhost:8080';
const PASSWORD = 'correct-horse-9';

const users = {
  'tester@example.com': { confirmed: true, tester: true },
  'catalog@example.com': { confirmed: true, tester: true },
  'reader@example.com': { confirmed: true, tester: false },
  'unverified@example.com': { confirmed: false },
  'taken@example.com': { confirmed: true },
};
const calls = [];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function user(email) {
  const u = users[email] || {};
  return {
    id: 'u-' + Buffer.from(email).toString('hex').slice(0, 12), aud: 'authenticated', role: 'authenticated',
    email, email_confirmed_at: u.confirmed ? '2026-12-01T00:00:00Z' : null,
    created_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {},
    identities: [{ id: 'i1', user_id: 'x', identity_id: 'i1', provider: 'email', identity_data: { email }, created_at: '2026-12-01T00:00:00Z', last_sign_in_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }],
  };
}
function session(email) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user(email).id, email, exp, role: 'authenticated' })}.sig`,
    token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r-' + email, user: user(email),
  };
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const authErr = (route, code, msg) => json(route, 400, { code: 400, error_code: code, msg });

async function supabase(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const url = new URL(req.url());
  const body = req.postDataJSON?.() ?? null;
  calls.push({ path: url.pathname + url.search, body });
  switch (url.pathname) {
    case '/auth/v1/signup': {
      if (users[body.email]) return json(route, 200, { ...user(body.email), identities: [] });
      users[body.email] = { confirmed: false };
      return json(route, 200, user(body.email));
    }
    case '/auth/v1/token': {
      const u = users[body.email];
      if (!u || body.password !== PASSWORD) return authErr(route, 'invalid_credentials', 'Invalid login credentials');
      if (!u.confirmed) return authErr(route, 'email_not_confirmed', 'Email not confirmed');
      return json(route, 200, session(body.email));
    }
    case '/auth/v1/resend':
    case '/auth/v1/recover':
      return json(route, 200, {});
    case '/auth/v1/verify':
      return body.token_hash === 'good' ? json(route, 200, session('tester@example.com'))
        : json(route, 403, { code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' });
    case '/auth/v1/logout':
      return route.fulfill({ status: 204, headers: cors });
    case '/rest/v1/rpc/web_catalog': {
      const token = (req.headers()['authorization'] || '').replace('Bearer ', '');
      const email = JSON.parse(Buffer.from(token.split('.')[1] || 'e30', 'base64url')).email;
      if (email !== 'catalog@example.com') return json(route, 200, []);
      const row = (n, m, free, locked) => ({ provider: 'goethe', level: 'b2', exam_number: n, module: m, is_free: free, locked, published: true });
      return json(route, 200, [row(1, 'lesen', true, false), row(1, 'hoeren', true, false), row(1, 'schreiben', false, true),
        row(1, 'sprechen', false, true), row(2, 'lesen', false, true)]);
    }
    case '/rest/v1/rpc/web_my_access': {
      const token = (req.headers()['authorization'] || '').replace('Bearer ', '');
      const email = JSON.parse(Buffer.from(token.split('.')[1] || 'e30', 'base64url')).email;
      const u = users[email];
      if (!u) return json(route, 401, { message: 'not authenticated' });
      return json(route, 200, { launched: false, tester: !!u.tester, email_confirmed: true, allowed: !!u.tester });
    }
  }
  return json(route, 404, { msg: 'stub: not found ' + url.pathname });
}

// Stand-in for challenges.cloudflare.com/turnstile/v0/api.js: renders a box
// and hands out a token, like the real widget's test site key does.
const fakeTurnstile = `window.turnstile = {
  n: 0,
  render(el, o) {
    const id = 'w' + (++this.n);
    el.innerHTML = '<div style="height:63px;border:1px solid #d9d9d9;border-radius:4px;background:#fafafa;display:flex;align-items:center;gap:10px;padding:0 14px;font:14px system-ui;color:#232323"><span style="color:#1a7f37;font-size:20px">✔</span>Success!<span style="margin-left:auto;font-size:11px;color:#666">CLOUDFLARE · test widget</span></div>';
    setTimeout(() => o.callback('turnstile-token-' + this.n), 1200);
    return id;
  },
  reset() {}, remove() {},
};`;

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('https://stub.supabase.test/**', supabase);
  await page.route('https://challenges.cloudflare.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/javascript', body: fakeTurnstile }));
  return page;
}

async function open(page, path) {
  const res = await page.goto(BASE + path);
  await page.waitForSelector('flt-glass-pane, flutter-view', { state: 'attached' });
  // Turn on Flutter's semantics tree so fields and buttons are addressable.
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
  await page.waitForTimeout(500);
  return res;
}
const field = (page, name) => page.getByRole('textbox', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function type(page, name, value) { await field(page, name).click(); await page.keyboard.type(value); }
async function shot(page, name) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/${name}.png` }); }
async function waitUrl(page, path) { await page.waitForURL(BASE + path, { timeout: 8000 }); }
async function seeText(page, text) { await page.getByText(text, { exact: false }).first().waitFor({ timeout: 8000 }); }

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name + ' — ' + e.message.split('\n')[0]]); }
}

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', DIST], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();

  await step('deep links serve the app (200), incl. without trailing slash', async () => {
    for (const p of ['/app/', '/app/login/', '/app/signup/', '/app/verify/', '/app/reset/', '/app/reset/update/', '/app/auth/confirm/', '/app/login']) {
      const r = await fetch(BASE + p, { redirect: 'follow' });
      assert.equal(r.status, 200, p);
      assert.match(await r.text(), /<base href="\/app\/">/);
    }
  });

  let page = await newPage(browser);
  await step('signed-out visitor at /app/ is sent to /app/login', async () => {
    await open(page, '/app/');
    await waitUrl(page, '/app/login');
    await seeText(page, 'Log in');
    await shot(page, '01-login');
  });

  await step('sign-up form validates every field', async () => {
    await open(page, '/app/signup/');
    await shot(page, '02-signup');
    await type(page, 'Email', 'not-an-email');
    await type(page, 'Password', 'short');
    await type(page, 'Repeat password', 'other');
    await button(page, 'Create account').click();
    await seeText(page, 'Enter a valid email address.');
    await seeText(page, 'Use at least 8 characters.');
    await seeText(page, "The passwords don't match.");
    await seeText(page, 'Please accept the Terms of Service');
    await shot(page, '03-signup-validation');
  });

  await step('sign-up sends the Turnstile token and opens "Verify your email"', async () => {
    await open(page, '/app/signup/');
    await type(page, 'Email', 'new@example.com');
    await type(page, 'Password', PASSWORD);
    await type(page, 'Repeat password', PASSWORD);
    await page.getByRole('checkbox').click();
    await page.waitForTimeout(400);
    await button(page, 'Create account').click();
    await waitUrl(page, '/app/verify');
    await seeText(page, 'We sent a link to new@example.com');
    const c = calls.filter((x) => x.path.startsWith('/auth/v1/signup')).pop();
    assert.ok(c.body.gotrue_meta_security.captcha_token.startsWith('turnstile-token-'), 'captcha token sent');
    assert.ok(c.path.includes('redirect_to=http%3A%2F%2Flocalhost%3A8080%2Fapp%2F'), 'redirect to /app/: ' + c.path);
    await shot(page, '04-verify-after-signup');
  });

  await step('sign-up with a registered email explains what to do', async () => {
    await open(page, '/app/signup/');
    await type(page, 'Email', 'taken@example.com');
    await type(page, 'Password', PASSWORD);
    await type(page, 'Repeat password', PASSWORD);
    await page.getByRole('checkbox').click();
    await page.waitForTimeout(400);
    await button(page, 'Create account').click();
    await seeText(page, 'An account with this email already exists');
    await shot(page, '05-signup-already-registered');
  });

  await step('wrong password shows "Incorrect email or password."', async () => {
    await open(page, '/app/login/');
    await type(page, 'Email', 'reader@example.com');
    await type(page, 'Password', 'wrong-password');
    await page.waitForTimeout(400);
    await button(page, 'Log in').click();
    await seeText(page, 'Incorrect email or password.');
    await shot(page, '06-login-wrong-password');
  });

  await step('unverified account cannot log in; verify screen resends the email', async () => {
    await open(page, '/app/login/');
    await type(page, 'Email', 'unverified@example.com');
    await type(page, 'Password', PASSWORD);
    await page.waitForTimeout(400);
    await button(page, 'Log in').click();
    await waitUrl(page, '/app/verify');
    // Pressed before the Turnstile check has finished: the form waits for it.
    await button(page, 'Resend verification email').click();
    await seeText(page, 'We sent a new verification email to unverified@example.com');
    const c = calls.filter((x) => x.path.startsWith('/auth/v1/resend')).pop();
    assert.equal(c.body.type, 'signup');
    assert.equal(c.body.email, 'unverified@example.com');
    await shot(page, '07-verify-resent');
    // Panel stays closed.
    await open(page, '/app/');
    await waitUrl(page, '/app/login');
  });

  await step('verified non-tester sees "Coming soon"', async () => {
    await open(page, '/app/login/');
    await type(page, 'Email', 'reader@example.com');
    await type(page, 'Password', PASSWORD);
    await page.waitForTimeout(400);
    await button(page, 'Log in').click();
    await waitUrl(page, '/app/');
    await seeText(page, 'Coming soon');
    await shot(page, '08-coming-soon');
  });

  await step('session survives a reload; sign out returns to login', async () => {
    await page.reload();
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
    await seeText(page, 'Coming soon');
    await button(page, 'Sign out').click();
    await waitUrl(page, '/app/login');
  });

  await step('tester sees the format home with email and sign-out; no exams yet', async () => {
    await open(page, '/app/login/');
    await type(page, 'Email', 'tester@example.com');
    await type(page, 'Password', PASSWORD);
    await page.waitForTimeout(400);
    await button(page, 'Log in').click();
    await waitUrl(page, '/app/');
    await seeText(page, 'CHOOSE YOUR FORMAT');
    await seeText(page, 'tester@example.com');
    await shot(page, '09-home');
    await open(page, '/app/goethe/b2');
    await seeText(page, 'Exam 1: Coming Soon');
    await open(page, '/app/');
    await button(page, 'Sign out').click();
    await waitUrl(page, '/app/login');
  });

  await step('exam cards come from web_catalog()', async () => {
    await open(page, '/app/login/');
    await type(page, 'Email', 'catalog@example.com');
    await type(page, 'Password', PASSWORD);
    await page.waitForTimeout(400);
    await button(page, 'Log in').click();
    await waitUrl(page, '/app/');
    await open(page, '/app/goethe/b2');
    // No web access: the paywall opens at once (as in the mobile app).
    await seeText(page, 'Unlock Premium Access');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('flt-semantics-placeholder')?.click());
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Exam 1: Access Granted', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Exam 2: Premium Only', exact: true }).waitFor();
    await seeText(page, 'Exam 3: Coming Soon');
    await shot(page, '09b-exam-list');
    await open(page, '/app/');
    await button(page, 'Sign out').click();
    await waitUrl(page, '/app/login');
  });

  await step('password reset request answers without revealing accounts', async () => {
    await open(page, '/app/reset/');
    await shot(page, '10-reset-request');
    await type(page, 'Email', 'someone@example.com');
    await page.waitForTimeout(400);
    await button(page, 'Send reset link').click();
    await seeText(page, 'If an account exists for someone@example.com');
    const c = calls.filter((x) => x.path.startsWith('/auth/v1/recover')).pop();
    assert.ok(c.path.includes('redirect_to=http%3A%2F%2Flocalhost%3A8080%2Fapp%2Freset%2Fupdate'), c.path);
    await shot(page, '11-reset-sent');
  });

  await step('reset/update without a link session explains the link is invalid', async () => {
    await open(page, '/app/reset/update/');
    await seeText(page, 'Link not valid');
  });

  await step('recovery link: confirm page → new password form', async () => {
    await open(page, '/app/auth/confirm/?token_hash=good&type=recovery');
    await shot(page, '12-confirm-recovery');
    await button(page, 'Continue').click();
    await waitUrl(page, '/app/reset/update');
    await seeText(page, 'Choose a new password');
    await shot(page, '13-new-password');
    await button(page, 'Sign out').isVisible().catch(() => {});
  });

  page = await newPage(browser);
  await step('email link with token_hash confirms and opens the app', async () => {
    await open(page, '/app/auth/confirm/?token_hash=good&type=email');
    await seeText(page, 'Confirm your email');
    await shot(page, '14-confirm-email');
    await button(page, 'Confirm my email').click();
    await waitUrl(page, '/app/');
    await seeText(page, 'tester@example.com');
  });

  page = await newPage(browser);
  await step('expired link shows a clear error', async () => {
    await open(page, '/app/auth/confirm/?token_hash=old&type=email');
    await button(page, 'Confirm my email').click();
    await seeText(page, 'This link has expired or was already used');
    await shot(page, '15-confirm-expired');
  });

  await step('Supabase error in the URL fragment is shown on login', async () => {
    await open(page, '/app/login/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
    await seeText(page, 'This link has expired or was already used');
  });

  await step('unknown route shows "Page not found"', async () => {
    await open(page, '/app/login/');
    await page.evaluate(() => { history.pushState({}, '', '/app/nope'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); });
    await seeText(page, 'Page not found');
  });

  const phone = await newPage(browser, { ...devices['iPhone 13'] });
  await step('phone layout', async () => {
    await open(phone, '/app/signup/');
    await seeText(phone, 'Create your account');
    await phone.waitForTimeout(500);
    await phone.screenshot({ path: `${SHOTS}/16-signup-phone.png`, fullPage: false });
  });

  await browser.close();
  srv.kill();
  for (const [s, n] of results) console.log(s, n);
  console.log(results.filter((r) => r[0] === 'PASS').length + '/' + results.length + ' passed');
  process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
})();
