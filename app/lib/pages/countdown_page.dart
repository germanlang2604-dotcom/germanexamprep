// Copied from the mobile app (almanca-sinav-app lib/screens/goethe_lesen_countdown_page.dart).
// Web changes: the module line comes from the content (Teile, minutes);
// at zero the attempt is started on the server (or the one in progress is
// continued) and the exam page opens; "Abbrechen" goes back to the exam list.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/sprechen_flow.dart' show quotaRenewText;
import '../exams/catalog.dart';
import '../exams/module_loader.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/goethe_widgets.dart';
import 'hoeren_page.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';

class CountdownPage extends StatelessWidget {
  const CountdownPage({super.key, required this.ref});
  final ExamRef ref;

  @override
  Widget build(BuildContext context) => MobileGate(child: _Countdown(ref: ref));
}

class _Countdown extends StatefulWidget {
  const _Countdown({required this.ref});
  final ExamRef ref;

  @override
  State<_Countdown> createState() => _CountdownState();
}

class _CountdownState extends State<_Countdown> {
  int _counter = 5;
  Timer? _timer;
  ModuleState? _state;
  String? _error;

  String get _listRoute => Routes.level(widget.ref.provider, widget.ref.level);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final s = await loadModuleState(AppScope.read(context), widget.ref);
      if (!mounted) return;
      setState(() => _state = s);
      if (s is ModuleLocked) {
        showWebAccessSheet(context).then((_) {
          if (mounted) context.go(_listRoute);
        });
        return;
      }
      if (s is! ModuleReady) return;
      // Schreiben has no daily limit (as in the mobile app); only a hidden
      // safety cap against abuse, which normal use never reaches.
      if (s.schreiben != null && s.inProgress == null) {
        final usage = await AppScope.read(context).exams.myUsage();
        final e = Map<String, dynamic>.from(usage['evaluations'] as Map);
        if ((e['used'] as num) >= (e['limit'] as num)) {
          if (mounted) {
            setState(() => _error = 'No more Schreiben evaluations are possible right now. '
                'Please try again later.');
          }
          return;
        }
      }
      // Sprechen: a new attempt only while today's speaking sessions are not used up.
      if (s.sprechen != null && s.inProgress == null && mounted) {
        final usage = await AppScope.read(context).exams.myUsage();
        final e = Map<String, dynamic>.from(usage['speaking_sessions'] as Map);
        if ((e['used'] as num) >= (e['limit'] as num)) {
          if (mounted) {
            setState(() => _error = 'LIMIT REACHED – Remaining Quota: 0 / ${e['limit']}. '
                'You have reached your daily speaking exam quota. You cannot start the exam. '
                '${quotaRenewText(DateTime.tryParse('${usage['resets_at']}'))}');
          }
          return;
        }
      }
      if (!mounted) return;
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (_counter > 1) {
          setState(() => _counter -= 1);
        } else {
          _timer?.cancel();
          _begin(s);
        }
      });
    } catch (_) {
      if (mounted) setState(() => _error = 'Prüfung konnte nicht geladen werden. Bitte Internetverbindung prüfen.');
    }
  }

  Future<void> _begin(ModuleReady s) async {
    try {
      if (s.inProgress == null) await AppScope.read(context).exams.start(s.module.id);
      if (!mounted) return;
      if (widget.ref.module == 'hoeren') HoerenPage.launchedFromCountdown = widget.ref;
      context.go(Routes.exam(widget.ref));
    } catch (_) {
      if (mounted) setState(() => _error = 'Prüfung konnte nicht gestartet werden. Bitte Internetverbindung prüfen.');
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = _state;
    final name = moduleName(widget.ref.module);
    final String line;
    if (s is ModuleReady) {
      line = s.summary;
    } else if (s is ModuleUnavailable) {
      line = 'Dieses Modul ist bald verfügbar.';
    } else {
      line = '';
    }
    final resuming = s is ModuleReady && s.inProgress != null;
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Stack(
        children: [
          CustomPaint(painter: GoetheNotebookLinesPainter(), size: Size.infinite),
          Center(
            // Desktop: the same screen, scaled up.
            child: Transform.scale(
              scale: isDesktop(context) ? 1.35 : 1,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    resuming ? '$name wird fortgesetzt in...' : '$name beginnt in...',
                    style: const TextStyle(
                      fontFamily: serif,
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                      color: GoetheColors.inkSoft,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    _error ?? line,
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 14, color: _error != null ? GoetheColors.red : GoetheColors.inkFaint),
                  ),
                  const SizedBox(height: 30),
                  Container(
                    width: 160,
                    height: 160,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.5),
                      shape: BoxShape.circle,
                      border: Border.all(color: GoetheColors.inkFaint.withValues(alpha: 0.5), width: 2),
                      boxShadow: [
                        BoxShadow(color: Colors.black.withValues(alpha: 0.05), blurRadius: 20, offset: const Offset(0, 10)),
                      ],
                    ),
                    child: Center(
                      child: s is ModuleReady || s == null
                          ? Text(
                              '$_counter',
                              style: const TextStyle(
                                fontFamily: serif,
                                fontSize: 80,
                                fontWeight: FontWeight.w900,
                                color: GoetheColors.ink,
                              ),
                            )
                          : const Icon(Icons.hourglass_top_rounded, size: 56, color: GoetheColors.inkFaint),
                    ),
                  ),
                  const SizedBox(height: 50),
                  OutlinedButton(
                    onPressed: () {
                      _timer?.cancel();
                      context.go(_listRoute);
                    },
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: GoetheColors.accent, width: 1.5),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                      padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 14),
                    ),
                    child: const Text(
                      'Abbrechen',
                      style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.bold, fontSize: 16, letterSpacing: 1.0),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
