import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../router.dart';
import '../services/auth_errors.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';

/// Step 2 of a password reset: the link from the email signs the user in
/// (a PKCE code handled at startup, or /auth/confirm), then they choose a
/// new password here.
class ResetUpdatePage extends StatefulWidget {
  const ResetUpdatePage({super.key});

  @override
  State<ResetUpdatePage> createState() => _ResetUpdatePageState();
}

class _ResetUpdatePageState extends State<ResetUpdatePage> {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  bool _busy = false;
  bool _done = false;
  String? _error;
  String? _linkError;

  @override
  void initState() {
    super.initState();
    _linkError = AppScope.read(context).takeInitialLinkError();
  }

  @override
  void dispose() {
    _password.dispose();
    _repeat.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await AppScope.read(context).updatePassword(_password.text);
      if (mounted) setState(() => _done = true);
    } catch (e) {
      if (mounted) setState(() => _error = friendlyAuthError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final Widget body;
    if (_done) {
      body = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const CardHeader(
            title: 'Password updated',
            subtitle: 'Your new password is saved and you are logged in.',
          ),
          PillButton(label: 'Continue', onPressed: () => context.go(Routes.home)),
        ],
      );
    } else if (!auth.isSignedIn) {
      body = Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          CardHeader(
            title: 'Link not valid',
            subtitle: _linkError ??
                'This password reset link has expired or was already used. Request a new one.',
          ),
          PillButton(label: 'Request a new link', onPressed: () => context.go(Routes.reset)),
        ],
      );
    } else {
      body = AutofillGroup(
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              CardHeader(
                title: 'Choose a new password',
                subtitle: auth.email != null ? 'For ${auth.email}.' : null,
              ),
              if (_error != null) ...[
                FormBanner(_error!),
                const SizedBox(height: 20),
              ],
              PasswordField(
                controller: _password,
                label: 'New password',
                isNew: true,
                helper: 'At least 8 characters.',
                validator: validateNewPassword,
              ),
              const SizedBox(height: 16),
              PasswordField(
                controller: _repeat,
                label: 'Repeat new password',
                isNew: true,
                validator: (v) => v != _password.text ? "The passwords don't match." : null,
                onSubmitted: (_) => _submit(),
              ),
              const SizedBox(height: 22),
              PillButton(label: 'Save new password', busy: _busy, onPressed: _submit),
            ],
          ),
        ),
      );
    }
    return Shell(child: CenteredCard(child: body));
  }
}
