import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../routes.dart';
import '../services/auth_controller.dart';
import '../theme.dart';
import 'app_scope.dart';
import 'form_bits.dart';
import 'shell.dart';

/// Shows [child] only to users past the launch gate; others see
/// "Coming soon" (or a spinner / retry while access is being checked).
class AccessGate extends StatelessWidget {
  const AccessGate({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    return switch (auth.access) {
      AccessStatus.allowed => child,
      AccessStatus.comingSoon => const ComingSoon(),
      AccessStatus.error => AccessError(onRetry: auth.refreshAccess),
      AccessStatus.unknown || AccessStatus.loading => const Padding(
          padding: EdgeInsets.only(top: 80),
          child: Center(child: CircularProgressIndicator(color: C.amber)),
        ),
    };
  }
}

/// Page frame for signed-in pages: site nav with email + sign out, gated body.
class GatedShell extends StatelessWidget {
  const GatedShell({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) =>
      Shell(actions: const AccountActions(), child: AccessGate(child: child));
}

class AccountActions extends StatelessWidget {
  const AccountActions({super.key});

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

class ComingSoon extends StatelessWidget {
  const ComingSoon({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    return CenteredCard(
      maxWidth: 560,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Eyebrow('Exam simulator'),
          const SizedBox(height: 22),
          Semantics(header: true, child: Text('Coming soon', style: headline(40))),
          const SizedBox(height: 14),
          Text(
            "We're putting the finishing touches on the exam simulator. "
            "Your account is ready${auth.email != null ? ' (${auth.email})' : ''}: "
            'as soon as it opens, you can start here.',
            style: bodyText,
          ),
        ],
      ),
    );
  }
}

class AccessError extends StatelessWidget {
  const AccessError({super.key, required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => CenteredCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const CardHeader(title: "Couldn't load your account", subtitle: 'Check your connection and try again.'),
            PillButton(label: 'Try again', onPressed: onRetry),
          ],
        ),
      );
}

/// For the mobile-style pages (own full-screen layout): shows [child] to
/// users past the launch gate, the site's gate screens to everyone else.
class MobileGate extends StatelessWidget {
  const MobileGate({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    if (auth.access == AccessStatus.allowed) return child;
    return const GatedShell(child: SizedBox.shrink());
  }
}
