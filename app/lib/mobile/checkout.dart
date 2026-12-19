// Buying and managing the web subscription. The payment provider is chosen
// on the server (web_config 'payment_provider'):
// - Creem: web-checkout creates a Creem checkout (in euros for visitors in
//   Europe, see web/currency.dart) with the user's id in its
//   metadata; the browser goes to Creem's checkout page and comes back to
//   /app/pricing?checkout=done, which waits for the plan;
// - Paddle: web-checkout answers 'paddle' and the plan cards open Paddle's
//   overlay checkout with the user's id in customData, as before.
// Access is opened only by the provider's webhook on the server
// (web-creem-webhook / web-paddle-webhook → web_subscriptions); after the
// checkout the app waits until the server reports a plan (web_my_usage).
// "Manage Subscription" opens the customer portal of the provider of the
// user's subscription (web-billing-portal).
import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import '../exams/exam_repository.dart' show SubmitException;
import '../theme.dart' show serif;
import '../web/currency.dart';
import '../web/paddle.dart';
import '../widgets/app_scope.dart';
import 'goethe_widgets.dart';

void _snack(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

Future<void> startCheckout(BuildContext context, {required bool monthly}) async {
  final auth = AppScope.read(context);
  final user = auth.user;
  if (user == null) return;
  Map<String, dynamic> r;
  try {
    r = await auth.exams.invoke('web-checkout', {'plan': monthly ? 'monthly' : 'weekly', 'currency': euroPrices ? 'eur' : 'usd'});
  } on SubmitException catch (e) {
    if (!context.mounted) return;
    _snack(
        context,
        switch (e.code) {
          'already_subscribed' => 'You already have a plan. Use "Manage Subscription" to change it.',
          'checkout_not_configured' => 'Payments are not available yet. Please try again later.',
          _ => 'The checkout could not be opened. Please try again.',
        });
    return;
  } catch (_) {
    if (context.mounted) _snack(context, 'The checkout could not be opened. Please check your internet connection.');
    return;
  }
  final url = r['url'];
  if (r['provider'] == 'creem' && url is String && url.startsWith('https://')) {
    // Creem's hosted checkout; it sends the buyer back to /app/pricing?checkout=done.
    web.window.location.href = url;
    return;
  }
  final result = await paddleCheckout(monthly: monthly, email: user.email ?? '', userId: user.id);
  if (!context.mounted) return;
  if (result == 'unavailable') {
    _snack(context, 'The checkout could not be opened. Please reload the page and try again.');
    return;
  }
  if (result != 'completed') return;
  await showActivation(context);
}

/// After a checkout: waits until the server has the subscription.
Future<void> showActivation(BuildContext context) =>
    showDialog<void>(context: context, barrierDismissible: false, builder: (_) => const _Activation());

Future<void> openManageSubscription(BuildContext context) async {
  final auth = AppScope.read(context);
  try {
    final r = await auth.exams.invoke('web-billing-portal', const {});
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
                : 'Your access opens as soon as the payment is confirmed, usually within a minute. Reload the page then.',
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
