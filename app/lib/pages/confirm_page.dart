import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../router.dart';
import '../services/auth_controller.dart';
import '../services/auth_errors.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';

/// Landing page of the links in our email templates:
/// `/app/auth/confirm/?token_hash=...&type=email|recovery`.
///
/// The token is used only when the user presses the button, so mail
/// scanners that open links in advance cannot use it up.
class ConfirmPage extends StatefulWidget {
  const ConfirmPage({super.key, this.tokenHash, this.type});
  final String? tokenHash;
  final String? type;

  @override
  State<ConfirmPage> createState() => _ConfirmPageState();
}

class _ConfirmPageState extends State<ConfirmPage> {
  bool _busy = false;
  String? _error;

  LinkType? get _type => switch (widget.type) {
        'signup' || 'email' => LinkType.signup,
        'recovery' => LinkType.recovery,
        _ => null,
      };

  Future<void> _confirm() async {
    final type = _type!;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AppScope.read(context).verifyLink(tokenHash: widget.tokenHash!, type: type);
      if (!mounted) return;
      context.go(type == LinkType.recovery ? Routes.resetUpdate : Routes.home);
    } catch (e) {
      if (mounted) setState(() => _error = friendlyAuthError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final type = _type;
    final valid = type != null && (widget.tokenHash ?? '').isNotEmpty;
    final recovery = type == LinkType.recovery;
    return Shell(
      child: CenteredCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Icon(
              valid ? Icons.verified_outlined : Icons.link_off_rounded,
              size: 44,
              color: valid ? C.pass : C.red,
            ),
            const SizedBox(height: 18),
            if (!valid) ...[
              const CardHeader(
                title: 'Link not valid',
                subtitle: 'This link is incomplete. Open it again from the email, '
                    'or request a new one.',
              ),
              PillButton(label: 'Go to log in', onPressed: () => context.go(Routes.login)),
            ] else ...[
              CardHeader(
                title: recovery ? 'Reset your password' : 'Confirm your email',
                subtitle: recovery
                    ? 'Continue to choose a new password for your account.'
                    : 'One click and your account is ready.',
              ),
              if (_error != null) ...[
                FormBanner(
                  _error!,
                  action: TextButton(
                    onPressed: () => context.go(recovery ? Routes.reset : Routes.verify),
                    child: Text(recovery ? 'Request a new link' : 'Send a new verification email'),
                  ),
                ),
                const SizedBox(height: 20),
              ],
              PillButton(
                label: recovery ? 'Continue' : 'Confirm my email',
                busy: _busy,
                onPressed: _confirm,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
