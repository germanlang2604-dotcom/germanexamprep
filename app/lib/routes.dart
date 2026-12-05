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

  static const all = [home, signup, login, verify, reset, resetUpdate, confirm];
}

/// Where a visitor at [location] should be sent instead, or null to stay.
String? authRedirect({
  required String location,
  required bool signedIn,
  required bool emailConfirmed,
  required bool inPasswordRecovery,
}) {
  final confirmed = emailConfirmed;
  switch (location) {
    case Routes.home:
      if (!signedIn) return Routes.login;
      if (!confirmed) return Routes.verify;
      if (inPasswordRecovery) return Routes.resetUpdate;
      return null;
    case Routes.login:
    case Routes.signup:
    case Routes.reset:
    case Routes.verify:
      return signedIn && confirmed && !inPasswordRecovery
          ? Routes.home
          : null;
    default:
      // /reset/update and /auth/confirm manage their own state.
      return null;
  }
}

