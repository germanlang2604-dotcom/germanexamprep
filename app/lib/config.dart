/// Build-time configuration, passed with `--dart-define`.
///
/// None of these values is secret (they end up in the shipped JavaScript),
/// but they are kept out of the public repository and come from GitHub
/// Actions secrets at deploy time.
class AppConfig {
  const AppConfig._();

  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');

  /// A publishable key (`sb_publishable_...`) or the legacy anon key.
  static const supabaseKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

  /// Cloudflare Turnstile site key. Empty disables the widget (local
  /// development only; the deploy workflow refuses to build without it).
  static const turnstileSiteKey = String.fromEnvironment('TURNSTILE_SITE_KEY');

  static bool get isConfigured =>
      supabaseUrl.isNotEmpty && supabaseKey.isNotEmpty;

  static bool get turnstileEnabled => turnstileSiteKey.isNotEmpty;

  /// Path the app is served under; matches `--base-href`.
  static const basePath = '/app/';

  /// The marketing site's home page (same origin).
  static const siteHome = '/';

  /// Terms and Privacy pages come in phase 8; until then they point home.
  static const termsUrl = '/';
  static const privacyUrl = '/';

  static const minPasswordLength = 8;

  /// Paddle Billing (web subscriptions). The client-side token and price ids
  /// are public (they are used by Paddle.js in the browser). Defaults: the
  /// sandbox; the launch build passes the live values with --dart-define.
  static const paddleEnv = String.fromEnvironment('PADDLE_ENV', defaultValue: 'sandbox');
  static const paddleClientToken = String.fromEnvironment('PADDLE_CLIENT_TOKEN', defaultValue: 'test_7b7ea9ff1e0017cf40ec64381f1');
  static const paddlePriceWeekly = String.fromEnvironment('PADDLE_PRICE_WEEKLY', defaultValue: 'pri_01m9bacggqttx5bmqshzcdta14');
  static const paddlePriceMonthly = String.fromEnvironment('PADDLE_PRICE_MONTHLY', defaultValue: 'pri_01m9bacgspqygefekpn7tyvgvz');

  /// Scales the Hören reading, pause and check times. Only test builds set
  /// it (e.g. 0.05); the deploy build leaves it at 1 (official times).
  static final testTimeScale = double.tryParse(const String.fromEnvironment('TEST_TIME_SCALE')) ?? 1.0;

  /// Store links of the mobile app (same as src/data/site.ts STORE).
  static const appStoreUrl = 'https://apps.apple.com/app/id6777960267';
  static const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.germanexamsimulator.examapp';
}
