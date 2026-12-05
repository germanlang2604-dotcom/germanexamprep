import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../router.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';

class NotFoundPage extends StatelessWidget {
  const NotFoundPage({super.key});

  @override
  Widget build(BuildContext context) => Shell(
        child: CenteredCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const CardHeader(
                title: 'Page not found',
                subtitle: "This page doesn't exist.",
              ),
              PillButton(label: 'Go to the start', onPressed: () => context.go(Routes.home)),
            ],
          ),
        ),
      );
}
