// Copied from the mobile app (almanca-sinav-app lib/screens/goethe_lesen_countdown_page.dart).
// Web changes: the module line comes from the content (Teile, minutes);
// at zero the attempt is started on the server (or the one in progress is
// continued) and the exam page opens; "Abbrechen" goes back to the exam list.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_run.dart';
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
  bool _freeEnd = false;
  Timer? _timer;

  /// telc C1: time left of the pause after the reading block (null: no pause).
  Duration? _pause;
  Timer? _pauseTimer;
  ModuleState? _state;
  String? _error;

  String get _listRoute => Routes.level(widget.ref.provider, widget.ref.level);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final auth = AppScope.read(context);
    if (!runMayStart(auth, widget.ref)) {
      // Not reached from the exam list in this tab (reload, bookmark): as in
      // the mobile app an exam always starts from its first module.
      await endRun(auth);
      if (mounted) context.go(_listRoute);
      return;
    }
    final pause = auth.run?.pauseMinutes ?? 0;
    if (pause > 0) {
      // telc C1: the pause after Leseverstehen + Sprachbausteine; it may be ended early.
      setState(() => _pause = Duration(minutes: pause));
      _pauseTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        final left = _pause! - const Duration(seconds: 1);
        if (left <= Duration.zero) {
          _endPause();
        } else {
          setState(() => _pause = left);
        }
      });
      return;
    }
    await _prepare();
  }

  void _endPause() {
    _pauseTimer?.cancel();
    AppScope.read(context).run?.pauseMinutes = 0;
    setState(() => _pause = null);
    _prepare();
  }

  Future<void> _prepare() async {
    final auth = AppScope.read(context);
    try {
      final s = await loadModuleState(auth, widget.ref);
      if (!mounted) return;
      setState(() => _state = s);
      if (s is ModuleLocked && auth.run != null && widget.ref.module != 'lesen') {
        // The free version (Lesen, Hören and Schreiben) is over.
        setState(() => _freeEnd = true);
        return;
      }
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
      // Sprechen: as in the mobile app the preparation page shows the
      // remaining speaking sessions ("LIMIT REACHED" at 0); a session is
      // taken only with START EXAM.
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
      if (mounted) setState(() => _error = 'The exam could not be loaded. Please check your internet connection.');
    }
  }

  Future<void> _begin(ModuleReady s) async {
    try {
      await beginModule(AppScope.read(context), widget.ref, s);
      if (!mounted) return;
      if (widget.ref.module == 'hoeren') HoerenPage.launchedFromCountdown = widget.ref;
      context.go(Routes.exam(widget.ref));
    } catch (_) {
      if (mounted) setState(() => _error = 'The exam could not be started. Please check your internet connection.');
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pauseTimer?.cancel();
    super.dispose();
  }

  Widget _pausePage() {
    final p = _pause!;
    final mm = p.inMinutes.toString().padLeft(2, '0');
    final ss = (p.inSeconds % 60).toString().padLeft(2, '0');
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Stack(
        children: [
          CustomPaint(painter: GoetheNotebookLinesPainter(), size: Size.infinite),
          Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Text('Pause',
                    style: TextStyle(fontFamily: serif, fontSize: 26, fontWeight: FontWeight.bold, color: GoetheColors.inkSoft)),
                const SizedBox(height: 10),
                Text('${moduleName(widget.ref.module)} beginnt nach der Pause.',
                    style: const TextStyle(fontSize: 14, color: GoetheColors.inkFaint)),
                const SizedBox(height: 26),
                Text('$mm:$ss',
                    style: const TextStyle(fontFamily: serif, fontSize: 64, fontWeight: FontWeight.w900, color: GoetheColors.ink)),
                const SizedBox(height: 36),
                ElevatedButton(
                  onPressed: _endPause,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: GoetheColors.ink,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                    padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 14),
                  ),
                  child: const Text('Pause beenden', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16, letterSpacing: 1.0)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = _state;
    final name = moduleName(widget.ref.module);
    final String line;
    if (s is ModuleReady) {
      line = s.summary;
    } else if (s is ModuleUnavailable) {
      line = 'This module is coming soon.';
    } else {
      line = '';
    }
    if (_freeEnd) return _freeEndPage();
    if (_pause != null) return _pausePage();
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
                    '$name beginnt in...',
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
                    onPressed: () async {
                      _timer?.cancel();
                      await endRun(AppScope.read(context));
                      if (context.mounted) context.go(_listRoute);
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

  /// After Hören of the free preview: the end of the free version, with the
  /// plans (the mobile app's paywall texts), the result of the free modules
  /// and the way back to the main menu.
  Widget _freeEndPage() {
    Widget button(String label, VoidCallback onTap, {bool primary = false}) => SizedBox(
          width: double.infinity,
          child: ElevatedButton(
            onPressed: onTap,
            style: ElevatedButton.styleFrom(
              backgroundColor: primary ? GoetheColors.ink : GoetheColors.paper,
              foregroundColor: primary ? Colors.white : GoetheColors.ink,
              padding: const EdgeInsets.symmetric(vertical: 16),
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: primary ? BorderSide.none : const BorderSide(color: GoetheColors.border, width: 2),
              ),
            ),
            child: Text(label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0)),
          ),
        );
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Stack(
        children: [
          CustomPaint(painter: GoetheNotebookLinesPainter(), size: Size.infinite),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 560),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const WebAccessPanel(
                          lead: 'You have reached the end of the free version. Subscribe to unlock all exams.'),
                      const SizedBox(height: 16),
                      button('SHOW MY RESULT', () => context.go(Routes.examResult(widget.ref)), primary: true),
                      const SizedBox(height: 12),
                      button('BACK TO MAIN MENU', () async {
                        await endRun(AppScope.read(context));
                        if (mounted) context.go(Routes.home);
                      }),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
