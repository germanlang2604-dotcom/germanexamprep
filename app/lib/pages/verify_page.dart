import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../router.dart';
import '../services/auth_errors.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';
import '../widgets/turnstile.dart';

/// "Check your inbox": shown after sign-up and when an unverified account
/// tries to log in. Lets the user send the verification email again.
class VerifyPage extends StatefulWidget {
  const VerifyPage({super.key});

  @override
  State<VerifyPage> createState() => _VerifyPageState();
}

class _VerifyPageState extends State<VerifyPage> {
  static const _cooldownSeconds = 60;

  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _captcha = TurnstileController();
  bool _busy = false;
  String? _error;
  String? _info;
  int _cooldown = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    final auth = AppScope.read(context);
    _email.text = auth.pendingEmail ?? auth.email ?? '';
  }

  @override
  void dispose() {
    _timer?.cancel();
    _email.dispose();
    _captcha.dispose();
    super.dispose();
  }

  void _startCooldown() {
    _cooldown = _cooldownSeconds;
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return t.cancel();
      setState(() => _cooldown--);
      if (_cooldown <= 0) t.cancel();
    });
  }

  Future<void> _resend() async {
    setState(() {
      _error = null;
      _info = null;
    });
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
    final auth = AppScope.read(context);
    try {
      await auth.resendVerification(
        email: _email.text.trim(),
        captchaToken: captchaToken,
      );
      auth.pendingEmail = _email.text.trim();
      if (!mounted) return;
      setState(() => _info = 'We sent a new verification email to ${_email.text.trim()}.');
      _startCooldown();
    } catch (e) {
      if (mounted) setState(() => _error = friendlyAuthError(e));
    } finally {
      _captcha.reset();
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final known = auth.pendingEmail;
    return Shell(
      child: CenteredCard(
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(Icons.mark_email_unread_outlined, size: 44, color: C.amber),
              const SizedBox(height: 18),
              CardHeader(
                title: 'Verify your email',
                subtitle: known != null
                    ? 'We sent a link to $known. Open it to activate your account, then log in. '
                        'If it isn\'t in your inbox, check your spam folder.'
                    : 'Your account needs a verified email address. Open the link we sent you, '
                        'or send a new one below.',
              ),
              if (_info != null) ...[
                FormBanner(_info!, kind: BannerKind.success),
                const SizedBox(height: 20),
              ],
              if (_error != null) ...[
                FormBanner(_error!),
                const SizedBox(height: 20),
              ],
              EmailField(controller: _email),
              const SizedBox(height: 18),
              TurnstileBox(controller: _captcha),
              const SizedBox(height: 18),
              PillButton(
                label: _cooldown > 0
                    ? 'Resend verification email (${_cooldown}s)'
                    : 'Resend verification email',
                busy: _busy,
                outlined: true,
                onPressed: _cooldown > 0 ? null : _resend,
              ),
              const SizedBox(height: 12),
              PillButton(
                label: 'Back to log in',
                onPressed: () async {
                  if (auth.isSignedIn) await auth.signOut();
                  if (context.mounted) context.go(Routes.login);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
