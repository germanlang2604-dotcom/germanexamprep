// Based on the mobile app's lib/screens/goethe_schreiben_page.dart: app bar
// with "Restzeit", module name and Teil circles, notebook-lined body, the
// task (situation, points, hints), the text field with umlaut buttons and a
// visible word counter, one button at the bottom.
// B2 web changes:
// - one 75-minute timer from started_at; Teil 1 ↔ Teil 2 freely; suggested
//   time 50 / 25 minutes; at zero the texts are handed in automatically;
// - official word count (white-space separated; numbers and abbreviations
//   are one word); under half of the target the hand-in dialog warns that
//   Aufgabenerfüllung gets 0 points;
// - no spell check, autocorrect or autocapitalize; pasting is blocked;
//   buttons for ä ö ü ß Ä Ö Ü; drafts saved every 10 seconds;
// - handing in starts the AI evaluation on the server (daily quota); the
//   result page waits for it;
// - desktop: task left, text right.
import 'dart:async';

import 'package:flutter/services.dart' show TextInputFormatter;
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/exam_repository.dart';
import '../exams/exam_session.dart' show SaveState;
import '../exams/exam_run.dart';
import '../exams/module_loader.dart';
import '../exams/schreiben_content.dart';
import '../exams/schreiben_session.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';
import '../widgets/paste_guard.dart';

class SchreibenPage extends StatelessWidget {
  const SchreibenPage({super.key, required this.ref});
  final ExamRef ref;

  @override
  Widget build(BuildContext context) => MobileGate(child: _Loader(ref: ref));
}

class _Loader extends StatefulWidget {
  const _Loader({required this.ref});
  final ExamRef ref;

  @override
  State<_Loader> createState() => _LoaderState();
}

class _LoaderState extends State<_Loader> {
  SchreibenSession? _session;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final AuthController auth = AppScope.read(context);
    try {
      final state = await loadModuleState(auth, widget.ref);
      if (!mounted) return;
      switch (state) {
        case ModuleUnavailable():
          setState(() => _message = 'This module is coming soon.');
        case ModuleLocked():
          await showWebAccessSheet(context);
          if (mounted) context.go(Routes.level(widget.ref.provider, widget.ref.level));
        case ModuleReady(inProgress: final a) when !runOwns(auth, widget.ref, a?.id):
          // Not started in this tab (reload, bookmark): as in the mobile app
          // nothing is resumed, the exam is over.
          await endRun(auth);
          if (mounted) context.go(Routes.level(widget.ref.provider, widget.ref.level));
        case ModuleReady():
          final s = state;
          if (s.schreiben == null) {
            setState(() => _message = 'This module is coming soon.');
            return;
          }
          final now = await auth.exams.serverNow();
          // Texts handed in earlier that are still waiting for their evaluation
          // (daily limit reached) are taken over, so they can be handed in again.
          final held = await auth.exams.heldTexts(s.module.id).catchError((Object _) => null);
          if (!mounted) return;
          final session = SchreibenSession(
            repo: auth.exams,
            content: s.schreiben!,
            attempt: s.inProgress!,
            clockOffset: now.difference(DateTime.now()),
          );
          final restored = held != null && session.restore(held);
          setState(() => _session = session);
          if (restored) {
            ScaffoldMessenger.maybeOf(context)?.showSnackBar(const SnackBar(
              content: Text('Your texts that were not scored yet (daily limit) have been restored. You can hand them in again.'),
              duration: Duration(seconds: 8),
            ));
          }
      }
    } catch (_) {
      if (mounted) setState(() => _message = 'The exam could not be loaded. Please check your internet connection.');
    }
  }

  @override
  void dispose() {
    _session?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = _session;
    if (s != null) return _SchreibenScreen(session: s, ref: widget.ref);
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Center(
        child: _message == null
            ? const CircularProgressIndicator(color: GoetheColors.accent)
            : Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(_message!, textAlign: TextAlign.center, style: const TextStyle(color: GoetheColors.inkSoft, fontSize: 16)),
                  const SizedBox(height: 20),
                  OutlinedButton(
                    onPressed: () => context.go(Routes.level(widget.ref.provider, widget.ref.level)),
                    child: const Text('Back', style: TextStyle(color: GoetheColors.accent)),
                  ),
                ]),
              ),
      ),
    );
  }
}

class _SchreibenScreen extends StatefulWidget {
  const _SchreibenScreen({required this.session, required this.ref});
  final SchreibenSession session;
  final ExamRef ref;

  @override
  State<_SchreibenScreen> createState() => _SchreibenScreenState();
}

class _SchreibenScreenState extends State<_SchreibenScreen> {
  late final Map<int, TextEditingController> _controllers;
  late final void Function() _removeGuard;
  final ScrollController _scroll = ScrollController();
  final ScrollController _taskScroll = ScrollController();
  bool _autoSubmitted = false;
  SaveState _lastSave = SaveState.saved;

  SchreibenSession get s => widget.session;

  @override
  void initState() {
    super.initState();
    _controllers = {for (final p in s.content.parts) p.teil: TextEditingController(text: s.texts[p.teil])};
    for (final e in _controllers.entries) {
      e.value.addListener(() => s.setText(e.key, e.value.text));
    }
    _removeGuard = installPasteGuard(onBlocked: _pasteBlocked, allowed: _pasteAllowed);
    s.addListener(_changed);
  }

  @override
  void dispose() {
    _removeGuard();
    s.removeListener(_changed);
    for (final c in _controllers.values) {
      c.dispose();
    }
    _scroll.dispose();
    _taskScroll.dispose();
    super.dispose();
  }

  void _changed() {
    if (s.timeUp && !_autoSubmitted && !s.submitting) {
      _autoSubmitted = true;
      _submit(auto: true);
    }
    if (s.saveState == SaveState.failed && _lastSave != SaveState.failed) {
      _snack('Failed to save! Retrying…', GoetheColors.red);
    }
    _lastSave = s.saveState;
    if (mounted) setState(() {});
  }

  /// Testers may paste (quick tests); everyone else writes by hand. The flag
  /// comes from web_my_access, the same source as the server's gate.tester.
  bool _pasteAllowed() => mounted && AppScope.read(context).isTester;

  DateTime _lastPasteSnack = DateTime(2000);
  void _pasteBlocked() {
    final now = DateTime.now();
    if (now.difference(_lastPasteSnack) < const Duration(seconds: 2)) return;
    _lastPasteSnack = now;
    _snack('Pasting is not allowed in the exam.', GoetheColors.red);
  }

  void _snack(String text, Color color) {
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(SnackBar(
        content: Text(text, style: const TextStyle(color: Colors.white)),
        backgroundColor: color,
        behavior: SnackBarBehavior.floating,
      ));
  }

  /// The furthest Teil reached with "FERTIG / NÄCHSTE AUFGABE" (index).
  int _maxVisited = 0;

  void _goTo(int index) {
    s.goTo(index);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      for (final c in [_scroll, _taskScroll]) {
        if (c.hasClients) c.jumpTo(0);
      }
    });
  }

  /// Teile whose safety cap stopped the last input (shows the warning).
  final Set<int> _atCap = {};

  void _capReached(int teil) {
    if (_atCap.add(teil)) setState(() {});
  }

  void _insert(int teil, String ch) {
    final c = _controllers[teil]!;
    final sel = c.selection;
    final text = c.text;
    final start = sel.start < 0 ? text.length : sel.start;
    final end = sel.end < 0 ? text.length : sel.end;
    final part = s.content.parts.firstWhere((p) => p.teil == teil);
    if (!part.fits(text.replaceRange(start, end, ch))) return _capReached(teil);
    c.value = TextEditingValue(
      text: text.replaceRange(start, end, ch),
      selection: TextSelection.collapsed(offset: start + ch.length),
    );
  }

  /// MODUL BEENDEN: warns when a Teil is under half of its target length.
  Future<void> _handIn() async {
    final short = s.tooShort;
    if (short.isNotEmpty) {
      final go = await showDialog<bool>(
            context: context,
            builder: (context) => AlertDialog(
              backgroundColor: GoetheColors.paper,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
              title: const Text('Text too short',
                  style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.red)),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final p in short)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text('Teil ${p.teil}: ${s.words(p.teil)} of at least ${p.minWords} words.',
                          style: const TextStyle(color: GoetheColors.inkSoft)),
                    ),
                  const SizedBox(height: 6),
                  const Text('With this text length, Aufgabenerfüllung is scored 0 points.',
                      style: TextStyle(color: GoetheColors.red, fontWeight: FontWeight.w700)),
                ],
              ),
              actions: [
                TextButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    child: const Text('Keep writing', style: TextStyle(color: Color(0xFF7A6E5E)))),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                      backgroundColor: GoetheColors.red, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
                  onPressed: () => Navigator.of(context).pop(true),
                  child: const Text('Hand in anyway', style: TextStyle(color: Colors.white)),
                ),
              ],
            ),
          ) ??
          false;
      if (!go) return;
    }
    await _submit();
  }

  /// As in the mobile app: Schreiben leads straight to the Sprechen
  /// preparation (no countdown); the evaluation runs on the server
  /// meanwhile and is shown with the result at the end.
  Future<void> _after(String attemptId) async {
    final auth = AppScope.read(context);
    ExamRef? next;
    ModuleState? state;
    try {
      next = await nextModule(auth, widget.ref);
      if (next != null) state = await loadModuleState(auth, next);
      if (next != null && state is ModuleReady && runMayStart(auth, next)) await beginModule(auth, next, state);
    } catch (_) {}
    if (!mounted) return;
    if (next == null) {
      context.go(Routes.examResult(widget.ref));
    } else if (state is ModuleReady && runOwns(auth, next, auth.run?.attempts[next.module])) {
      context.go(Routes.exam(next));
    } else {
      context.go(Routes.examIntro(next));
    }
  }

  Future<void> _submit({bool auto = false}) async {
    try {
      final res = await s.submit();
      if (!mounted) return;
      if (auto) _snack('Time is up. Your texts have been submitted.', GoetheColors.accent);
      await _after(res.id);
    } on SubmitException catch (e) {
      if (!mounted) return;
      if (e.alreadySubmitted) {
        await _after(s.attempt.id);
      } else if (e.quotaExceeded) {
        // The texts are kept on the server as a handed-in attempt waiting for
        // its evaluation; the exam goes on.
        await showSchreibenLimitDialog(context, e);
        if (mounted) await _after(s.attempt.id);
      } else {
        _snack('Submission failed. Please try again.', GoetheColors.red);
        if (auto) Timer(const Duration(seconds: 10), () => _submit(auto: true));
      }
    } catch (_) {
      if (!mounted) return;
      _snack('Submission failed. Please check your internet connection.', GoetheColors.red);
      if (auto) Timer(const Duration(seconds: 10), () => _submit(auto: true));
    }
  }

  Future<void> _handleBack() async {
    final leave = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            backgroundColor: GoetheColors.paper,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            title: const Text('Prüfung verlassen?',
                style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.red)),
            // The mobile app's dialog: leaving ends the exam.
            content: const Text('Ihre Antworten gehen verloren.', style: TextStyle(color: GoetheColors.inkSoft)),
            actions: [
              TextButton(
                  onPressed: () => Navigator.of(context).pop(false),
                  child: const Text('Abbrechen', style: TextStyle(color: Color(0xFF7A6E5E)))),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                    backgroundColor: GoetheColors.red, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
                onPressed: () => Navigator.of(context).pop(true),
                child: const Text('Verlassen', style: TextStyle(color: Colors.white)),
              ),
            ],
          ),
        ) ??
        false;
    if (leave && mounted) {
      await endRun(AppScope.read(context));
      if (mounted) context.go(Routes.home);
    }
  }

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    final last = s.teilIndex == s.content.parts.length - 1;
    // As in the mobile app: the button works on the Teil reached with it;
    // on any other Teil it reads "BEREITS ABGESCHLOSSEN".
    final retro = s.teilIndex != _maxVisited;
    final p = s.part;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (!didPop) await _handleBack();
      },
      child: Scaffold(
        backgroundColor: GoetheColors.bg,
        appBar: AppBar(
          title: Semantics(
            label: 'Restzeit ${_mmss(s.remaining)}',
            excludeSemantics: true,
            child: Text('Restzeit: ${_mmss(s.remaining)}',
                style: TextStyle(
                    fontFamily: serif,
                    fontWeight: FontWeight.w900,
                    color: s.remaining.inMinutes < 5 ? GoetheColors.red : GoetheColors.ink,
                    letterSpacing: 1.0)),
          ),
          centerTitle: true,
          backgroundColor: GoetheColors.bgLight,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: _handleBack),
          automaticallyImplyLeading: false,
          elevation: 0,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(110),
            child: Column(children: [
              const Divider(height: 1, color: GoetheColors.border, thickness: 1.5),
              const SizedBox(height: 16),
              const Text('Schreiben',
                  style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 18, color: GoetheColors.ink)),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (final (i, q) in s.content.parts.indexed)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: Semantics(
                        button: true,
                        selected: i == s.teilIndex,
                        label: 'Teil ${q.teil}, ${s.words(q.teil)} Wörter',
                        excludeSemantics: true,
                        onTap: () => _goTo(i),
                        child: GestureDetector(
                          onTap: () => _goTo(i),
                          child: Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: i == s.teilIndex ? GoetheColors.accent : Colors.transparent,
                              shape: BoxShape.circle,
                              border: Border.all(color: i == s.teilIndex ? GoetheColors.accent : GoetheColors.inkFaint, width: 1.5),
                            ),
                            child: Center(
                              child: Text('${q.teil}',
                                  style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 16,
                                      color: i == s.teilIndex ? Colors.white : GoetheColors.inkSoft)),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 12),
            ]),
          ),
        ),
        body: CustomPaint(
          painter: GoetheNotebookLinesPainter(),
          child: wide
              ? MediaQuery(
                  data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(1.15)),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 1400),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Expanded(
                          flex: 9,
                          child: SingleChildScrollView(
                              controller: _taskScroll, padding: const EdgeInsets.fromLTRB(28, 24, 28, 32), child: _task(p)),
                        ),
                        const VerticalDivider(width: 1.5, thickness: 1.5, color: GoetheColors.border),
                        Expanded(
                          flex: 11,
                          child: SingleChildScrollView(
                              controller: _scroll, padding: const EdgeInsets.fromLTRB(28, 24, 28, 32), child: _editor(p, wide: true)),
                        ),
                      ]),
                    ),
                  ),
                )
              : SingleChildScrollView(
                  controller: _scroll,
                  padding: const EdgeInsets.all(20),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 820),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [_task(p), _editor(p)]),
                    ),
                  ),
                ),
        ),
        bottomNavigationBar: Container(
          decoration: const BoxDecoration(
            color: GoetheColors.bgLight,
            border: Border(top: BorderSide(color: GoetheColors.border, width: 1.5)),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: SafeArea(
            child: Center(
              heightFactor: 1,
              child: ConstrainedBox(
                constraints: BoxConstraints(maxWidth: wide ? 1360 : 820),
                child: SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: retro
                          ? GoetheColors.inkFaint
                          : last
                              ? GoetheColors.red
                              : GoetheColors.ink,
                      disabledBackgroundColor: GoetheColors.inkFaint,
                      disabledForegroundColor: Colors.white70,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      elevation: 0,
                    ),
                    onPressed: s.submitting || retro
                        ? null
                        : last
                            ? _handIn
                            : () {
                                setState(() => _maxVisited = s.teilIndex + 1);
                                _goTo(s.teilIndex + 1);
                              },
                    child: Text(
                      s.submitting
                          ? 'WIRD ABGEGEBEN…'
                          : retro
                              ? 'BEREITS ABGESCHLOSSEN'
                              : last
                                  ? 'MODUL BEENDEN / KEINE RÜCKKEHR'
                                  : 'FERTIG / NÄCHSTE AUFGABE',
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// telc: tasks A and B to choose from, then the chosen letter task.
  Widget _telcTask(SchreibenPart p) {
    final c = s.content;
    final chosen = c.task(s.choice);
    Widget ad(SchreibenTask t) => Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          margin: const EdgeInsets.only(bottom: 12),
          decoration: BoxDecoration(
            color: GoetheColors.accent.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: GoetheColors.accent.withValues(alpha: 0.35)),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(t.adTitle, style: const TextStyle(fontFamily: serif, fontSize: 17, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
            if (t.adSlogan.isNotEmpty) Text(t.adSlogan, style: const TextStyle(fontSize: 13.5, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft)),
            const SizedBox(height: 6),
            Text(t.adBody, style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.45)),
            if (t.adPrice.isNotEmpty || t.adEmail.isNotEmpty || t.adWeb.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text([t.adPrice, t.adEmail, t.adWeb].where((x) => x.isNotEmpty).join(' · '),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: GoetheColors.inkSoft)),
            ],
          ]),
        );
    // telc C1: the situation's task and the two quotes (first ideas).
    Widget quotes(SchreibenTask t) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t.task, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.45)),
          const SizedBox(height: 8),
          for (final q in t.quotes)
            Padding(
              padding: const EdgeInsets.only(bottom: 6, left: 8),
              child: Text(q, style: const TextStyle(fontSize: 14, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft, height: 1.5)),
            ),
          const SizedBox(height: 8),
        ]);
    String name(SchreibenTask t) => t.isThema ? 'Thema ${t.key}' : 'Aufgabe ${t.key}';
    if (chosen == null) {
      final pick = c.tasks.any((t) => t.isThema) ? 'Wählen Sie Thema 1 oder Thema 2.' : 'Wählen Sie Aufgabe A oder Aufgabe B.';
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        GoetheSectionHeader(title: 'Schriftlicher Ausdruck', subtitle: c.general.isEmpty ? pick : c.general),
        for (final t in c.tasks) ...[
          Text('${name(t)} — ${t.type}',
              style: const TextStyle(fontFamily: serif, fontSize: 16, fontWeight: FontWeight.bold, color: GoetheColors.accent)),
          const SizedBox(height: 6),
          Text(t.intro, style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.45)),
          const SizedBox(height: 8),
          if (t.isThema) quotes(t) else ad(t),
          Align(
            alignment: Alignment.centerLeft,
            child: ElevatedButton(
              key: ValueKey('choose-${t.key}'),
              onPressed: () => s.choose(t.key),
              style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.ink, foregroundColor: Colors.white),
              child: Text('${name(t).toUpperCase()} WÄHLEN'),
            ),
          ),
          const SizedBox(height: 22),
        ],
      ]);
    }
    if (chosen.isThema) {
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        GoetheSectionHeader(title: '${name(chosen)} — ${chosen.type}', subtitle: chosen.intro),
        quotes(chosen),
        Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Text('Zeit: ${c.durationMinutes} Minuten · Ziel: ${p.targetLabel}', style: const TextStyle(fontSize: 12.5, color: GoetheColors.inkFaint)),
        ),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      GoetheSectionHeader(title: 'Aufgabe ${chosen.key} — ${chosen.type}', subtitle: chosen.intro),
      ad(chosen),
      Text(chosen.task, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.45)),
      const SizedBox(height: 6),
      Text(chosen.pointsRule, style: const TextStyle(fontSize: 13.5, color: GoetheColors.inkSoft, height: 1.45)),
      const SizedBox(height: 8),
      for (final pt in chosen.points)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('• ', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: GoetheColors.accent)),
            Expanded(child: Text(pt, style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.5))),
          ]),
        ),
      if (chosen.planning.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: 4, bottom: 10),
          child: Text(chosen.planning,
              style: const TextStyle(fontSize: 13, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft, height: 1.5)),
        ),
      Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Text('Zeit: ${c.durationMinutes} Minuten · Ziel: ${p.targetLabel}', style: const TextStyle(fontSize: 12.5, color: GoetheColors.inkFaint)),
      ),
    ]);
  }

  Widget _task(SchreibenPart p) {
    if (s.content.choice) return _telcTask(p);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        GoetheSectionHeader(
          title: 'Schreiben Teil ${p.teil} — ${p.typeLabel}',
          subtitle: '${p.situation}${p.recipient != null ? '\nAn: ${p.recipient}' : ''}',
        ),
        if (p.title.isNotEmpty)
          Container(
            key: const ValueKey('schreiben-topic'),
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            margin: const EdgeInsets.only(bottom: 14),
            decoration: BoxDecoration(
              color: GoetheColors.accent.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: GoetheColors.accent.withValues(alpha: 0.35)),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.title,
                  style: const TextStyle(fontFamily: serif, fontSize: 17, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
              if (p.question.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(p.question, style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.4)),
              ],
            ]),
          ),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          margin: const EdgeInsets.only(bottom: 14),
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.55),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: GoetheColors.border),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Schreiben Sie über diese Punkte:',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: GoetheColors.accent)),
            const SizedBox(height: 8),
            for (final pt in p.points)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('• ', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: GoetheColors.accent)),
                  Expanded(child: Text(pt, style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.5))),
                ]),
              ),
          ]),
        ),
        if (p.hints.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(p.hints,
                style: const TextStyle(fontSize: 13, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft, height: 1.5)),
          ),
        Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Text('Empfohlene Zeit: ca. ${p.suggestedMin} Minuten · Ziel: ${p.targetLabel}',
              style: const TextStyle(fontSize: 12.5, color: GoetheColors.inkFaint)),
        ),
      ],
    );
  }

  Widget _editor(SchreibenPart p, {bool wide = false}) {
    // telc: the text field appears once a task is chosen.
    if (s.content.choice && s.choice == null) return const SizedBox.shrink();
    final words = s.words(p.teil);
    final below = words > 0 && words < p.minWords;
    final text = _controllers[p.teil]!.text;
    // As in the mobile app: the counter shows the maximum and turns red at it.
    final atCap = words >= p.maxWords || text.length >= p.maxChars;
    if (!atCap) _atCap.remove(p.teil);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          label: 'Text Teil ${p.teil}',
          textField: true,
          child: TextField(
            key: ValueKey('text-${p.teil}'),
            controller: _controllers[p.teil],
            minLines: wide ? 18 : 14,
            maxLines: null,
            keyboardType: TextInputType.multiline,
            autocorrect: false,
            enableSuggestions: false,
            enableIMEPersonalizedLearning: false,
            spellCheckConfiguration: const SpellCheckConfiguration.disabled(),
            textCapitalization: TextCapitalization.none,
            smartDashesType: SmartDashesType.disabled,
            smartQuotesType: SmartQuotesType.disabled,
            inputFormatters: [
              NoPasteFormatter(onBlocked: _pasteBlocked, allowed: _pasteAllowed),
              _CapFormatter(p, onBlocked: () => _capReached(p.teil)),
            ],
            contextMenuBuilder: (context, state) => AdaptiveTextSelectionToolbar.buttonItems(
              anchors: state.contextMenuAnchors,
              buttonItems: _pasteAllowed()
                  ? state.contextMenuButtonItems
                  : state.contextMenuButtonItems.where((b) => b.type != ContextMenuButtonType.paste).toList(),
            ),
            style: const TextStyle(fontSize: 16, height: 1.55, color: GoetheColors.ink),
            decoration: InputDecoration(
              hintText: 'Schreiben Sie hier Ihren Text...',
              hintStyle: const TextStyle(color: GoetheColors.inkFaint),
              filled: true,
              fillColor: Colors.white,
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: GoetheColors.border, width: 2),
              ),
              focusedBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
                borderSide: const BorderSide(color: GoetheColors.accent, width: 2),
              ),
              contentPadding: const EdgeInsets.all(20),
            ),
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [for (final ch in const ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü']) _charButton(p.teil, ch)],
              ),
            ),
            Semantics(
              liveRegion: true,
              child: Text('$words / max. ${p.maxWords} Wörter',
                  style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: below || atCap ? GoetheColors.red : GoetheColors.inkSoft)),
            ),
          ],
        ),
        const SizedBox(height: 6),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Ziel: ${p.targetLabel}', style: const TextStyle(fontSize: 12, color: GoetheColors.inkFaint)),
            Text(
              switch (s.saveState) {
                SaveState.saving => 'Saving…',
                SaveState.failed => 'Not saved',
                SaveState.saved => 'Saved',
              },
              style: TextStyle(fontSize: 12, color: s.saveState == SaveState.failed ? GoetheColors.red : GoetheColors.inkFaint),
            ),
          ],
        ),
        if (atCap && _atCap.contains(p.teil))
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Semantics(
              liveRegion: true,
              child: Text(
                // The mobile app's message (goethe_schreiben_page.dart).
                'Das Wortlimit ist erreicht. Weiterer Text wird nicht übernommen.',
                style: const TextStyle(fontSize: 12, color: GoetheColors.red, fontWeight: FontWeight.bold, height: 1.4),
              ),
            ),
          ),
        if (below)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              'Achtung: Weniger als die Hälfte der Zielwortzahl (${p.targetWords} Wörter) — '
              'die Aufgabe kann mit 0 Punkten bewertet werden.',
              style: const TextStyle(fontSize: 12, color: GoetheColors.red, height: 1.4),
            ),
          ),
        const SizedBox(height: 40),
      ],
    );
  }

  Widget _charButton(int teil, String ch) => Semantics(
        button: true,
        label: 'Insert $ch',
        excludeSemantics: true,
        onTap: () => _insert(teil, ch),
        child: GestureDetector(
          onTap: () => _insert(teil, ch),
          child: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: GoetheColors.bgLight,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: GoetheColors.border),
            ),
            child: Center(
              child: Text(ch, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
            ),
          ),
        ),
      );
}

String _mmss(Duration d) =>
    '${d.inMinutes.toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

/// Stops input beyond the Teil's safety cap (words or characters): the edit
/// is not taken and [onBlocked] shows the warning. Deleting always works.
class _CapFormatter extends TextInputFormatter {
  _CapFormatter(this.part, {required this.onBlocked});
  final SchreibenPart part;
  final VoidCallback onBlocked;

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    if (newValue.text.length <= oldValue.text.length || part.fits(newValue.text)) return newValue;
    onBlocked();
    return oldValue;
  }
}

