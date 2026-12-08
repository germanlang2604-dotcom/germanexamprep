// Buying and managing the web subscription (Paddle Billing).
//
// The plan cards open Paddle's overlay checkout with the user's id in
// customData. Access is opened only by Paddle's webhook on the server
// (web-paddle-webhook → web_subscriptions); after the checkout the app
// waits until the server reports a plan (web_my_usage) and then reloads.
// "Manage Subscription" opens a Paddle customer portal session
// (web-paddle-portal).
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import '../exams/exam_repository.dart' show SubmitException;
import '../theme.dart' show serif;
import '../web/paddle.dart';
import '../widgets/app_scope.dart';
import 'goethe_widgets.dart';

void _snack(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

Future<void> startCheckout(BuildContext context, {required bool monthly}) async {
  final auth = AppScope.read(context);
  final user = auth.user;
  if (user == null) return;
  final result = await paddleCheckout(monthly: monthly, email: user.email ?? '', userId: user.id);
  if (!context.mounted) return;
  if (result == 'unavailable') {
    _snack(context, 'The checkout could not be opened. Please reload the page and try again.');
    return;
  }
  if (result != 'completed') return;
  await showDialog<void>(context: context, barrierDismissible: false, builder: (_) => const _Activation());
}

Future<void> openManageSubscription(BuildContext context) async {
  final auth = AppScope.read(context);
  try {
    final r = await auth.exams.invoke('web-paddle-portal', const {});
    final url = r['url'];
    if (url is String && url.startsWith('https://')) {
      web.window.location.href = url;
      return;
    }
    throw SubmitException(502, 'portal_failed');
  } on SubmitException catch (e) {
    if (!context.mounted) return;
    _snack(
        context,
        e.status == 404
            ? 'Your access was given by hand: there is no subscription to manage.'
            : 'Subscription management is not available right now. Please try again later.');
  } catch (_) {
    if (context.mounted) _snack(context, 'Subscription management is not available right now. Please try again later.');
  }
}

/// After the checkout: waits until the server has the subscription.
class _Activation extends StatefulWidget {
  const _Activation();

  @override
  State<_Activation> createState() => _ActivationState();
}

class _ActivationState extends State<_Activation> {
  Timer? _timer;
  int _tries = 0;
  bool? _active; // null: waiting

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 2), (_) => _check());
  }

  Future<void> _check() async {
    _tries++;
    try {
      final usage = await AppScope.read(context).exams.myUsage();
      if (usage['plan'] != null) {
        _timer?.cancel();
        if (mounted) setState(() => _active = true);
        return;
      }
    } catch (_) {}
    if (_tries >= 45) {
      _timer?.cancel();
      if (mounted) setState(() => _active = false);
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final waiting = _active == null;
    return AlertDialog(
      backgroundColor: GoetheColors.paper,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      title: Text(
        waiting ? 'Payment received' : (_active! ? 'Premium access is active' : 'Payment is being confirmed'),
        style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.ink),
      ),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        if (waiting) ...[
          const CircularProgressIndicator(color: GoetheColors.accent),
          const SizedBox(height: 16),
          const Text('Your access opens in a moment.', textAlign: TextAlign.center),
        ] else
          Text(
            _active!
                ? 'All web exams are open now.'
                : 'Your access opens as soon as Paddle confirms the payment, usually within a minute. Reload the page then.',
            textAlign: TextAlign.center,
          ),
      ]),
      actions: [
        if (!waiting)
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.ink, foregroundColor: Colors.white),
            onPressed: () => web.window.location.reload(),
            child: const Text('CONTINUE'),
          ),
      ],
    );
  }
}
