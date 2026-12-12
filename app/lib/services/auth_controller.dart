import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_run.dart';
import '../web/browser.dart';
import 'auth_errors.dart';
import 'track.dart' as funnel;

/// Whether the signed-in user may use the panel (the app's launch gate).
enum AccessStatus { unknown, loading, allowed, comingSoon, error }

enum SignUpOutcome { verifyEmail, signedIn }

enum LinkType { signup, recovery }

/// Single source of truth for the session and the launch gate. The router
/// listens to it.
class AuthController extends ChangeNotifier {
  AuthController(this._client, {this.initialLinkError}) {
    _sub = _client.auth.onAuthStateChange.listen(
      (state) => _onAuthChange(state.event),
      onError: (_) {},
    );
    if (isSignedIn && isEmailConfirmed) unawaited(refreshAccess());
    funnel.trackAppOpen(_client);
  }

  /// Funnel measurement (see services/track.dart); never blocks.
  void track(String event, [Map<String, Object> props = const {}]) => funnel.track(_client, event, props);

  final SupabaseClient _client;

  /// Exam data (modules, attempts, submit) for the signed-in user.
  late final ExamRepository exams = ExamRepository(_client);

  /// The exam being taken in this tab (see exams/exam_run.dart).
  ExamRun? run;
  late final StreamSubscription<AuthState> _sub;

  /// Error from a failed email link, shown once on the page it lands on.
  String? initialLinkError;

  /// Email address waiting for verification; set after sign-up or after a
  /// login attempt on an unverified account.
  String? pendingEmail;

  AccessStatus access = AccessStatus.unknown;

  /// On the pre-launch tester list (web_testers). Testers may skip Hören
  /// recordings that are not uploaded yet.
  bool isTester = false;

  /// True while the user arrived from a password reset link.
  bool inPasswordRecovery = false;

  Session? get session => _client.auth.currentSession;
  User? get user => _client.auth.currentUser;
  bool get isSignedIn => session != null;
  bool get isEmailConfirmed => user?.emailConfirmedAt != null;
  String? get email => user?.email;

  String? takeInitialLinkError() {
    final e = initialLinkError;
    initialLinkError = null;
    return e;
  }

  void _onAuthChange(AuthChangeEvent event) {
    switch (event) {
      case AuthChangeEvent.passwordRecovery:
        inPasswordRecovery = true;
      case AuthChangeEvent.signedOut:
        access = AccessStatus.unknown;
        inPasswordRecovery = false;
      case AuthChangeEvent.signedIn:
      case AuthChangeEvent.userUpdated:
      case AuthChangeEvent.initialSession:
        if (isSignedIn && isEmailConfirmed && access == AccessStatus.unknown) {
          unawaited(refreshAccess());
        }
      default:
        break;
    }
    notifyListeners();
  }

  /// Asks the database whether this user may enter (`web_my_access`).
  /// Anything other than an explicit "allowed" keeps the panel closed.
  Future<void> refreshAccess() async {
    access = AccessStatus.loading;
    notifyListeners();
    try {
      final res = await _client.rpc<dynamic>('web_my_access');
      final allowed = res is Map && res['allowed'] == true;
      isTester = res is Map && res['tester'] == true;
      access = allowed ? AccessStatus.allowed : AccessStatus.comingSoon;
    } catch (_) {
      access = AccessStatus.error;
    }
    notifyListeners();
  }

  /// Published modules the user can see, with free/locked flags
  /// (`web_catalog()`); never their content.
  Future<List<CatalogEntry>> loadCatalog() async {
    final rows = await _client.rpc<List<dynamic>>('web_catalog');
    return [
      for (final r in rows) CatalogEntry.fromJson(Map<String, dynamic>.from(r as Map)),
    ];
  }

  Future<SignUpOutcome> signUp({
    required String email,
    required String password,
    String? captchaToken,
  }) async {
    final res = await _client.auth.signUp(
      email: email,
      password: password,
      emailRedirectTo: appUrl('/'),
      captchaToken: captchaToken,
    );
    // With "Confirm email" on, Supabase does not reveal that an address is
    // taken: it answers with a user that has no identities.
    final identities = res.user?.identities;
    if (res.user != null && identities != null && identities.isEmpty) {
      throw const AuthException(alreadyRegistered, code: 'user_already_exists');
    }
    pendingEmail = email;
    track('signup');
    if (res.session != null && isEmailConfirmed) return SignUpOutcome.signedIn;
    return SignUpOutcome.verifyEmail;
  }

  /// Throws [AuthException] with code `email_not_confirmed` for unverified
  /// accounts; [pendingEmail] is set so the verify page can resend.
  Future<void> signIn({
    required String email,
    required String password,
    String? captchaToken,
  }) async {
    try {
      await _client.auth.signInWithPassword(
        email: email,
        password: password,
        captchaToken: captchaToken,
      );
    } on AuthException catch (e) {
      if (isEmailNotConfirmed(e)) pendingEmail = email;
      rethrow;
    }
  }

  Future<void> resendVerification({
    required String email,
    String? captchaToken,
  }) async {
    await _client.auth.resend(
      type: OtpType.signup,
      email: email,
      emailRedirectTo: appUrl('/'),
      captchaToken: captchaToken,
    );
  }

  Future<void> requestPasswordReset({
    required String email,
    String? captchaToken,
  }) async {
    await _client.auth.resetPasswordForEmail(
      email,
      redirectTo: appUrl('/reset/update'),
      captchaToken: captchaToken,
    );
  }

  /// Confirms an email link built from `{{ .TokenHash }}` (see
  /// supabase/email-templates). Works in any browser, unlike a PKCE code.
  Future<void> verifyLink({
    required String tokenHash,
    required LinkType type,
  }) async {
    await _client.auth.verifyOTP(
      tokenHash: tokenHash,
      type: type == LinkType.recovery ? OtpType.recovery : OtpType.email,
    );
    if (type == LinkType.recovery) inPasswordRecovery = true;
    notifyListeners();
  }

  Future<void> updatePassword(String password) async {
    await _client.auth.updateUser(UserAttributes(password: password));
    inPasswordRecovery = false;
    notifyListeners();
  }

  Future<void> signOut() async {
    try {
      await _client.auth.signOut();
    } catch (_) {
      // Local session is cleared even if the server call fails.
    }
    pendingEmail = null;
    run = null;
    access = AccessStatus.unknown;
    notifyListeners();
  }

  @override
  void dispose() {
    _sub.cancel();
    super.dispose();
  }
}
