// Based on the mobile app's lib/screens/goethe_horen_page.dart: app bar,
// module name and Teil circles, notebook-lined body, the audio card and the
// mobile Goethe task widgets (richtig/falsch, option tiles, speaker picker).
// B2 web changes (official flow):
// - Teile run in order without going back; each Teil: instructions and tasks
//   → reading time (Teil 1: 15 s before every text) → signal → recording
//   (Teil 1 and 3 once, Teil 2 and 4 twice with a pause in between) → after
//   the last recording 60 s check time → automatic submit;
// - no pause, seeking or speed; volume only; recordings are downloaded
//   completely before the Teil starts;
// - answers can change while listening and afterwards, within the Teil;
// - a reload starts the Teil reached again from its beginning (answers kept);
// - a recording that is not uploaded yet: "Audio not available yet"; testers
//   may skip it;
// - data: web_attempts (answers + progress) and web-submit; desktop shows the
//   audio card left and the tasks right.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_session.dart' show SaveState;
import '../exams/hoeren_content.dart';
import '../exams/hoeren_flow.dart';
import '../exams/hoeren_session.dart';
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
          setState(() => _message = 'Dieses Modul ist bald verfügbar.');
        case ModuleLocked():
          await showWebAccessSheet(context);
          if (mounted) context.go(Routes.level(widget.ref.provider, widget.ref.level));
        case ModuleReady(inProgress: null):
          context.go(Routes.examIntro(widget.ref));
        case ModuleReady():
          final s = state;
          if (s.hoeren == null) {
            setState(() => _message = 'Dieses Modul ist bald verfügbar.');
            return;
          }
          setState(() => _session = HoerenSession(repo: auth.exams, content: s.hoeren!, attempt: s.inProgress!));
      }
    } catch (_) {
      if (mounted) setState(() => _message = 'Prüfung konnte nicht geladen werden. Bitte Internetverbindung prüfen.');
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
                      child: const Text('Zurück', style: TextStyle(color: GoetheColors.accent)),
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
  int _shownTeil = 0;
  SaveState _lastSave = SaveState.saved;

  HoerenSession get s => widget.session;
  HoerenContent get content => s.content;

  @override
  void initState() {
    super.initState();
    final AuthController auth = AppScope.read(context);
    flow = HoerenFlow(
      content: content,
      load: loadWebAudio,
      onTeilStart: s.enterTeil,
      onDone: () => _submit(auto: true),
      timeScale: AppConfig.testTimeScale,
      canSkipMissing: auth.isTester,
    )..addListener(_changed);
    s.addListener(_changed);
    if (widget.autoStart) _start();
  }

  void _start() {
    unlockWebAudio(); // inside the tap (or right after the countdown)
    setState(() => _started = true);
    unawaited(flow.run(fromTeil: s.teil));
  }

  void _changed() {
    if (flow.teil != _shownTeil) {
      _shownTeil = flow.teil;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        for (final c in [_scroll, _taskScroll]) {
          if (c.hasClients) c.jumpTo(0);
        }
      });
    }
    if (s.saveState == SaveState.failed && _lastSave != SaveState.failed) {
      _snack('Antwort konnte nicht gespeichert werden – wird erneut versucht.', GoetheColors.red);
    }
    _lastSave = s.saveState;
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _retry?.cancel();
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
        _snack('Abgabe fehlgeschlagen. Wird erneut versucht…', GoetheColors.red);
        _retry = Timer(const Duration(seconds: 10), () => _submit(auto: auto));
      }
    } catch (_) {
      if (!mounted) return;
      _snack('Abgabe fehlgeschlagen. Bitte Internetverbindung prüfen. Wird erneut versucht…', GoetheColors.red);
      _retry = Timer(const Duration(seconds: 10), () => _submit(auto: auto));
    }
  }

  Future<void> _after(AuthController auth, String attemptId) async {
    ExamRef? next;
    try {
      next = await nextModuleAfter(auth, widget.ref);
    } catch (_) {}
    if (!mounted) return;
    context.go(next != null ? Routes.examIntro(next) : Routes.examResult(widget.ref, attemptId: attemptId));
  }

  Future<void> _handleBack() async {
    final bool leave = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            backgroundColor: GoetheColors.paper,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            title: const Text('Prüfung verlassen?',
                style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.red)),
            content: const Text(
                'Ihre Antworten bleiben gespeichert. Wenn Sie zurückkommen, beginnt dieser Teil wieder von vorne.',
                style: TextStyle(color: GoetheColors.inkSoft)),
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
      await s.flush().catchError((Object _) {});
      if (mounted) context.go(Routes.level(widget.ref.provider, widget.ref.level));
    }
  }

  // ---------------------------------------------------------------- status

  /// Short status for the app bar: what happens now and the time left.
  String get _status {
    final text = flow.part.texts.length > 1 ? 'Text ${flow.textIndex + 1} · ' : '';
    return switch (flow.phase) {
      HoerenPhase.idle => 'Hören',
      HoerenPhase.loading => 'Audio wird geladen…',
      HoerenPhase.missing => 'Audio not available yet',
      HoerenPhase.reading => '${text}Lesezeit: ${_mmss(flow.secondsLeft)}',
      HoerenPhase.signal => '${text}Signal',
      HoerenPhase.playing => flow.plays > 1 ? '${text}Hören ${flow.play}/${flow.plays}' : '${text}Hören',
      HoerenPhase.blocked => 'Ton starten',
      HoerenPhase.pause => 'Pause: ${_mmss(flow.secondsLeft)}',
      HoerenPhase.check => 'Kontrollzeit: ${_mmss(flow.secondsLeft)}',
      HoerenPhase.done => 'Wird abgegeben…',
    };
  }

  String get _buttonLabel {
    if (s.submitting || flow.phase == HoerenPhase.done) return 'WIRD ABGEGEBEN…';
    if (flow.phase == HoerenPhase.check) return 'MODUL BEENDEN / KEINE RÜCKKEHR';
    return switch (flow.phase) {
      HoerenPhase.reading => 'LESEZEIT',
      HoerenPhase.playing || HoerenPhase.signal => 'AUDIO LÄUFT',
      HoerenPhase.pause => 'PAUSE',
      HoerenPhase.loading => 'AUDIO WIRD GELADEN',
      _ => 'HÖREN',
    };
  }

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    final canEnd = flow.phase == HoerenPhase.check && !s.submitting;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (!didPop) await _handleBack();
      },
      child: Scaffold(
        backgroundColor: GoetheColors.bg,
        appBar: AppBar(
          title: Semantics(
            label: _status,
            excludeSemantics: true,
            child: Text(
              _status,
              style: TextStyle(
                fontFamily: serif,
                fontWeight: FontWeight.w900,
                color: flow.phase == HoerenPhase.check && flow.secondsLeft <= 10 ? GoetheColors.red : GoetheColors.ink,
                letterSpacing: 1.0,
              ),
            ),
          ),
          centerTitle: true,
          backgroundColor: GoetheColors.bgLight,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(tooltip: 'Zurück', icon: const Icon(Icons.arrow_back), onPressed: _handleBack),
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
                          current: p.teil == s.teil,
                          done: p.teil < s.teil,
                          label: 'Teil ${p.teil}, ${s.answeredIn(p)} of ${p.itemIds.length} answered'
                              '${p.teil < s.teil ? ', finished' : p.teil == s.teil ? ', current' : ''}',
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
                      backgroundColor: canEnd ? GoetheColors.red : GoetheColors.ink,
                      disabledBackgroundColor: GoetheColors.inkFaint,
                      disabledForegroundColor: Colors.white70,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      elevation: 0,
                    ),
                    onPressed: canEnd ? flow.finishNow : null,
                    child: Text(_buttonLabel,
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
            title: resume ? 'Hören Teil ${s.teil} beginnt von vorne' : 'Hören',
            body: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  resume
                      ? 'Die Verbindung wurde unterbrochen oder die Seite neu geladen. Teil ${s.teil} beginnt wieder mit der Lesezeit. '
                          'Ihre bisherigen Antworten bleiben gespeichert.'
                      : 'Die Aufnahmen laufen ohne Pause. Sie können nur die Lautstärke ändern.',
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
                    child: Text(resume ? 'TEIL ${s.teil} STARTEN' : 'HÖREN STARTEN',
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

  HoerenPart get _part => content.parts[s.teil - 1];

  List<Widget> _intro() {
    final p = _part;
    return [
      GoetheSectionHeader(
        title: 'Hören Teil ${p.teil}',
        subtitle: '${p.instructions}\nAufgaben ${p.range}',
      ),
      _AudioCard(flow: flow, part: p),
      if (p.speakers.isNotEmpty) ...[
        const SizedBox(height: 4),
        for (final sp in p.speakers) _SpeakerCard(speaker: sp, imageUrl: sp.image == null ? null : content.mediaUrl(sp.image!)),
      ],
    ];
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
            onChanged: (v) => s.setAnswer(i.id, v),
          ),
        'who' => GoetheSprecherPicker(
            sprecher: [for (final sp in p.speakers) {'label': sp.key, 'name': sp.name}],
            value: selected,
            semanticsPrefix: 'Aufgabe ${i.id}',
            onChanged: (v) => s.setAnswer(i.id, v),
          ),
        _ => Column(
            children: [
              for (final o in i.options)
                GoetheOptionTile(
                  label: o.key,
                  text: o.text,
                  isSelected: selected == o.key,
                  semanticsLabel: 'Aufgabe ${i.id}: ${o.key}',
                  onTap: () => s.setAnswer(i.id, o.key),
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
      // Teil 1: tasks grouped by text; the text being read or heard is marked.
      return [
        for (final (n, t) in p.texts.indexed)
          for (final i in t.items)
            box(i, badge: 'Text ${t.id}', current: s.teil == flow.teil && flow.textIndex == n && flow.phase != HoerenPhase.check),
      ];
    }
    return [for (final i in p.items) box(i)];
  }
}

String _mmss(int seconds) => '${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}';

class _TeilCircle extends StatelessWidget {
  const _TeilCircle({required this.teil, required this.current, required this.done, required this.label});
  final int teil;
  final bool current;
  final bool done;
  final String label;

  @override
  Widget build(BuildContext context) => Semantics(
        label: label,
        selected: current,
        excludeSemantics: true,
        child: Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: current ? GoetheColors.accent : (done ? GoetheColors.inkFaint.withValues(alpha: 0.35) : Colors.transparent),
            shape: BoxShape.circle,
            border: Border.all(color: current ? GoetheColors.accent : GoetheColors.inkFaint, width: 1.5),
          ),
          child: Center(
            child: done
                ? const Icon(Icons.check_rounded, size: 18, color: GoetheColors.inkSoft)
                : Text('$teil',
                    style: TextStyle(
                        fontWeight: FontWeight.bold, fontSize: 16, color: current ? Colors.white : GoetheColors.inkSoft)),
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
    final playing = flow.phase == HoerenPhase.playing && flow.teil == part.teil;
    final total = flow.duration.inMilliseconds;
    final progress = playing && total > 0 ? (flow.position.inMilliseconds / total).clamp(0.0, 1.0) : 0.0;
    final AuthController auth = AppScope.read(context);
    final String headline = switch (flow.phase) {
      HoerenPhase.loading => 'Audio wird geladen…',
      HoerenPhase.missing => 'Audio not available yet',
      HoerenPhase.reading => 'Lesezeit: Lesen Sie die Aufgaben. Noch ${flow.secondsLeft} Sekunden.',
      HoerenPhase.signal => 'Gleich beginnt die Aufnahme.',
      HoerenPhase.playing => flow.plays > 1 ? 'Sie hören den Text (${flow.play}/${flow.plays}).' : 'Sie hören den Text.',
      HoerenPhase.blocked => 'Tippen Sie auf „Ton starten“.',
      HoerenPhase.pause => 'Sie hören den Text noch einmal. Noch ${flow.secondsLeft} Sekunden.',
      HoerenPhase.check => 'Kontrollzeit: Prüfen Sie Ihre Antworten. Noch ${flow.secondsLeft} Sekunden.',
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
              const Text('Lautstärke', style: TextStyle(fontSize: 12, color: GoetheColors.inkSoft)),
              Expanded(
                child: Semantics(
                  label: 'Lautstärke',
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
              label: const Text('Ton starten', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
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
                  onPressed: flow.retry,
                  child: const Text('Erneut versuchen', style: TextStyle(color: GoetheColors.accent)),
                ),
                if (auth.isTester)
                  ElevatedButton(
                    onPressed: flow.skipMissing,
                    style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.ink),
                    child: const Text('Skip audio (testers only)', style: TextStyle(color: Colors.white)),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Teil 3: a speaker with name, role and (optional) picture.
class _SpeakerCard extends StatelessWidget {
  const _SpeakerCard({required this.speaker, this.imageUrl});
  final HoerenSpeaker speaker;
  final String? imageUrl;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: GoetheColors.border),
        ),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                width: 64,
                height: 64,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Container(
                      color: GoetheColors.bgLight,
                      child: Center(
                        child: Text(speaker.key.toUpperCase(),
                            style: const TextStyle(
                                fontFamily: serif, fontWeight: FontWeight.w900, fontSize: 24, color: GoetheColors.accent)),
                      ),
                    ),
                    if (imageUrl != null)
                      Image.network(
                        imageUrl!,
                        fit: BoxFit.cover,
                        webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
                        excludeFromSemantics: true,
                        errorBuilder: (_, _, _) => const SizedBox.shrink(),
                        frameBuilder: (context, child, frame, sync) => frame == null && !sync ? const SizedBox.shrink() : child,
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${speaker.key.toUpperCase()} · ${speaker.name}',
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
