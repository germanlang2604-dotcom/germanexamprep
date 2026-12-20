import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../exams/exam_repository.dart' show SubmitException;
import 'checkout.dart';
import '../theme.dart' show serif;
import '../web/browser.dart';
import '../web/currency.dart';
import 'goethe_widgets.dart';
import '../services/track.dart' show currentAppPath;
import '../widgets/app_scope.dart';

/// "In our mobile app": A1–B1 and DTZ live in the mobile app. Same dialog
/// style as the mobile app's AlertDialogs (paper, serif title).
Future<void> showAppStoreDialog(BuildContext context, {required String what}) => showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: GoetheColors.paper,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text('In our mobile app',
            style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
        content: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 380),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('$what is in our mobile app. A1–B1 and DTZ are in the app; B2 and C1 are here on the web.',
                  style: const TextStyle(color: GoetheColors.inkSoft, height: 1.45)),
              const SizedBox(height: 18),
              const StoreButtons(),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close', style: TextStyle(color: Color(0xFF7A6E5E))),
          ),
        ],
      ),
    );

class StoreButtons extends StatelessWidget {
  const StoreButtons({super.key});

  @override
  Widget build(BuildContext context) => const Wrap(
        spacing: 10,
        runSpacing: 10,
        children: [
          _StoreButton(small: 'Download on the', big: 'App Store', icon: Icons.apple, url: AppConfig.appStoreUrl),
          _StoreButton(small: 'GET IT ON', big: 'Google Play', icon: Icons.shop_rounded, url: AppConfig.playStoreUrl),
        ],
      );
}

class _StoreButton extends StatelessWidget {
  const _StoreButton({required this.small, required this.big, required this.icon, required this.url});
  final String small;
  final String big;
  final IconData icon;
  final String url;

  @override
  Widget build(BuildContext context) => Semantics(
        link: true,
        linkUrl: Uri.parse(url),
        label: big,
        excludeSemantics: true,
        onTap: () => openInNewTab(url),
        child: MouseRegion(
          cursor: SystemMouseCursors.click,
          child: GestureDetector(
            onTap: () => openInNewTab(url),
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 8, 16, 8),
              decoration: BoxDecoration(color: const Color(0xFF111111), borderRadius: BorderRadius.circular(12)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, color: Colors.white, size: 26),
                  const SizedBox(width: 8),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(small, style: const TextStyle(color: Colors.white, fontSize: 10.5, height: 1.1)),
                      Text(big, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700, height: 1.15)),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      );
}

/// Web access (one product, all telc and Goethe B2/C1 exams). Payments come
/// in phase 7; until then the sheet only explains. Layout of the mobile
/// paywall sheet (rounded top, handle, gradient plan tiles).
Future<void> showWebAccessSheet(BuildContext context) {
  AppScope.read(context).track('paywall_view', {'path': currentAppPath()});
  return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      constraints: const BoxConstraints(maxWidth: 560),
      builder: (ctx) => const WebAccessPanel(sheet: true),
    );
}

class WebAccessPanel extends StatelessWidget {
  const WebAccessPanel({super.key, this.sheet = false, this.lead});
  final bool sheet;

  /// A line above the panel's title (end of the free version).
  final String? lead;

  @override
  Widget build(BuildContext context) {
    // As in the mobile app's paywall: plan name, price and one line each
    // (how long, no renewal, speaking section per day); Schreiben has no
    // daily limit. Since December 20, 2026 the web plans are one-time
    // passes (7 or 30 days, one payment, no renewal).
    // A tap on a plan starts the purchase (Creem checkout; access opens
    // through the server's webhook).
    Widget plan(String title, String price, String per, String note, {required bool monthly, String? was, String? off}) => Container(
          margin: const EdgeInsets.only(bottom: 12),
          decoration: BoxDecoration(
            gradient: const LinearGradient(colors: GoetheColors.gradient),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              borderRadius: BorderRadius.circular(18),
              onTap: () => startCheckout(context, monthly: monthly),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(title,
                              style: const TextStyle(fontFamily: serif, fontSize: 19, fontWeight: FontWeight.w900, color: Colors.white)),
                        ),
                        if (was != null) ...[
                          Text(was,
                              style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white.withValues(alpha: .7),
                                  decoration: TextDecoration.lineThrough,
                                  decorationColor: Colors.white.withValues(alpha: .7))),
                          const SizedBox(width: 6),
                        ],
                        Text(price, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Colors.white)),
                        Text(per, style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: .85))),
                      ],
                    ),
                    if (off != null) ...[
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(color: GoetheColors.red, borderRadius: BorderRadius.circular(99)),
                        child: Text(off, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, color: Colors.white)),
                      ),
                    ],
                    const SizedBox(height: 6),
                    Text(note, style: TextStyle(fontSize: 12.5, height: 1.4, color: Colors.white.withValues(alpha: .85))),
                    const SizedBox(height: 10),
                    Text('BUY ›',
                        semanticsLabel: 'Buy: $title',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, letterSpacing: 1.0, color: Colors.white)),
                  ],
                ),
              ),
            ),
          ),
        );
    return Container(
      decoration: BoxDecoration(
        color: GoetheColors.paper,
        borderRadius: sheet ? const BorderRadius.vertical(top: Radius.circular(24)) : BorderRadius.circular(24),
      ),
      padding: const EdgeInsets.fromLTRB(24, 16, 24, 28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (sheet)
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(color: GoetheColors.border, borderRadius: BorderRadius.circular(2)),
              ),
            ),
          if (lead != null) ...[
            const SizedBox(height: 8),
            Text(lead!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.w800, color: GoetheColors.red, height: 1.35)),
          ],
          const SizedBox(height: 18),
          const Icon(Icons.workspace_premium_rounded, color: GoetheColors.accent, size: 40),
          const SizedBox(height: 10),
          // The mobile app's paywall title and line.
          const Text('Unlock Premium Access',
              textAlign: TextAlign.center,
              style: TextStyle(fontFamily: serif, fontSize: 24, fontWeight: FontWeight.w900, color: GoetheColors.ink)),
          const SizedBox(height: 6),
          const Text('Get full access to all current and upcoming web exams.',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.45)),
          // Year-end sale until Dec 31, 2026 (Creem prices 10 / 15). After the
          // sale: back to 25 / 40 and remove was/off and the sale line.
          // Prices are in euros for visitors in Europe (web/currency.dart),
          // else in US dollars.
          const SizedBox(height: 14),
          const Text('❄ Year-end sale until December 31',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: GoetheColors.red)),
          const SizedBox(height: 12),
          plan('7-Day Pass', money(10), ' once',
              '7 days of full access. One payment, no subscription: it does not renew. Speaking section available 2 times per day. Schreiben scoring for all exams against the official criteria.',
              monthly: false, was: money(25), off: '-60%'),
          plan('30-Day Pass', money(15), ' once',
              '30 days of full access. One payment, no subscription: it does not renew. Speaking section available 3 times per day. Schreiben scoring for all exams against the official criteria.',
              monthly: true, was: money(40), off: '-62%'),
          const Text('Need more time? Buy another pass at any time: it starts when your current one ends.',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: GoetheColors.inkSoft, height: 1.45)),
          const SizedBox(height: 8),
          const Text('Free preview: Exam 1 Lesen, Hören and Schreiben (with automatic scoring, 2 Schreiben evaluations per day).',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: GoetheColors.inkSoft, height: 1.45)),
          const SizedBox(height: 8),
          // Canberk, December 2026: web and app subscriptions are separate products.
          const Text('Web passes cover the web exams (B2 & C1) only. A mobile app subscription (App Store / Google Play) does not unlock them.',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: GoetheColors.ink, fontWeight: FontWeight.w600, height: 1.45)),
        ],
      ),
    );
  }
}

/// Today's Schreiben evaluations are used up (no plan: 2 a day). Free
/// accounts get a link to the plans.
Future<void> showSchreibenLimitDialog(BuildContext context, SubmitException e) {
  final free = e.plan == null;
  final at = e.resetsAt?.toLocal();
  final when = at == null ? 'tomorrow' : 'from ${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}';
  final text = free
      ? 'Free accounts can have ${e.limit ?? 2} Schreiben texts scored per day, and today\'s are used up. '
          'Your texts are saved and nothing is lost: you can have them scored again $when, '
          'or right away with a 7-day or 30-day pass.'
      : 'Today\'s Schreiben evaluations are used up. Your texts are saved: you can have them scored again $when.';
  return showDialog<void>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: GoetheColors.paper,
      title: const Text('Daily limit reached', style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
      content: Text(text, style: const TextStyle(color: GoetheColors.inkSoft, height: 1.5)),
      actions: [
        if (free)
          TextButton(
            onPressed: () async {
              Navigator.of(ctx).pop();
              await showWebAccessSheet(context);
            },
            child: const Text('SEE PLANS', style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.bold)),
          ),
        TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('CONTINUE')),
      ],
    ),
  );
}
