import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../router.dart';
import '../services/auth_errors.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';
import '../widgets/turnstile.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _captcha = TurnstileController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _error = AppScope.read(context).takeInitialLinkError();
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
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
    final auth = AppScope.read(context);
    try {
      await auth.signIn(
        email: _email.text.trim(),
        password: _password.text,
        captchaToken: captchaToken,
      );
      if (mounted) {
        context.go(safeFrom(GoRouterState.of(context).uri.queryParameters['from']) ?? Routes.home);
      }
    } catch (e) {
      if (!mounted) return;
      if (isEmailNotConfirmed(e)) {
        context.go(Routes.verify);
        return;
      }
      setState(() => _error = friendlyAuthError(e));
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
                const CardHeader(title: 'Log in'),
                if (_error != null) ...[
                  FormBanner(_error!),
                  const SizedBox(height: 20),
                ],
                EmailField(controller: _email, autofocus: true),
                const SizedBox(height: 16),
                PasswordField(
                  controller: _password,
                  validator: (v) => (v ?? '').isEmpty ? 'Enter your password.' : null,
                  onSubmitted: (_) => _submit(),
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => context.go(Routes.reset),
                    child: const Text('Forgot password?'),
                  ),
                ),
                const SizedBox(height: 8),
                TurnstileBox(controller: _captcha),
                const SizedBox(height: 18),
                PillButton(label: 'Log in', busy: _busy, onPressed: _submit),
                const SizedBox(height: 24),
                Center(
                  child: LinkLine(
                    text: 'No account yet?',
                    link: 'Sign up',
                    onTap: () => context.go(Routes.signup),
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
