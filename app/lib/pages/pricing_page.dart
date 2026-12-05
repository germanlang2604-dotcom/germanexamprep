import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../router.dart';
import '../theme.dart';
import '../widgets/form_bits.dart';
import '../widgets/gate.dart';
import '../widgets/shell.dart';

/// Placeholder until payments (phase 7).
class PricingPage extends StatelessWidget {
  const PricingPage({super.key});

  @override
  Widget build(BuildContext context) => GatedShell(
        child: CenteredCard(
          maxWidth: 560,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Align(alignment: Alignment.centerLeft, child: Eyebrow('Web access')),
              const SizedBox(height: 16),
              Semantics(header: true, child: Text('Subscriptions open soon', style: headline(34))),
              const SizedBox(height: 12),
              const Text(
                'Locked modules will open with web access. Until then you can use the free modules '
                '(marked “Free” in your exams).',
                style: bodyText,
              ),
              const SizedBox(height: 24),
              PillButton(label: 'Back to your exams', onPressed: () => context.go(Routes.home)),
            ],
          ),
        ),
      );
}
