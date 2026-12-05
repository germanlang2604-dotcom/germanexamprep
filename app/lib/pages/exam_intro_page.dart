import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/lesen_content.dart';
import '../exams/module_loader.dart';
import '../router.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/gate.dart';
import '../widgets/shell.dart';

/// Before a module: duration, Teile with suggested times, rules, Start.
class ExamIntroPage extends StatelessWidget {
  const ExamIntroPage({super.key, required this.ref});
  final ExamRef ref;

  @override
  Widget build(BuildContext context) => GatedShell(child: _Intro(ref: ref));
}

class _Intro extends StatefulWidget {
  const _Intro({required this.ref});
  final ExamRef ref;

  @override
  State<_Intro> createState() => _IntroState();
}

class _IntroState extends State<_Intro> {
  late Future<ModuleState> _state;
  bool _starting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _state = loadModuleState(AppScope.read(context), widget.ref);
  }

  Future<void> _start(ModuleReady s) async {
    setState(() {
      _starting = true;
      _error = null;
    });
    try {
      if (s.inProgress == null) await AppScope.read(context).exams.start(s.module.id);
      if (mounted) context.go(Routes.exam(widget.ref));
    } catch (_) {
      if (mounted) {
        setState(() {
          _starting = false;
          _error = "We couldn't start the exam. Check your connection and try again.";
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<ModuleState>(
      future: _state,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator(color: C.amber)));
        }
        final s = snap.data;
        if (snap.hasError || s == null) return const UnavailableCard(error: true);
        return switch (s) {
          ModuleUnavailable() => const UnavailableCard(),
          ModuleLocked() => const LockedCard(),
          final ModuleReady r => _card(r),
        };
      },
    );
  }

  Widget _card(ModuleReady s) {
    final c = s.content;
    final w = MediaQuery.sizeOf(context).width;
    return CenteredCard(
      maxWidth: 720,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Eyebrow(levelLine(widget.ref)),
          const SizedBox(height: 16),
          Semantics(header: true, child: Text(moduleName(widget.ref.module), style: headline(w < 600 ? 36 : 44))),
          const SizedBox(height: 10),
          Text('${c.durationMinutes} minutes · ${c.itemCount} questions · ${c.parts.length} Teile',
              style: bodyText.copyWith(fontSize: 17, color: C.ink)),
          const SizedBox(height: 24),
          for (final p in c.parts) _TeilRow(p),
          const SizedBox(height: 22),
          const Text('How it works', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: C.ink)),
          const SizedBox(height: 8),
          for (final rule in [
            'One timer for the whole module (${c.durationMinutes} minutes). It keeps running if you close the tab.',
            'Move freely between the Teile, in any order. The suggested times are a guide.',
            'Your answers are saved automatically as you go.',
            'When time is up, your answers are submitted automatically.',
          ])
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(padding: EdgeInsets.only(top: 7, right: 10), child: Icon(Icons.circle, size: 6, color: C.amber)),
                  Expanded(child: Text(rule, style: bodyText.copyWith(fontSize: 15))),
                ],
              ),
            ),
          const SizedBox(height: 24),
          if (_error != null) ...[FormBanner(_error!), const SizedBox(height: 16)],
          Wrap(
            spacing: 14,
            runSpacing: 12,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              PillButton(
                label: s.inProgress != null ? 'Continue' : 'Start',
                busy: _starting,
                expand: false,
                onPressed: () => _start(s),
              ),
              TextButton(onPressed: () => context.go(Routes.home), child: const Text('Back to your exams')),
            ],
          ),
        ],
      ),
    );
  }
}

class _TeilRow extends StatelessWidget {
  const _TeilRow(this.p);
  final LesenPart p;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: C.line))),
        child: Row(
          children: [
            SizedBox(width: 74, child: Text('Teil ${p.teil}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
            Expanded(child: Text('Aufgaben ${p.range}', style: const TextStyle(fontSize: 15, color: C.ink2))),
            Text('about ${p.recommendedMinutes} min', style: const TextStyle(fontSize: 14, color: C.muted)),
          ],
        ),
      );
}

class LockedCard extends StatelessWidget {
  const LockedCard({super.key});

  @override
  Widget build(BuildContext context) => CenteredCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(Icons.lock_outline_rounded, size: 40, color: C.ink2),
            const SizedBox(height: 14),
            const CardHeader(
              title: 'This module is locked',
              subtitle: 'It opens with web access. Free modules are marked “Free” in your exams.',
            ),
            PillButton(label: 'See plans', onPressed: () => context.go(Routes.pricing)),
            const SizedBox(height: 8),
            TextButton(onPressed: () => context.go(Routes.home), child: const Text('Back to your exams')),
          ],
        ),
      );
}

class UnavailableCard extends StatelessWidget {
  const UnavailableCard({super.key, this.error = false});
  final bool error;

  @override
  Widget build(BuildContext context) => CenteredCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CardHeader(
              title: error ? "Couldn't load this exam" : 'Not available yet',
              subtitle: error ? 'Check your connection and try again.' : 'This module arrives soon.',
            ),
            PillButton(label: 'Back to your exams', onPressed: () => context.go(Routes.home)),
          ],
        ),
      );
}
