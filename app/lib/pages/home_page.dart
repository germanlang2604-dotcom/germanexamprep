import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../router.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/gate.dart';
import '../widgets/shell.dart';

/// The panel at /app/: one section per exam level with its exams and
/// modules. Before launch only testers get past the gate.
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) => const GatedShell(child: _Panel());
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

  void _reload() => setState(() => _catalog = AppScope.read(context).loadCatalog());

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
          Semantics(header: true, child: Text('Your exams', style: headline(w < 600 ? 38 : 56))),
          const SizedBox(height: 14),
          if (auth.email != null) Text('Signed in as ${auth.email}', style: bodyText.copyWith(fontSize: 17)),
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
                  action: TextButton(onPressed: _reload, child: const Text('Try again')),
                );
              }
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [for (final level in summarize(snap.data!)) _LevelSection(level)],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _LevelSection extends StatelessWidget {
  const _LevelSection(this.level);
  final LevelSummary level;

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    final free = level.free;
    return Padding(
      padding: const EdgeInsets.only(bottom: 48),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 8,
                height: 34,
                decoration: BoxDecoration(gradient: providerGradient(level.provider), borderRadius: BorderRadius.circular(4)),
              ),
              const SizedBox(width: 14),
              Flexible(child: Text(level.title, style: headline(w < 600 ? 26 : 32))),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            level.hasExams && free.isNotEmpty
                ? 'Free preview: ${freePreviewLine(free)}'
                : moduleOrder.map(moduleName).join(' · '),
            style: bodyText.copyWith(fontSize: 15),
          ),
          const SizedBox(height: 22),
          if (!level.hasExams)
            const Text('Exams arrive here soon.', style: TextStyle(fontSize: 15, color: C.muted))
          else
            Wrap(
              spacing: 18,
              runSpacing: 18,
              children: [for (final n in level.examNumbers) _ExamCard(level: level, exam: n)],
            ),
        ],
      ),
    );
  }
}

Gradient providerGradient(String provider) => switch (provider) {
      'goethe' => C.goetheGradient,
      _ => const LinearGradient(colors: [C.ink2, C.ink]),
    };

class _ExamCard extends StatelessWidget {
  const _ExamCard({required this.level, required this.exam});
  final LevelSummary level;
  final int exam;

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    return Container(
      width: w < 640 ? double.infinity : 340,
      decoration: BoxDecoration(
        color: C.sheet,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: C.line),
      ),
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Exam $exam', style: headline(22)),
          const SizedBox(height: 8),
          for (final m in moduleOrder) _ModuleRow(entry: level.entry(exam, m), module: m, exam: exam),
        ],
      ),
    );
  }
}

/// One module: status and what a tap does.
/// - no content yet: "Coming soon", disabled
/// - locked: lock icon, opens /pricing
/// - not started: opens the intro
/// - in progress: "Continue" opens the exam
/// - done: last score; opens the result, "Try again" opens the intro
class _ModuleRow extends StatelessWidget {
  const _ModuleRow({required this.entry, required this.module, required this.exam});
  final CatalogEntry? entry;
  final String module;
  final int exam;

  @override
  Widget build(BuildContext context) {
    final e = entry;
    final name = moduleName(module);
    final String status;
    final String? action;
    VoidCallback? onTap;
    VoidCallback? onRetry;
    if (e == null) {
      status = 'Coming soon';
      action = null;
    } else if (e.locked) {
      status = 'Locked';
      action = null;
      onTap = () => context.go(Routes.pricing);
    } else if (e.inProgress) {
      status = 'In progress';
      action = 'Continue';
      onTap = () => context.go(Routes.exam(e.ref));
    } else if (e.done) {
      status = 'Done · ${e.lastScore!.round()}/100';
      action = 'Result';
      onTap = () => context.go(Routes.examResult(e.ref));
      onRetry = () => context.go(Routes.examIntro(e.ref));
    } else {
      status = 'Not started';
      action = 'Start';
      onTap = () => context.go(Routes.examIntro(e.ref));
    }
    final disabled = e == null;
    return Semantics(
      button: onTap != null,
      label: 'Exam $exam $name: $status',
      excludeSemantics: true,
      onTap: onTap,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
          child: Row(
            children: [
              Icon(
                switch (module) {
                  'lesen' => Icons.menu_book_outlined,
                  'hoeren' => Icons.headphones_outlined,
                  'schreiben' => Icons.edit_outlined,
                  _ => Icons.record_voice_over_outlined,
                },
                size: 20,
                color: disabled ? C.muted : C.ink2,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(name,
                            style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: disabled ? C.muted : C.ink)),
                        if (e != null && e.isFree) ...[
                          const SizedBox(width: 8),
                          const _Badge('Free'),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(status, style: TextStyle(fontSize: 13, color: e?.done == true ? C.pass : C.muted)),
                  ],
                ),
              ),
              if (e != null && e.locked)
                const Icon(Icons.lock_outline_rounded, size: 20, color: C.ink2)
              else if (action != null) ...[
                if (onRetry != null)
                  TextButton(onPressed: onRetry, child: const Text('Try again')),
                Text(action, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: C.amber)),
                const Icon(Icons.chevron_right_rounded, color: C.amber),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
        decoration: BoxDecoration(color: C.pass.withValues(alpha: .12), borderRadius: BorderRadius.circular(99)),
        child: Text(text, style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: C.pass)),
      );
}
