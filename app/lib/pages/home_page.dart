import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';

/// The panel at /app/. Before launch only testers get past the gate;
/// everyone else sees "Coming soon".
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final Widget body = switch (auth.access) {
      AccessStatus.allowed => const _Panel(),
      AccessStatus.comingSoon => const _ComingSoon(),
      AccessStatus.error => _AccessError(onRetry: auth.refreshAccess),
      AccessStatus.unknown || AccessStatus.loading => const Padding(
          padding: EdgeInsets.only(top: 80),
          child: Center(child: CircularProgressIndicator(color: C.amber)),
        ),
    };
    return Shell(actions: const _Account(), child: body);
  }
}

class _Account extends StatelessWidget {
  const _Account();

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final wide = MediaQuery.sizeOf(context).width >= 640;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (wide && auth.email != null) ...[
          Text(auth.email!, style: const TextStyle(fontSize: 14, color: C.ink2)),
          const SizedBox(width: 16),
        ],
        SizedBox(
          height: 40,
          child: OutlinedButton(
            onPressed: () async {
              await auth.signOut();
              if (context.mounted) context.go(Routes.login);
            },
            style: OutlinedButton.styleFrom(
              foregroundColor: C.ink,
              side: const BorderSide(color: C.ink, width: 1.5),
              shape: const StadiumBorder(),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              textStyle: const TextStyle(fontFamily: sans, fontWeight: FontWeight.w700, fontSize: 14),
            ),
            child: const Text('Sign out'),
          ),
        ),
      ],
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel();

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final w = MediaQuery.sizeOf(context).width;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Eyebrow('Exam simulator'),
        const SizedBox(height: 18),
        Semantics(
          header: true,
          child: Text('Goethe-Zertifikat B2', style: headline(w < 600 ? 38 : 56)),
        ),
        const SizedBox(height: 14),
        if (auth.email != null)
          Text('Signed in as ${auth.email}', style: bodyText.copyWith(fontSize: 17)),
        const SizedBox(height: 40),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(28),
          decoration: BoxDecoration(
            color: C.sheet.withValues(alpha: .7),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: C.line),
          ),
          child: const Text(
            'Your exams will appear here.',
            style: TextStyle(fontSize: 16, color: C.muted),
          ),
        ),
      ],
    );
  }
}

class _ComingSoon extends StatelessWidget {
  const _ComingSoon();

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    return CenteredCard(
      maxWidth: 560,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              gradient: C.goetheGradient,
              borderRadius: BorderRadius.circular(99),
            ),
            child: const Text(
              'GOETHE-ZERTIFIKAT B2',
              style: TextStyle(color: C.paper2, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1.6),
            ),
          ),
          const SizedBox(height: 22),
          Semantics(header: true, child: Text('Coming soon', style: headline(40))),
          const SizedBox(height: 14),
          Text(
            "We're putting the finishing touches on the B2 exam simulator. "
            "Your account is ready${auth.email != null ? ' (${auth.email})' : ''}: "
            "as soon as it opens, you can start here.",
            style: bodyText,
          ),
        ],
      ),
    );
  }
}

class _AccessError extends StatelessWidget {
  const _AccessError({required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => CenteredCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const CardHeader(
              title: "Couldn't load your account",
              subtitle: 'Check your connection and try again.',
            ),
            PillButton(label: 'Try again', onPressed: onRetry),
          ],
        ),
      );
}
