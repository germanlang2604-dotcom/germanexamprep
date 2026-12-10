import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../mobile/app_dialogs.dart';
import '../mobile/checkout.dart' show showActivation;
import '../mobile/goethe_widgets.dart';
import '../router.dart';
import '../widgets/gate.dart';

/// /pricing: the web access panel (same as the sheet) on its own page.
/// Back from Creem's checkout (?checkout=done) it waits for the plan.
class PricingPage extends StatefulWidget {
  const PricingPage({super.key});

  @override
  State<PricingPage> createState() => _PricingPageState();
}

class _PricingPageState extends State<PricingPage> {
  bool _waited = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_waited) return;
    _waited = true;
    if (GoRouterState.of(context).uri.queryParameters['checkout'] == 'done') {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) showActivation(context);
      });
    }
  }

  @override
  Widget build(BuildContext context) => MobileGate(
        child: Scaffold(
          backgroundColor: GoetheColors.bg,
          body: Stack(
            children: [
              CustomPaint(painter: GoetheNotebookLinesPainter(), size: Size.infinite),
              SafeArea(
                child: Center(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(20),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 520),
                      child: Column(
                        children: [
                          const WebAccessPanel(),
                          const SizedBox(height: 16),
                          TextButton(
                            onPressed: () => context.go(Routes.home),
                            child: const Text('Back', style: TextStyle(color: GoetheColors.accent)),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );
}
