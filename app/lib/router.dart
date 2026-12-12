import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'pages/confirm_page.dart';
import 'pages/countdown_page.dart';
import 'pages/exam_list_page.dart';
import 'pages/hoeren_page.dart';
import 'pages/schreiben_page.dart';
import 'pages/sprechen_page.dart';
import 'pages/lesen_page.dart';
import 'pages/levels_page.dart';
import 'pages/home_page.dart';
import 'pages/login_page.dart';
import 'pages/not_found_page.dart';
import 'pages/pricing_page.dart';
import 'pages/reset_request_page.dart';
import 'pages/reset_update_page.dart';
import 'pages/results_page.dart';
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
        fullLocation: state.uri.toString(),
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
        GoRoute(path: Routes.pricing, builder: (c, s) => const PricingPage()),
        GoRoute(path: Routes.telc, builder: (c, s) => const LevelsPage(format: 'telc')),
        GoRoute(path: Routes.goethe, builder: (c, s) => const LevelsPage(format: 'goethe')),
        for (final l in const ['b2', 'c1'])
          GoRoute(path: '/goethe/$l', builder: (c, s) => ExamListPage(provider: 'goethe', level: l)),
        // telc B2/C1: "coming soon" for everyone; testers (web_testers) see the
        // exam list before launch (tester preview: the modules are not published).
        for (final (p, l) in const [('telc', 'b2'), ('telc', 'c1')])
          GoRoute(
            path: '/$p/$l',
            // Rebuilt when the access check answers: opened directly (or
            // reloaded), the page is built before the tester flag is known.
            builder: (c, s) => ListenableBuilder(
              listenable: auth,
              builder: (c, _) =>
                  auth.isTester ? ExamListPage(provider: p, level: l) : ComingSoonLevelPage(provider: p, level: l),
            ),
          ),
        // Separate routes (not nested): a nested page would also build the
        // exam page underneath it.
        GoRoute(
          path: '/exam/:provider/:level/:n/:module',
          builder: (c, s) => _exam(
              s,
              (r) => switch (r.module) {
                    'hoeren' => HoerenPage(key: ValueKey('exam-$r'), ref: r),
                    'schreiben' => SchreibenPage(key: ValueKey('exam-$r'), ref: r),
                    'sprechen' => SprechenPage(key: ValueKey('exam-$r'), ref: r),
                    _ => LesenPage(key: ValueKey('exam-$r'), ref: r),
                  }),
        ),
        GoRoute(
          path: '/exam/:provider/:level/:n/:module/intro',
          builder: (c, s) => _exam(s, (r) => CountdownPage(key: ValueKey('intro-$r'), ref: r)),
        ),
        GoRoute(
          path: '/exam/:provider/:level/:n/:module/result',
          builder: (c, s) => _exam(s, (r) => ResultsPage(
                key: ValueKey('result-$r-${s.uri.queryParameters['attempt']}'),
                ref: r,
                attemptId: s.uri.queryParameters['attempt'],
              )),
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

/// Builds an exam page from the path, or "not found" for a malformed one.
Widget _exam(GoRouterState s, Widget Function(ExamRef) page) {
  final p = s.pathParameters;
  final n = int.tryParse(p['n'] ?? '');
  final ok = RegExp(r'^[a-z]+$').hasMatch(p['provider'] ?? '') &&
      RegExp(r'^[abc][12]$').hasMatch(p['level'] ?? '') &&
      n != null && n >= 1 && n <= 99 &&
      const ['lesen', 'hoeren', 'schreiben', 'sprechen'].contains(p['module']);
  return ok ? page(ExamRef(p['provider']!, p['level']!, n, p['module']!)) : const NotFoundPage();
}
