import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/shell.dart';

/// The panel at /app/: one card per exam level. Before launch only testers
/// get past the gate; everyone else sees "Coming soon".
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final Widget body = switch (auth.access) {
      AccessStatus.allowed => const _Panel(),
      AccessStatus.comingSoon => const _ComingSoon(),
      AccessStatus.error => _AccessError(onRetry: auth.refreshAccess),
      AccessStatus.unknown || AccessStatus.loading => const Padding(
        padding: EdgeInsets.only(top: 80),
        child: Center(child: CircularProgressIndicator(color: C.amber)),
      ),
    };
    return Shell(actions: const _Account(), child: body);
  }
}

class _Account extends StatelessWidget {
  const _Account();

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final wide = MediaQuery.sizeOf(context).width >= 640;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (wide && auth.email != null) ...[
          Text(
            auth.email!,
            style: const TextStyle(fontSize: 14, color: C.ink2),
          ),
          const SizedBox(width: 16),
        ],
        SizedBox(
          height: 40,
          child: OutlinedButton(
            onPressed: () async {
              await auth.signOut();
              if (context.mounted) context.go(Routes.login);
            },
            style: OutlinedButton.styleFrom(
              foregroundColor: C.ink,
              side: const BorderSide(color: C.ink, width: 1.5),
              shape: const StadiumBorder(),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              textStyle: const TextStyle(
                fontFamily: sans,
                fontWeight: FontWeight.w700,
                fontSize: 14,
              ),
            ),
            child: const Text('Sign out'),
          ),
        ),
      ],
    );
  }
}

class _Panel extends StatefulWidget {
  const _Panel();

  @override
  State<_Panel> createState() => _PanelState();
}

class _PanelState extends State<_Panel> {
  late Future<List<CatalogEntry>> _catalog;

  @override
  void initState() {
    super.initState();
    _catalog = AppScope.read(context).loadCatalog();
  }

  void _reload() =>
      setState(() => _catalog = AppScope.read(context).loadCatalog());

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    final w = MediaQuery.sizeOf(context).width;
    return SizedBox(
      width: double.infinity,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Eyebrow('Exam simulator'),
          const SizedBox(height: 18),
          Semantics(
            header: true,
            child: Text('Your exams', style: headline(w < 600 ? 38 : 56)),
          ),
          const SizedBox(height: 14),
          if (auth.email != null)
            Text(
              'Signed in as ${auth.email}',
              style: bodyText.copyWith(fontSize: 17),
            ),
          const SizedBox(height: 40),
          FutureBuilder<List<CatalogEntry>>(
            future: _catalog,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const Padding(
                  padding: EdgeInsets.only(top: 24),
                  child: CircularProgressIndicator(color: C.amber),
                );
              }
              if (snap.hasError) {
                return FormBanner(
                  "We couldn't load your exams. Check your connection and try again.",
                  action: TextButton(
                    onPressed: _reload,
                    child: const Text('Try again'),
                  ),
                );
              }
              return Wrap(
                spacing: 20,
                runSpacing: 20,
                children: [
                  for (final level in summarize(snap.data!)) _LevelCard(level),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

/// One exam level (e.g. Goethe-Zertifikat B2). Opens its exams from phase 3.
class _LevelCard extends StatelessWidget {
  const _LevelCard(this.level);
  final LevelSummary level;

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    const note = TextStyle(fontSize: 14, color: C.muted, height: 1.5);
    final free = level.free;
    return Container(
      width: w < 600 ? double.infinity : 360,
      decoration: BoxDecoration(
        color: C.sheet,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: C.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            height: 8,
            decoration: BoxDecoration(
              gradient: _providerGradient(level.provider),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 22, 24, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(level.provider.toUpperCase(), style: eyebrowText),
                const SizedBox(height: 10),
                Text(level.title, style: headline(26)),
                const SizedBox(height: 12),
                Text(
                  moduleOrder.map(moduleName).join(' · '),
                  style: bodyText.copyWith(fontSize: 15),
                ),
                const SizedBox(height: 18),
                if (!level.hasExams)
                  const Text('Exams arrive here soon.', style: note)
                else ...[
                  Text(
                    level.examCount == 1
                        ? '1 exam'
                        : '${level.examCount} exams',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: C.ink,
                    ),
                  ),
                  if (free.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text('Free preview: ${freePreviewLine(free)}', style: note),
                  ],
                  if (level.lockedCount > 0) ...[
                    const SizedBox(height: 6),
                    Text(
                      level.lockedCount == 1
                          ? '1 module needs web access'
                          : '${level.lockedCount} modules need web access',
                      style: note,
                    ),
                  ],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

Gradient _providerGradient(String provider) => switch (provider) {
  'goethe' => C.goetheGradient,
  _ => const LinearGradient(colors: [C.ink2, C.ink]),
};

class _ComingSoon extends StatelessWidget {
  const _ComingSoon();

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    return CenteredCard(
      maxWidth: 560,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Eyebrow('Exam simulator'),
          const SizedBox(height: 22),
          Semantics(
            header: true,
            child: Text('Coming soon', style: headline(40)),
          ),
          const SizedBox(height: 14),
          Text(
            "We're putting the finishing touches on the exam simulator. "
            "Your account is ready${auth.email != null ? ' (${auth.email})' : ''}: "
            "as soon as it opens, you can start here.",
            style: bodyText,
          ),
        ],
      ),
    );
  }
}

class _AccessError extends StatelessWidget {
  const _AccessError({required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => CenteredCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const CardHeader(
          title: "Couldn't load your account",
          subtitle: 'Check your connection and try again.',
        ),
        PillButton(label: 'Try again', onPressed: onRetry),
      ],
    ),
  );
}
