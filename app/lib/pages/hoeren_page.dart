// Based on the mobile app's lib/screens/goethe_horen_page.dart: app bar,
// module name and Teil circles, notebook-lined body, the audio card and the
// mobile Goethe task widgets (richtig/falsch, option tiles, speaker picker).
// Navigation as in the mobile app:
// - one recording per Teil (horen_teil1…4.m4a). The narrator, reading times,
//   signals and the second playback of Teil 2 and 4 are inside the file; it
//   starts when the Teil is entered and plays once to its end; nothing
//   happens when it ends;
// - "Restzeit" (40 minutes); when it is over the module is handed in;
// - the Teil circles open any Teil at any time; the recording keeps playing;
//   tasks of every Teil can be answered at any time;
// - "FERTIG / NÄCHSTER TEIL" works at any time on the Teil reached, also
//   while its recording plays: it stops it and starts the next Teil's; on
//   another Teil the button reads "BEREITS ABGESCHLOSSEN"; on the last Teil
//   "MODUL BEENDEN / KEINE RÜCKKEHR" hands in at once;
// B2 web changes:
// - no pause, seeking or speed; volume only; the recording is downloaded
//   completely before it starts;
// - a reload plays the recording of the Teil reached again from its
//   beginning (answers kept);
// - a recording that is not uploaded yet: "Audio not available yet" and
//   "Erneut versuchen"; the button still leads on;
// - data: web_attempts (answers + progress) and web-submit; desktop shows the
//   audio card left and the tasks right.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/exam_repository.dart';
import '../exams/exam_session.dart' show SaveState;
import '../exams/hoeren_content.dart';
import '../exams/hoeren_flow.dart';
import '../exams/hoeren_session.dart';
import '../exams/exam_run.dart';
import '../exams/module_loader.dart';
import '../exams/web_audio.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';

class HoerenPage extends StatelessWidget {
  const HoerenPage({super.key, required this.ref});
  final ExamRef ref;

  /// Set by the countdown just before it opens the page: the Teil then
  /// starts at once (the tap that led here lets the browser play audio).
  /// Opened any other way (reload, link), the page asks for a tap first.
  static ExamRef? launchedFromCountdown;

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
  HoerenSession? _session;
  String? _message;
  bool _autoStart = false;

  @override
  void initState() {
    super.initState();
    _autoStart = HoerenPage.launchedFromCountdown == widget.ref;
    HoerenPage.launchedFromCountdown = null;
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
          if (s.hoeren == null) {
            setState(() => _message = 'This module is coming soon.');
            return;
          }
          final serverNow = await auth.exams.serverNow();
          if (!mounted) return;
          setState(() => _session = HoerenSession(
                repo: auth.exams,
                content: s.hoeren!,
                attempt: s.inProgress!,
                clockOffset: serverNow.difference(DateTime.now()),
              ));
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
    if (s != null) return _HoerenScreen(session: s, ref: widget.ref, autoStart: _autoStart);
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Center(
        child: _message == null
            ? const CircularProgressIndicator(color: GoetheColors.accent)
            : Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(_message!, textAlign: TextAlign.center, style: const TextStyle(color: GoetheColors.inkSoft, fontSize: 16)),
                    const SizedBox(height: 20),
                    OutlinedButton(
                      onPressed: () => context.go(Routes.level(widget.ref.provider, widget.ref.level)),
                      child: const Text('Back', style: TextStyle(color: GoetheColors.accent)),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}

class _HoerenScreen extends StatefulWidget {
  const _HoerenScreen({required this.session, required this.ref, required this.autoStart});
  final HoerenSession session;
  final ExamRef ref;
  final bool autoStart;

  @override
  State<_HoerenScreen> createState() => _HoerenScreenState();
}

class _HoerenScreenState extends State<_HoerenScreen> {
  late final HoerenFlow flow;
  final ScrollController _scroll = ScrollController();
  final ScrollController _taskScroll = ScrollController();
  bool _started = false;
  Timer? _retry;
  Timer? _clock;

  /// The Teil shown (circles can open any Teil); the recording belongs to
  /// [HoerenFlow.teil], the furthest Teil reached.
  late int _view = s.teil;
  SaveState _lastSave = SaveState.saved;

  HoerenSession get s => widget.session;
  HoerenContent get content => s.content;

  @override
  void initState() {
    super.initState();
    flow = HoerenFlow(content: content, load: loadWebAudio, onTeilStart: s.enterTeil)..addListener(_changed);
    s.addListener(_changed);
    _clock = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    if (widget.autoStart) _start();
  }

  void _tick() {
    if (!mounted) return;
    if (s.remaining == Duration.zero && !s.submitting) {
      _finish(auto: true);
    } else {
      setState(() {});
    }
  }

  void _start() {
    unlockWebAudio(); // inside the tap (or right after the countdown)
    setState(() {
      _started = true;
      _view = s.teil;
    });
    unawaited(flow.start(fromTeil: s.teil));
  }

  void _show(int teil) {
    setState(() => _view = teil);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      for (final c in [_scroll, _taskScroll]) {
        if (c.hasClients) c.jumpTo(0);
      }
    });
  }

  /// "FERTIG / NÄCHSTER TEIL": also while the recording plays (it stops).
  void _next() {
    unlockWebAudio(); // inside the tap
    if (!_started) setState(() => _started = true);
    _show(flow.teil + 1);
    unawaited(flow.next());
  }

  /// "MODUL BEENDEN" or time up: the recording stops, the answers are handed in.
  void _finish({bool auto = false}) {
    flow.stop();
    _clock?.cancel();
    unawaited(_submit(auto: auto));
  }

  void _changed() {
    if (s.saveState == SaveState.failed && _lastSave != SaveState.failed) {
      _snack('Failed to save! Retrying…', GoetheColors.red);
    }
    _lastSave = s.saveState;
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _retry?.cancel();
    _clock?.cancel();
    flow.removeListener(_changed);
    s.removeListener(_changed);
    flow.dispose();
    _scroll.dispose();
    _taskScroll.dispose();
    super.dispose();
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

  Future<void> _submit({bool auto = false}) async {
    _retry?.cancel();
    _retry = null;
    final AuthController auth = AppScope.read(context);
    try {
      final res = await s.submit();
      if (!mounted) return;
      await _after(auth, res.id);
    } on SubmitException catch (e) {
      if (!mounted) return;
      if (e.alreadySubmitted) {
        await _after(auth, s.attempt.id);
      } else {
        _snack('Submission failed. Retrying…', GoetheColors.red);
        _retry = Timer(const Duration(seconds: 10), () => _submit(auto: auto));
      }
    } catch (_) {
      if (!mounted) return;
      _snack('Submission failed. Please check your internet connection. Retrying…', GoetheColors.red);
      _retry = Timer(const Duration(seconds: 10), () => _submit(auto: auto));
    }
  }

  Future<void> _after(AuthController auth, String attemptId) async {
    ExamRef? next;
    try {
      next = await nextModule(auth, widget.ref);
    } catch (_) {}
    if (!mounted) return;
    // As in the mobile app: straight on to the next module's countdown
    // (a locked one shows the end of the free preview there).
    context.go(next != null ? Routes.examIntro(next) : Routes.examResult(widget.ref));
  }

  Future<void> _handleBack() async {
    final bool leave = await showDialog<bool>(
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

  // ---------------------------------------------------------------- status

  String get _restzeit {
    final r = s.remaining;
    return '${r.inMinutes.toString().padLeft(2, '0')}:${(r.inSeconds % 60).toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    final bool isLastTeil = _view == content.parts.length;
    final bool isRetroTeil = _view != flow.teil;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (!didPop) await _handleBack();
      },
      child: Scaffold(
        backgroundColor: GoetheColors.bg,
        appBar: AppBar(
          title: Semantics(
            label: 'Restzeit $_restzeit',
            excludeSemantics: true,
            child: Text(
              'Restzeit: $_restzeit',
              style: TextStyle(
                fontFamily: serif,
                fontWeight: FontWeight.w900,
                color: s.remaining.inMinutes < 5 ? GoetheColors.red : GoetheColors.ink,
                letterSpacing: 1.0,
              ),
            ),
          ),
          centerTitle: true,
          backgroundColor: GoetheColors.bgLight,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: _handleBack),
          automaticallyImplyLeading: false,
          elevation: 0,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(110),
            child: Column(
              children: [
                const Divider(height: 1, color: GoetheColors.border, thickness: 1.5),
                const SizedBox(height: 16),
                const Text('Hören',
                    style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 18, color: GoetheColors.ink)),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (final p in content.parts)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        child: _TeilCircle(
                          teil: p.teil,
                          selected: p.teil == _view,
                          onTap: _started ? () => _show(p.teil) : null,
                          label: 'Teil ${p.teil}, ${s.answeredIn(p)} of ${p.itemIds.length} answered',
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
              ],
            ),
          ),
        ),
        body: CustomPaint(
          painter: GoetheNotebookLinesPainter(),
          child: !_started ? _startCard() : (wide ? _desktop(context) : _phone()),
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
                      backgroundColor: isRetroTeil
                          ? GoetheColors.inkFaint
                          : isLastTeil
                              ? GoetheColors.red
                              : GoetheColors.ink,
                      disabledBackgroundColor: GoetheColors.inkFaint,
                      disabledForegroundColor: Colors.white70,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      elevation: 0,
                    ),
                    onPressed: !_started || isRetroTeil || s.submitting
                        ? null
                        : isLastTeil
                            ? _finish
                            : _next,
                    child: Text(
                        s.submitting || flow.phase == HoerenPhase.done
                            ? 'WIRD ABGEGEBEN…'
                            : isRetroTeil
                                ? 'BEREITS ABGESCHLOSSEN'
                                : isLastTeil
                                    ? 'MODUL BEENDEN / KEINE RÜCKKEHR'
                                    : 'FERTIG / NÄCHSTER TEIL',
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0)),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// Opened by a reload or link: one tap starts the Teil again (browsers
  /// only play audio after a tap).
  Widget _startCard() {
    final resume = s.teil > 1 || s.answers.isNotEmpty;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: GoetheInfoCard(
            title: resume ? 'Hören Teil ${s.teil} starts again' : 'Hören',
            body: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  resume
                      ? 'The connection was lost or the page was reloaded. The recording of Teil ${s.teil} starts again from the beginning. '
                          'Your answers so far are saved.'
                      : 'The recordings play without pauses. You can only change the volume.',
                  style: GoetheInfoCard.textStyle,
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _start,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: GoetheColors.accent,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    child: Text(resume ? 'START TEIL ${s.teil}' : 'START HÖREN',
                        style: const TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.0)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _phone() => SingleChildScrollView(
        controller: _scroll,
        padding: const EdgeInsets.all(20),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 820),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [..._intro(), ..._tasks()],
            ),
          ),
        ),
      );

  /// Desktop: Teil header, audio card (and Teil 3 speakers) left; tasks right.
  Widget _desktop(BuildContext context) {
    Widget pane(ScrollController c, List<Widget> children, {bool stretch = false}) => Scrollbar(
          controller: c,
          child: SingleChildScrollView(
            controller: c,
            padding: const EdgeInsets.fromLTRB(28, 24, 28, 32),
            child: Column(
              crossAxisAlignment: stretch ? CrossAxisAlignment.stretch : CrossAxisAlignment.start,
              children: children,
            ),
          ),
        );
    return MediaQuery(
      data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(desktopTextScale)),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1400),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(flex: 9, child: pane(_scroll, _intro())),
              const VerticalDivider(width: 1.5, thickness: 1.5, color: GoetheColors.border),
              Expanded(flex: 11, child: pane(_taskScroll, _tasks(), stretch: true)),
            ],
          ),
        ),
      ),
    );
  }

  HoerenPart get _part => content.parts[_view - 1];

  /// As in the mobile app: answering on a Teil other than the one reached
  /// shows the "saved" note.
  void _answer(String id, String? v) {
    s.setAnswer(id, v);
    if (_view != flow.teil) showGoetheSavedSnack(context);
  }

  List<Widget> _intro() {
    final p = _part;
    return [
      GoetheSectionHeader(
        title: 'Hören Teil ${p.teil}',
        subtitle: '${p.instructions}\nAufgaben ${p.range}',
      ),
      if (p.readingNote.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Text(p.readingNote, style: const TextStyle(fontSize: 13, color: GoetheColors.inkSoft, fontStyle: FontStyle.italic)),
        ),
      _AudioCard(flow: flow, part: p),
      if (p.speakers.isNotEmpty) ...[
        const SizedBox(height: 4),
        for (final sp in p.speakers) _SpeakerCard(speaker: sp),
      ],
      // telc C1 Teil 1: the statements a–j.
      if (p.statements.isNotEmpty)
        GoetheInfoCard(
          title: 'Aussagen',
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final st in p.statements)
                Opacity(
                  opacity: _usedBy(p, st.key) == null ? 1 : .45,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 24,
                          child: Text(st.key.toUpperCase(),
                              style: const TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.accent, fontSize: 13.5)),
                        ),
                        Expanded(child: Text(st.text, style: GoetheInfoCard.textStyle)),
                        if (_usedBy(p, st.key) != null)
                          Text('  → ${_usedBy(p, st.key)}',
                              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: GoetheColors.inkSoft)),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      // telc C1 Teil 3: the hand-out slides; a gap shows the note written for it.
      for (final (i, sl) in p.slides.indexed)
        GoetheInfoCard(
          title: 'Folie ${i + 1}${sl.title.isEmpty ? '' : '  ·  ${sl.title}'}',
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final l in sl.lines)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: l.gap == null
                      ? Text(l.text ?? '', style: GoetheInfoCard.textStyle)
                      : Text('(${l.gap})  ${s.answers[l.gap!]?.trim().isNotEmpty == true ? s.answers[l.gap!] : '…………………'}',
                          style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: s.answers[l.gap!] == null ? GoetheColors.accent : GoetheColors.accentDark,
                              fontSize: 14)),
                ),
            ],
          ),
        ),
    ];
  }

  /// telc C1 Teil 1: the item that already uses statement [key] (each statement once), except [except].
  String? _usedBy(HoerenPart p, String key, {String? except}) {
    for (final id in p.itemIds) {
      if (id != except && s.answers[id] == key) return id;
    }
    return null;
  }

  List<Widget> _tasks() {
    final p = _part;
    final open = s.canAnswer(p.itemIds.first);
    Widget box(HoerenItem i, {String? badge, bool current = false}) {
      final selected = s.answers[i.id];
      final Widget child = switch (i.kind) {
        'rf' => GoetheRFTile(
            value: selected,
            semanticsPrefix: 'Aufgabe ${i.id}',
            onChanged: (v) => _answer(i.id, v),
          ),
        'match' => GoetheZuordnungDropdown(
            currentValue: selected,
            options: [for (final st in p.statements) st.key],
            labels: {for (final st in p.statements) st.key: st.text},
            usedBy: {
              for (final st in p.statements)
                if (_usedBy(p, st.key, except: i.id) != null) st.key: _usedBy(p, st.key, except: i.id)!,
            },
            semanticsLabel: '${i.text}, Aufgabe ${i.id}',
            onChanged: (v) => _answer(i.id, v),
          ),
        'notes' => _NoteField(
            key: ValueKey('note-${i.id}'),
            id: i.id,
            initial: selected ?? '',
            onChanged: (v) => _answer(i.id, v.trim().isEmpty ? null : v),
          ),
        'who' => GoetheSprecherPicker(
            // Text labels (name and role) instead of pictures; the keys a/b/c stay the answers.
            sprecher: [for (final sp in p.speakers) {'label': sp.key, 'name': sp.optionLabel}],
            value: selected,
            semanticsPrefix: 'Aufgabe ${i.id}',
            onChanged: (v) => _answer(i.id, v),
          ),
        _ => Column(
            children: [
              for (final o in i.options)
                GoetheOptionTile(
                  label: o.key,
                  text: o.text,
                  isSelected: selected == o.key,
                  semanticsLabel: 'Aufgabe ${i.id}: ${o.key}',
                  onTap: () => _answer(i.id, o.key),
                ),
            ],
          ),
      };
      final b = GoetheQuestionBox(id: i.id, question: i.text, badge: badge, child: child);
      // Same widget tree whether or not the box is marked (keeps the tasks
      // stable for assistive technology while the flow runs).
      return DecoratedBox(
        key: ValueKey('task-${i.id}'),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          boxShadow: [BoxShadow(color: GoetheColors.accent.withValues(alpha: current ? 0.18 : 0), blurRadius: 12)],
        ),
        child: IgnorePointer(ignoring: !open, child: b),
      );
    }

    if (p.texts.isNotEmpty) {
      // Teil 1: tasks grouped by text (the five texts follow one another in the recording).
      return [
        for (final t in p.texts)
          for (final i in t.items)
            box(i, badge: 'Text ${t.id}'),
      ];
    }
    return [
      // Goethe C1 Teil 3: the discussion is heard in four Abschnitte.
      for (final i in p.items) box(i, badge: i.section == null ? null : 'Abschnitt ${i.section}'),
    ];
  }
}

class _TeilCircle extends StatelessWidget {
  const _TeilCircle({required this.teil, required this.selected, required this.onTap, required this.label});
  final int teil;
  final bool selected;
  final VoidCallback? onTap;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        selected: selected,
        excludeSemantics: true,
        onTap: onTap,
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: selected ? GoetheColors.accent : Colors.transparent,
              shape: BoxShape.circle,
              border: Border.all(color: selected ? GoetheColors.accent : GoetheColors.inkFaint, width: 1.5),
            ),
            child: Center(
              child: Text('$teil',
                  style: TextStyle(
                      fontWeight: FontWeight.bold, fontSize: 16, color: selected ? Colors.white : GoetheColors.inkSoft)),
            ),
          ),
        ),
      );
}

/// The mobile audio tracker, with the official flow: what happens now, the
/// progress of the recording and the volume (the only control).
class _AudioCard extends StatelessWidget {
  const _AudioCard({required this.flow, required this.part});
  final HoerenFlow flow;
  final HoerenPart part;

  String _fmt(Duration d) => '${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) {
    // As in the mobile app the tracker shows the one player, whichever Teil is open.
    final playing = flow.phase == HoerenPhase.playing;
    final total = flow.duration.inMilliseconds;
    final progress = playing && total > 0 ? (flow.position.inMilliseconds / total).clamp(0.0, 1.0) : 0.0;
    final String headline = switch (flow.phase) {
      HoerenPhase.loading => 'Loading audio…',
      HoerenPhase.missing => 'Audio not available yet',
      HoerenPhase.playing => 'Teil ${flow.teil}: Die Aufnahme läuft. Folgen Sie den Anweisungen in der Aufnahme.',
      HoerenPhase.blocked => 'Tap “Start audio”.',
      HoerenPhase.ended => 'Teil ${flow.teil}: Die Aufnahme ist zu Ende.',
      HoerenPhase.done => 'Ihre Antworten werden abgegeben.',
      HoerenPhase.idle => '',
    };
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 20),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: GoetheColors.border, width: 2),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.05), blurRadius: 10, offset: const Offset(0, 4))],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            liveRegion: true,
            child: Text(headline,
                style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                    color: flow.phase == HoerenPhase.missing ? GoetheColors.red : GoetheColors.ink)),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              const Icon(Icons.volume_up_rounded, color: GoetheColors.accent, size: 28),
              const SizedBox(width: 16),
              Expanded(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(4),
                  child: LinearProgressIndicator(
                    value: progress,
                    backgroundColor: GoetheColors.bgLight,
                    color: GoetheColors.accent,
                    minHeight: 8,
                  ),
                ),
              ),
              const SizedBox(width: 16),
              Text(playing ? '${_fmt(flow.position)} / ${_fmt(flow.duration)}' : '–:– / –:–',
                  style: const TextStyle(fontWeight: FontWeight.bold, fontFamily: 'monospace', color: GoetheColors.ink)),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              const Text('Volume', style: TextStyle(fontSize: 12, color: GoetheColors.inkSoft)),
              Expanded(
                child: Semantics(
                  label: 'Volume',
                  child: Slider(
                    value: flow.volume,
                    onChanged: flow.setVolume,
                    activeColor: GoetheColors.accent,
                    inactiveColor: GoetheColors.border,
                  ),
                ),
              ),
            ],
          ),
          Text(
            part.plays >= 2 ? 'Sie hören diesen Teil zweimal.' : 'Sie hören diesen Teil einmal.',
            style: const TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: GoetheColors.inkFaint),
          ),
          if (flow.phase == HoerenPhase.blocked) ...[
            const SizedBox(height: 12),
            ElevatedButton.icon(
              onPressed: () {
                unlockWebAudio();
                flow.resumeAudio();
              },
              icon: const Icon(Icons.play_arrow_rounded, color: Colors.white),
              label: const Text('Start audio', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.accent),
            ),
          ],
          if (flow.phase == HoerenPhase.missing) ...[
            const SizedBox(height: 8),
            Text('Missing: ${flow.missingFiles.join(', ')}', style: const TextStyle(fontSize: 12, color: GoetheColors.inkSoft)),
            const SizedBox(height: 10),
            Wrap(
              spacing: 10,
              runSpacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () => unawaited(flow.retry()),
                  child: const Text('Try again', style: TextStyle(color: GoetheColors.accent)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Teil 3: a speaker with key, name and role (Goethe B2 has no pictures).
class _SpeakerCard extends StatelessWidget {
  const _SpeakerCard({required this.speaker});
  final HoerenSpeaker speaker;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: GoetheColors.border),
        ),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              alignment: Alignment.center,
              decoration: const BoxDecoration(color: GoetheColors.bgLight, shape: BoxShape.circle),
              child: Text(speaker.key.toUpperCase(),
                  style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.w900, fontSize: 16, color: GoetheColors.accent)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(speaker.name,
                      style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 15, color: GoetheColors.ink)),
                  if (speaker.role.isNotEmpty)
                    Text(speaker.role, style: const TextStyle(fontSize: 13, color: GoetheColors.inkSoft)),
                ],
              ),
            ),
          ],
        ),
      );
}


/// telc C1 Hören Teil 3: a short note for one slide gap (at most 160 characters).
class _NoteField extends StatefulWidget {
  const _NoteField({super.key, required this.id, required this.initial, required this.onChanged});
  final String id;
  final String initial;
  final ValueChanged<String> onChanged;

  @override
  State<_NoteField> createState() => _NoteFieldState();
}

class _NoteFieldState extends State<_NoteField> {
  late final TextEditingController _c = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
        controller: _c,
        maxLength: 160,
        minLines: 1,
        maxLines: 3,
        onChanged: widget.onChanged,
        decoration: InputDecoration(
          hintText: 'Stichworte',
          isDense: true,
          filled: true,
          fillColor: Colors.white.withValues(alpha: 0.7),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          semanticCounterText: '',
          labelText: 'Notiz ${widget.id}',
        ),
      );
}
