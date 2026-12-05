import 'package:flutter/gestures.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../services/auth_errors.dart';
import '../theme.dart';
import '../web/browser.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';
import '../widgets/turnstile.dart';

class SignupPage extends StatefulWidget {
  const SignupPage({super.key});

  @override
  State<SignupPage> createState() => _SignupPageState();
}

class _SignupPageState extends State<SignupPage> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  final _captcha = TurnstileController();
  final _terms = TapGestureRecognizer()..onTap = () => openInNewTab(AppConfig.termsUrl);
  final _privacy = TapGestureRecognizer()..onTap = () => openInNewTab(AppConfig.privacyUrl);
  bool _agreed = false;
  bool _showTermsError = false;
  bool _busy = false;
  String? _error;
  bool _errorIsAlreadyRegistered = false;

  @override
  void dispose() {
    for (final c in [_email, _password, _repeat]) {
      c.dispose();
    }
    _captcha.dispose();
    _terms.dispose();
    _privacy.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _error = null;
      _showTermsError = !_agreed;
    });
    final valid = _form.currentState!.validate();
    if (!valid || !_agreed) return;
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
      final outcome = await auth.signUp(
        email: _email.text.trim(),
        password: _password.text,
        captchaToken: captchaToken,
      );
      if (!mounted) return;
      context.go(outcome == SignUpOutcome.signedIn ? Routes.home : Routes.verify);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = friendlyAuthError(e);
        _errorIsAlreadyRegistered = _error == alreadyRegistered;
      });
    } finally {
      _captcha.reset();
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Shell(
      child: CenteredCard(
        child: AutofillGroup(
          child: Form(
            key: _form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Align(alignment: Alignment.centerLeft, child: Eyebrow('Exam simulator')),
                const SizedBox(height: 16),
                const CardHeader(
                  title: 'Create your account',
                  subtitle: 'Practise complete German exams online: reading, listening, writing and speaking.',
                ),
                if (_error != null) ...[
                  FormBanner(
                    _error!,
                    action: _errorIsAlreadyRegistered
                        ? Wrap(spacing: 16, children: [
                            TextButton(onPressed: () => context.go(Routes.login), child: const Text('Log in')),
                            TextButton(onPressed: () => context.go(Routes.reset), child: const Text('Reset password')),
                          ])
                        : null,
                  ),
                  const SizedBox(height: 20),
                ],
                EmailField(controller: _email, autofocus: true),
                const SizedBox(height: 16),
                PasswordField(
                  controller: _password,
                  isNew: true,
                  helper: 'At least ${AppConfig.minPasswordLength} characters.',
                  validator: validateNewPassword,
                ),
                const SizedBox(height: 16),
                PasswordField(
                  controller: _repeat,
                  label: 'Repeat password',
                  isNew: true,
                  validator: (v) => v != _password.text ? "The passwords don't match." : null,
                  onSubmitted: (_) => _submit(),
                ),
                const SizedBox(height: 18),
                _TermsCheckbox(
                  value: _agreed,
                  showError: _showTermsError,
                  terms: _terms,
                  privacy: _privacy,
                  onChanged: (v) => setState(() {
                    _agreed = v;
                    if (v) _showTermsError = false;
                  }),
                ),
                const SizedBox(height: 18),
                TurnstileBox(controller: _captcha),
                const SizedBox(height: 18),
                PillButton(label: 'Create account', busy: _busy, onPressed: _submit),
                const SizedBox(height: 24),
                Center(
                  child: LinkLine(
                    text: 'Already have an account?',
                    link: 'Log in',
                    onTap: () => context.go(Routes.login),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TermsCheckbox extends StatelessWidget {
  const _TermsCheckbox({
    required this.value,
    required this.showError,
    required this.terms,
    required this.privacy,
    required this.onChanged,
  });

  final bool value;
  final bool showError;
  final TapGestureRecognizer terms;
  final TapGestureRecognizer privacy;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    const link = TextStyle(
      color: C.ink,
      fontWeight: FontWeight.w500,
      decoration: TextDecoration.underline,
      decorationColor: C.amber,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 28,
              height: 28,
              child: Checkbox(
                value: value,
                onChanged: (v) => onChanged(v ?? false),
                side: BorderSide(color: showError ? C.red : C.ink2, width: 1.5),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text.rich(
                  TextSpan(
                    style: const TextStyle(fontSize: 14.5, height: 1.45, color: C.ink2),
                    children: [
                      const TextSpan(text: 'I agree to the '),
                      TextSpan(
                        text: 'Terms of Service',
                        style: link,
                        recognizer: terms,
                        mouseCursor: SystemMouseCursors.click,
                      ),
                      const TextSpan(text: ' and the '),
                      TextSpan(
                        text: 'Privacy Policy',
                        style: link,
                        recognizer: privacy,
                        mouseCursor: SystemMouseCursors.click,
                      ),
                      const TextSpan(text: '.'),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
        if (showError)
          const Padding(
            padding: EdgeInsets.only(left: 38, top: 6),
            child: Text(
              'Please accept the Terms of Service and the Privacy Policy.',
              style: TextStyle(color: C.red, fontSize: 13),
            ),
          ),
      ],
    );
  }
}
