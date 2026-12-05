import 'package:go_router/go_router.dart';

import 'pages/confirm_page.dart';
import 'pages/home_page.dart';
import 'pages/login_page.dart';
import 'pages/not_found_page.dart';
import 'pages/reset_request_page.dart';
import 'pages/reset_update_page.dart';
import 'pages/signup_page.dart';
import 'pages/verify_page.dart';
import 'routes.dart';
import 'services/auth_controller.dart';

export 'routes.dart';

GoRouter buildRouter(AuthController auth) => GoRouter(
      refreshListenable: auth,
      redirect: (context, state) => authRedirect(
        location: state.matchedLocation,
        signedIn: auth.isSignedIn,
        emailConfirmed: auth.isEmailConfirmed,
        inPasswordRecovery: auth.inPasswordRecovery,
      ),
      errorBuilder: (context, state) => const NotFoundPage(),
      routes: [
        GoRoute(path: Routes.home, builder: (c, s) => const HomePage()),
        GoRoute(path: Routes.signup, builder: (c, s) => const SignupPage()),
        GoRoute(path: Routes.login, builder: (c, s) => const LoginPage()),
        GoRoute(path: Routes.verify, builder: (c, s) => const VerifyPage()),
        GoRoute(path: Routes.reset, builder: (c, s) => const ResetRequestPage()),
        GoRoute(
          path: Routes.resetUpdate,
          builder: (c, s) => const ResetUpdatePage(),
        ),
        GoRoute(
          path: Routes.confirm,
          builder: (c, s) => ConfirmPage(
            tokenHash: s.uri.queryParameters['token_hash'],
            type: s.uri.queryParameters['type'],
          ),
        ),
      ],
    );
