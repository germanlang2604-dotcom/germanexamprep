/// Every route of the app. Each one needs a copy of index.html in the
/// deployed site: keep web-routes.txt in step (test/routes_test.dart).
class Routes {
  const Routes._();
  static const home = '/';
  static const signup = '/signup';
  static const login = '/login';
  static const verify = '/verify';
  static const reset = '/reset';
  static const resetUpdate = '/reset/update';
  static const confirm = '/auth/confirm';
  static const pricing = '/pricing';
  static const telc = '/telc';
  static const goethe = '/goethe';

  static const all = [home, signup, login, verify, reset, resetUpdate, confirm, pricing];

  /// Exam list or coming-soon page of a level: /goethe/b2, /telc/c1.
  static String level(String provider, String level) => '/$provider/$level';
  static final levelPattern = RegExp(r'^/(telc|goethe)(/(b2|c1))?$');

  /// /exam/goethe/b2/1/lesen[/intro|/result]
  static String exam(ExamRef r) => '/exam/${r.provider}/${r.level}/${r.exam}/${r.module}';
  static String examIntro(ExamRef r) => '${exam(r)}/intro';
  static String examResult(ExamRef r, {String? attemptId}) =>
      '${exam(r)}/result${attemptId == null ? '' : '?attempt=$attemptId'}';

  static final examPattern = RegExp(r'^/exam/([a-z]+)/([abc][12])/(\d{1,2})/([a-z]+)(/intro|/result)?$');

  static bool needsSession(String location) =>
      location == home || location == pricing || location.startsWith('/exam/') || levelPattern.hasMatch(location);
}

/// Identifies one module: provider + level + exam number + module.
class ExamRef {
  const ExamRef(this.provider, this.level, this.exam, this.module);
  final String provider;
  final String level;
  final int exam;
  final String module;

  @override
  bool operator ==(Object other) =>
      other is ExamRef && other.provider == provider && other.level == level && other.exam == exam && other.module == module;
  @override
  int get hashCode => Object.hash(provider, level, exam, module);
  @override
  String toString() => '$provider/$level/$exam/$module';
}

/// Only same-app paths are followed after login (no open redirects).
String? safeFrom(String? from) =>
    from != null && from.startsWith('/') && !from.startsWith('//') && !from.contains('://') ? from : null;

/// Where a visitor at [location] should be sent instead, or null to stay.
/// [fullLocation] (path + query) is passed on so login can return there.
String? authRedirect({
  required String location,
  required bool signedIn,
  required bool emailConfirmed,
  required bool inPasswordRecovery,
  String? fullLocation,
}) {
  final confirmed = emailConfirmed;
  if (Routes.needsSession(location)) {
    if (!signedIn) {
      final from = fullLocation ?? location;
      return from == Routes.home ? Routes.login : '${Routes.login}?from=${Uri.encodeComponent(from)}';
    }
    if (!confirmed) return Routes.verify;
    if (inPasswordRecovery) return Routes.resetUpdate;
    return null;
  }
  switch (location) {
    case Routes.login:
    case Routes.signup:
    case Routes.reset:
    case Routes.verify:
      if (!(signedIn && confirmed && !inPasswordRecovery)) return null;
      final query = fullLocation == null ? null : Uri.tryParse(fullLocation)?.queryParameters['from'];
      return safeFrom(query) ?? Routes.home;
    default:
      // /reset/update and /auth/confirm manage their own state.
      return null;
  }
}
