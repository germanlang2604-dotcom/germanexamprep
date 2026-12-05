import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../router.dart';
import '../services/auth_errors.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';
import '../widgets/turnstile.dart';

/// Step 1 of a password reset: ask for the email address.
class ResetRequestPage extends StatefulWidget {
  const ResetRequestPage({super.key});

  @override
  State<ResetRequestPage> createState() => _ResetRequestPageState();
}

class _ResetRequestPageState extends State<ResetRequestPage> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _captcha = TurnstileController();
  bool _busy = false;
  String? _error;
  String? _sentTo;

  @override
  void initState() {
    super.initState();
    _error = AppScope.read(context).takeInitialLinkError();
  }

  @override
  void dispose() {
    _email.dispose();
    _captcha.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final captchaToken = await _captcha.obtain();
    if (!mounted) return;
    if (AppConfig.turnstileEnabled && captchaToken == null) {
      setState(() {
        _busy = false;
        _error = 'Please complete the security check below.';
      });
      return;
    }
    try {
      await AppScope.read(context).requestPasswordReset(
        email: _email.text.trim(),
        captchaToken: captchaToken,
      );
      if (mounted) setState(() => _sentTo = _email.text.trim());
    } catch (e) {
      if (mounted) setState(() => _error = friendlyAuthError(e));
    } finally {
      _captcha.reset();
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_sentTo != null) {
      return Shell(
        child: CenteredCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              CardHeader(
                title: 'Check your inbox',
                // Same answer whether or not the address has an account.
                subtitle: 'If an account exists for $_sentTo, we sent it a link to choose a new '
                    'password. The link works once and expires after one hour.',
              ),
              PillButton(label: 'Back to log in', onPressed: () => context.go(Routes.login)),
            ],
          ),
        ),
      );
    }
    return Shell(
      child: CenteredCard(
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const CardHeader(
                title: 'Reset your password',
                subtitle: "Enter the email you signed up with and we'll send you a link to choose a new password.",
              ),
              if (_error != null) ...[
                FormBanner(_error!),
                const SizedBox(height: 20),
              ],
              EmailField(controller: _email, autofocus: true),
              const SizedBox(height: 18),
              TurnstileBox(controller: _captcha),
              const SizedBox(height: 18),
              PillButton(label: 'Send reset link', busy: _busy, onPressed: _submit),
              const SizedBox(height: 24),
              Center(
                child: LinkLine(
                  text: 'Remembered it?',
                  link: 'Log in',
                  onTap: () => context.go(Routes.login),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
