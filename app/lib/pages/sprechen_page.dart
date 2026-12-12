// Based on the mobile app's Goethe Sprechen pages (goethe_sprechen_*_page.dart):
// app bar with the module and Teil circles, notebook-lined body, topic
// cards ("DIESES THEMA WÄHLEN"), the 100 px push-to-talk button
// ("Sprechen" / "Stopp"), "Prüfung verlassen?" dialog.
// B2 web changes (official flow, see lib/exams/sprechen_flow.dart):
// - preparation of 15 minutes: microphone test (5 s recording, played
//   back), one of two Teil 1 topics, the Teil 2 question with pictures and
//   Stichpunkte, notes; "Bereit" ends it early;
// - an exam with a Prüferin and an AI partner (fixed voices, live turns);
// - notes stay open for the whole exam (kept in this browser only);
// - desktop: material and notes left, the conversation right.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import '../config.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_run.dart';
import '../exams/module_loader.dart';
import '../exams/sprechen_audio.dart';
import '../exams/sprechen_content.dart';
import '../exams/sprechen_flow.dart';
import '../exams/web_audio.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';

class SprechenPage extends StatelessWidget {
  const SprechenPage({super.key, required this.ref});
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
  SprechenFlow? _flow;
  WebSprechenPorts? _ports;
  AttemptRecord? _attempt;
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
          if (s.sprechen == null) {
            setState(() => _message = 'This module is coming soon.');
            return;
          }
          if (!WebMic.available) {
            setState(() => _message = 'This browser cannot record audio. Please use a current '
                'Chrome, Edge, Firefox or Safari.');
            return;
          }
          final serverNow = await auth.exams.serverNow();
          final offset = serverNow.difference(DateTime.now());
          final attempt = s.inProgress!;
          final ports = WebSprechenPorts(repo: auth.exams, content: s.sprechen!, attemptId: attempt.id);
          final prepEnd = attempt.startedAt
              .add(Duration(milliseconds: (s.sprechen!.prepSec * 1000 * AppConfig.testTimeScale).round()))
              .subtract(offset);
          setState(() {
            _attempt = attempt;
            _ports = ports;
            _flow = SprechenFlow(
              content: s.sprechen!,
              ports: ports,
              transcript: attempt.transcript ?? const {},
              prepEndsAt: prepEnd,
              timeScale: AppConfig.testTimeScale,
            );
          });
      }
    } catch (_) {
      if (mounted) setState(() => _message = 'The exam could not be loaded. Please check your internet connection.');
    }
  }

  @override
  void dispose() {
    _flow?.dispose();
    _ports?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final f = _flow;
    if (f != null) return _SprechenScreen(flow: f, ref: widget.ref, attempt: _attempt!);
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

class _SprechenScreen extends StatefulWidget {
  const _SprechenScreen({required this.flow, required this.ref, required this.attempt});
  final SprechenFlow flow;
  final ExamRef ref;
  final AttemptRecord attempt;

  @override
  State<_SprechenScreen> createState() => _SprechenScreenState();
}

enum _MicTest { idle, recording, playing, ok, silent, denied }

class _SprechenScreenState extends State<_SprechenScreen> {
  SprechenFlow get f => widget.flow;
  SprechenContent get c => f.content;
  late final TextEditingController _notes;
  final ScrollController _scroll = ScrollController();
  Timer? _meter;
  double _level = 0;
  _MicTest _micTest = _MicTest.idle;
  bool _confirming = false;
  bool _left = false;

  /// Today's speaking exams (as in the mobile app's "Remaining Quota").
  int? _used;
  int? _limit;
  DateTime? _resetsAt;
  int get _remaining => ((_limit ?? 0) - (_used ?? 0)).clamp(0, _limit ?? 0);
  bool get _limitReached => _limit != null && _remaining == 0;

  Future<void> _loadUsage() async {
    try {
      final AuthController auth = AppScope.read(context);
      final u = await auth.exams.myUsage();
      final e = Map<String, dynamic>.from(u['speaking_sessions'] as Map);
      if (!mounted) return;
      setState(() {
        _used = (e['used'] as num?)?.toInt() ?? 0;
        _limit = (e['limit'] as num?)?.toInt() ?? 0;
        _resetsAt = DateTime.tryParse('${u['resets_at']}');
      });
    } catch (_) {}
  }

  String get _notesKey => 'gep-sprechen-notes-${widget.attempt.id}';

  @override
  void initState() {
    super.initState();
    _notes = TextEditingController(text: web.window.localStorage.getItem(_notesKey) ?? '');
    _notes.addListener(() => web.window.localStorage.setItem(_notesKey, _notes.text));
    f.addListener(_changed);
    if (!f.started) WidgetsBinding.instance.addPostFrameCallback((_) => _loadUsage());
    _meter = Timer.periodic(const Duration(milliseconds: 120), (_) {
      if (f.phase == SprechenPhase.recording || _micTest == _MicTest.recording) {
        setState(() => _level = WebMic.level());
      }
    });
  }

  void _changed() {
    if (!mounted) return;
    if (f.phase == SprechenPhase.done && !_left) {
      _left = true;
      web.window.localStorage.removeItem(_notesKey);
      context.go(Routes.examResult(widget.ref));
      return;
    }
    setState(() {});
  }

  @override
  void dispose() {
    f.removeListener(_changed);
    _meter?.cancel();
    _notes.dispose();
    _scroll.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- actions

  Future<void> _testMic() async {
    if (_micTest == _MicTest.recording || _micTest == _MicTest.playing) return;
    unlockWebAudio();
    if (!await WebMic.ensure() || !await WebMic.start()) {
      setState(() => _micTest = _MicTest.denied);
      return;
    }
    setState(() => _micTest = _MicTest.recording);
    await Future<void>.delayed(const Duration(seconds: 5));
    final peak = await WebMic.stop();
    if (!mounted) return;
    setState(() => _micTest = _MicTest.playing);
    await WebMic.playLast();
    WebMic.discard();
    if (mounted) setState(() => _micTest = peak > 0.02 ? _MicTest.ok : _MicTest.silent);
  }

  void _ready() {
    unlockWebAudio(); // inside the tap
    unawaited(f.ready());
  }

  Future<void> _mic() async {
    if (f.phase == SprechenPhase.userTurn) {
      unlockWebAudio();
      await f.pressMic();
      return;
    }
    if (f.phase != SprechenPhase.recording || _confirming) return;
    if (f.stopNeedsConfirm) {
      _confirming = true;
      final stop = await showDialog<bool>(
            context: context,
            builder: (context) => AlertDialog(
              backgroundColor: GoetheColors.paper,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
              title: const Text('Vortrag beenden?',
                  style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
              content: Text(
                  'Ihr Vortrag ist noch keine zwei Minuten lang. In der Prüfung sprechen Sie etwa ${c.talkSec ~/ 60 == 5 ? 'fünf' : 'vier'} Minuten. '
                  'Möchten Sie wirklich aufhören?',
                  style: const TextStyle(color: GoetheColors.inkSoft)),
              actions: [
                TextButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    child: const Text('Weiter sprechen', style: TextStyle(color: GoetheColors.accent))),
                ElevatedButton(
                  style: ElevatedButton.styleFrom(
                      backgroundColor: GoetheColors.red, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
                  onPressed: () => Navigator.of(context).pop(true),
                  child: const Text('Fertig', style: TextStyle(color: Colors.white)),
                ),
              ],
            ),
          ) ??
          false;
      _confirming = false;
      if (!stop || !mounted) return;
    }
    await f.pressMic();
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

  // ---------------------------------------------------------------- texts

  String _mmss(Duration d) => '${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

  int get _teil {
    if (!f.started && f.phase == SprechenPhase.prep) return 0;
    if (c.telc) return f.section;
    if (f.section == 2 || f.turns.containsKey('t1_p_antwort') || (f.stage?.startsWith('t2') ?? false)) return 2;
    return f.turns.containsKey('intro_a') ? 1 : 0;
  }

  String get _partnerName => c.partner.name;

  String get _status => switch (f.phase) {
        SprechenPhase.prep => 'Vorbereitung ${_mmss(f.prepLeft)}',
        SprechenPhase.starting => 'Wird gestartet…',
        SprechenPhase.resume => 'Sprechen',
        SprechenPhase.speaking || SprechenPhase.listening => f.speaker == 'PR' ? 'Die Prüferin spricht' : '$_partnerName spricht',
        SprechenPhase.thinking => f.speaker == 'PR' ? 'Die Prüferin überlegt …' : '${c.partner.ihr} überlegt …',
        SprechenPhase.userTurn => 'Sie sind dran',
        SprechenPhase.recording => 'Aufnahme ${_mmss(_turnLeft)}',
        SprechenPhase.processing => 'Einen Moment …',
        SprechenPhase.blocked => 'Start audio',
        SprechenPhase.submitting || SprechenPhase.done => 'Ihre Leistung wird bewertet',
        SprechenPhase.quota => 'Limit Reached',
        SprechenPhase.noMic => 'No microphone',
        SprechenPhase.error => 'Error',
      };

  Duration get _turnLeft {
    final left = f.maxSec - f.recordedSec;
    return Duration(seconds: left < 0 ? 0 : left.ceil());
  }

  String get _stageTitle => switch (f.stage) {
        // telc C1
        'c_a_talk' => 'Teil 1A · Ihre Präsentation (ca. 3 Minuten)',
        'c_a_ans1' || 'c_a_ans2' => 'Teil 1A · Antwort auf die Frage von $_partnerName',
        'c_a_sum' => 'Teil 1B · Zusammenfassung und Anschlussfrage',
        'c_a_q2' => 'Teil 1B · Noch eine Frage an $_partnerName',
        final s? when s.startsWith('z_a') => 'Teil 2 · Diskussion',
        'intro_a' => 'Begrüßung (wird nicht bewertet)',
        't1_vortrag' => 'Teil 1 · Ihr Vortrag (ca. ${c.talkSec ~/ 60} Minuten)',
        't1_p_frage_a' => 'Teil 1 · Antwort auf die Frage von $_partnerName',
        't1_pr_frage_a' => 'Teil 1 · Antwort auf die Frage der Prüferin',
        't1_a_frage' => 'Teil 1 · Rückmeldung und Frage an $_partnerName',
        't2_schluss_a' => 'Teil 2 · Fassen Sie Ihren Standpunkt zusammen',
        final s? when s.startsWith('t2_a') => 'Teil 2 · Diskussion',
        _ => _teil == 2 ? 'Teil 2 · Diskussion' : _teil == 1 ? 'Teil 1 · Präsentation' : 'Sprechen',
      };

  // ---------------------------------------------------------------- build

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    final prep = f.phase == SprechenPhase.prep || (!f.started && (f.phase == SprechenPhase.starting || f.phase == SprechenPhase.noMic));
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
            child: Text(_status,
                style: TextStyle(
                  fontFamily: serif,
                  fontWeight: FontWeight.w900,
                  letterSpacing: 1.0,
                  color: f.phase == SprechenPhase.recording && _turnLeft.inSeconds <= 10 ? GoetheColors.red : GoetheColors.ink,
                )),
          ),
          centerTitle: true,
          backgroundColor: GoetheColors.bgLight,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: _handleBack),
          // As in the mobile app: "Teil 2 ›" in Teil 1, "Fertig ›" in the last Teil; at once, without a question.
          actions: [
            if (f.started && f.phase != SprechenPhase.submitting && f.phase != SprechenPhase.done)
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: TextButton(
                  onPressed: f.canSkip ? () => unawaited(f.skipSection()) : null,
                  style: TextButton.styleFrom(
                    foregroundColor: GoetheColors.accent,
                    minimumSize: Size.zero,
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  ),
                  child: Text(c.telc && !c.c1 ? (f.section < 3 ? 'Teil ${f.section + 1} ›' : 'Fertig ›') : f.section == 1 ? 'Teil 2 ›' : 'Fertig ›',
                      style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)),
                ),
              ),
          ],
          automaticallyImplyLeading: false,
          elevation: 0,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(110),
            child: Column(
              children: [
                const Divider(height: 1, color: GoetheColors.border, thickness: 1.5),
                const SizedBox(height: 16),
                const Text('Sprechen',
                    style: TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 18, color: GoetheColors.ink)),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (final (i, label) in const [(0, 'V'), (1, '1'), (2, '2')])
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        child: _Circle(
                          label: label,
                          current: _teil == i,
                          done: _teil > i,
                          semantics: '${i == 0 ? 'Vorbereitung' : 'Teil $i'}${_teil > i ? ', finished' : _teil == i ? ', current' : ''}',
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
          child: switch (f.phase) {
            _ when prep => wide ? _prepDesktop() : _prepPhone(),
            SprechenPhase.resume => _messageCard('Sprechen continues',
                'Your answers so far are saved. The interrupted part starts again from the beginning.', 'CONTINUE', () {
                unlockWebAudio();
                unawaited(f.resume());
              }),
            // The mobile app's texts (goethe_sprechen_intro_page.dart), plus when it renews.
            SprechenPhase.quota => _messageCard('LIMIT REACHED',
                'You have reached your daily speaking exam quota. You cannot start the exam. '
                    '${quotaRenewText(f.quotaResetsAt ?? _resetsAt)}', 'BACK',
                () => context.go(Routes.level(widget.ref.provider, widget.ref.level))),
            SprechenPhase.noMic => _messageCard('No microphone',
                'Please allow access to the microphone (icon in the address bar) and try again.',
                'TRY AGAIN', () => unawaited(f.retryMic())),
            SprechenPhase.error => _messageCard('Error', f.errorText ?? 'Something went wrong.', 'BACK',
                () => context.go(Routes.level(widget.ref.provider, widget.ref.level))),
            SprechenPhase.submitting || SprechenPhase.done => _messageCard('Ihre Leistung wird bewertet',
                'Das dauert meist weniger als eine Minute.', null, null, busy: true),
            _ => wide ? _examDesktop() : _examPhone(),
          },
        ),
        bottomNavigationBar: prep ? _readyBar(wide) : null,
      ),
    );
  }

  Widget _readyBar(bool wide) => Container(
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
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (_limit != null) ...[
                  Semantics(
                    liveRegion: true,
                    child: Text('Remaining Quota: $_remaining / $_limit',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                            color: _limitReached ? GoetheColors.red : const Color(0xFF2D6A4F))),
                  ),
                  if (_limitReached)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                          'You have reached your daily speaking exam quota. You cannot start the exam. '
                          '${quotaRenewText(_resetsAt)}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 12.5, color: GoetheColors.red, height: 1.4)),
                    ),
                  const SizedBox(height: 10),
                ],
                SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: GoetheColors.ink,
                    disabledBackgroundColor: GoetheColors.inkFaint,
                    disabledForegroundColor: Colors.white70,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    elevation: 0,
                  ),
                  onPressed: f.topic != null && f.phase == SprechenPhase.prep && !_limitReached ? _ready : null,
                  child: Text(
                    f.phase == SprechenPhase.starting
                        ? 'STARTING…'
                        : _limitReached
                            ? 'LIMIT REACHED'
                            : f.topic == null
                                ? 'CHOOSE A TOPIC FIRST'
                                : 'START EXAM',
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0),
                  ),
                ),
              ),
              ]),
            ),
          ),
        ),
      );

  Widget _messageCard(String title, String text, String? button, VoidCallback? onPressed, {bool busy = false}) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: GoetheInfoCard(
              title: title,
              body: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(text, style: const TextStyle(color: GoetheColors.inkSoft, fontSize: 15, height: 1.5)),
                  const SizedBox(height: 18),
                  if (busy) const Center(child: CircularProgressIndicator(color: GoetheColors.accent)),
                  if (button != null)
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: onPressed,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: GoetheColors.ink,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          elevation: 0,
                        ),
                        child: Text(button, style: const TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.0)),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      );

  // ---------------------------------------------------------------- preparation

  Widget _prepPhone() => SingleChildScrollView(
        controller: _scroll,
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 820),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _prepIntro(),
              _micCard(),
              ..._topicCards(),
              _teil2Card(),
              if (c.telc && !c.c1) _teil3Card(),
              _notesCard(),
            ]),
          ),
        ),
      );

  Widget _prepDesktop() => Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1360),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: SingleChildScrollView(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(24, 24, 12, 40),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  _prepIntro(),
                  ..._topicCards(),
                  _teil2Card(),
                  if (c.telc && !c.c1) _teil3Card(),
                ]),
              ),
            ),
            SizedBox(
              width: 440,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(12, 24, 24, 40),
                child: Column(children: [_micCard(), _notesCard(minLines: 14)]),
              ),
            ),
          ]),
        ),
      );

  Widget _prepIntro() => c.c1
      ? GoetheSectionHeader(
          title: 'Vorbereitung',
          subtitle: 'Sie haben ${c.prepSec ~/ 60} Minuten Zeit. Wählen Sie eines der beiden Themen von Aufgabenblatt ${c.sheet} '
              'für Ihre Präsentation (ca. 3 Minuten) und machen Sie Notizen (Stichworte). Mit „START EXAM“ beginnt die Prüfung sofort. '
              'Danach präsentiert ${c.partner.female ? 'Ihre Partnerin' : 'Ihr Partner'} ${c.partner.name} ein eigenes Thema; '
              'in Teil 2 diskutieren Sie über ein Zitat.',
        )
      : c.telc
      ? GoetheSectionHeader(
          title: 'Vorbereitung',
          subtitle: 'Sie haben ${c.prepSec ~/ 60} Minuten Zeit. Wählen Sie ein Thema, über das Sie von eigenen Erfahrungen erzählen (Teil 1), '
              'lesen Sie den Text zur Diskussion (Teil 2) und die Planungsaufgabe (Teil 3). Mit „START EXAM“ beginnt die Prüfung sofort. '
              'Zuerst lernen Sie ${c.partner.female ? 'Ihre Partnerin' : 'Ihren Partner'} ${c.partner.name} kennen (nicht bewertet).',
        )
      : GoetheSectionHeader(
        title: 'Vorbereitung',
        subtitle: 'Sie haben ${c.prepSec ~/ 60} Minuten Zeit. Wählen Sie ein Thema für Ihren Vortrag (Teil 1), '
            'lesen Sie die Diskussionsfrage (Teil 2) und machen Sie Notizen. Mit „START EXAM“ beginnt die Prüfung sofort. '
            'In der Prüfung sprechen Sie mit der Prüferin und ${c.partner.female ? 'Ihrer Partnerin' : 'Ihrem Partner'} ${c.partner.name}.',
      );

  Widget _box({required Widget child, EdgeInsets margin = const EdgeInsets.only(bottom: 16)}) => Container(
        width: double.infinity,
        margin: margin,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.6),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: GoetheColors.border),
        ),
        child: child,
      );

  Widget _label(String t) => Text(t,
      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, letterSpacing: 1.0, color: GoetheColors.accent));

  Widget _micCard() {
    final (msg, color) = switch (_micTest) {
      _MicTest.idle => ('Speak for 5 seconds, then you will hear your recording.', GoetheColors.inkSoft),
      _MicTest.recording => ('Aufnahme läuft … bitte sprechen Sie.', GoetheColors.accent),
      _MicTest.playing => ('Wiedergabe …', GoetheColors.inkSoft),
      _MicTest.ok => ('The microphone works.', const Color(0xFF2E7D32)),
      _MicTest.silent => ('Nothing could be heard. Please check the microphone.', GoetheColors.red),
      _MicTest.denied => ('No access to the microphone. Please allow it in the browser.', GoetheColors.red),
    };
    return _box(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _label('MICROPHONE TEST'),
        const SizedBox(height: 8),
        Text(msg, style: TextStyle(fontSize: 14, color: color, height: 1.5)),
        if (_micTest == _MicTest.recording) ...[
          const SizedBox(height: 10),
          _LevelBar(level: _level),
        ],
        const SizedBox(height: 12),
        OutlinedButton.icon(
          onPressed: _micTest == _MicTest.recording || _micTest == _MicTest.playing ? null : _testMic,
          icon: const Icon(Icons.mic_rounded, color: GoetheColors.accent),
          label: const Text('TEST MICROPHONE', style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.w800, letterSpacing: 1.0)),
          style: OutlinedButton.styleFrom(
            side: const BorderSide(color: GoetheColors.accent, width: 1.5),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          ),
        ),
      ]),
    );
  }

  List<Widget> _topicCards() => [
        const SizedBox(height: 4),
        Text(
            c.c1
                ? 'Teil 1A · Präsentation: Wählen Sie ein Thema (Aufgabenblatt ${c.sheet})'
                : c.telc
                    ? 'Teil 1 · Über Erfahrungen sprechen: Wählen Sie ein Thema'
                    : 'Teil 1 · Wählen Sie ein Thema',
            style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
        const SizedBox(height: 10),
        for (final t in c.topics)
          Container(
            margin: const EdgeInsets.only(bottom: 16),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: f.topic == t.key ? 0.85 : 0.6),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: f.topic == t.key ? GoetheColors.accent : GoetheColors.border, width: f.topic == t.key ? 2 : 1),
            ),
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _label('THEMA ${t.key}'),
              const SizedBox(height: 6),
              Text(t.title,
                  style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.35)),
              if (t.input.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(t.input, style: const TextStyle(fontSize: 14, fontStyle: FontStyle.italic, color: GoetheColors.ink, height: 1.5)),
              ],
              const SizedBox(height: 10),
              Text([for (final (i, b) in t.bullets.indexed) '${i + 1}. $b'].join('\n'),
                  style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.6)),
              const SizedBox(height: 14),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: f.phase == SprechenPhase.prep ? () => f.chooseTopic(t.key) : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: f.topic == t.key ? GoetheColors.accent : GoetheColors.ink,
                    foregroundColor: Colors.white,
                    disabledBackgroundColor: GoetheColors.inkFaint,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    elevation: 0,
                  ),
                  child: Text(f.topic == t.key ? 'THEMA ${t.key} GEWÄHLT' : 'DIESES THEMA WÄHLEN',
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13, letterSpacing: 1.0)),
                ),
              ),
            ]),
          ),
      ];

  Widget _topicCard(SprechenTopic t, String label) => _box(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _label(label),
          const SizedBox(height: 6),
          Text(t.title, style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.35)),
          if (t.input.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(t.input, style: const TextStyle(fontSize: 14, fontStyle: FontStyle.italic, color: GoetheColors.ink, height: 1.5)),
          ],
          const SizedBox(height: 10),
          Text([for (final (i, b) in t.bullets.indexed) '${i + 1}. $b'].join('\n'),
              style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.6)),
        ]),
      );

  /// telc Teil 3: the planning task.
  Widget _teil3Card() => _box(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _label('TEIL 3 · ${c.planningTitle.toUpperCase()}'),
          const SizedBox(height: 8),
          Text(c.planningTask, style: const TextStyle(fontSize: 15, color: GoetheColors.ink, height: 1.5)),
        ]),
      );

  /// Goethe C1 Teil 2: the situation, the newspaper text and the points as a list.
  Widget _teil2CardC1() => _box(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _label('TEIL 2 · DISKUSSION'),
          const SizedBox(height: 6),
          if (c.teil2Situation.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(c.teil2Situation, style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.5)),
            ),
          Container(
            key: const ValueKey('sprechen-teil2-input'),
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.7),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: GoetheColors.border),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(c.teil2Input['headline'] ?? '',
                  style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.3)),
              if ((c.teil2Input['subheadline'] ?? '').isNotEmpty)
                Text(c.teil2Input['subheadline']!,
                    style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: GoetheColors.inkSoft, height: 1.4)),
              const SizedBox(height: 8),
              Text(c.teil2Input['text'] ?? '', style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.55)),
            ]),
          ),
          Text([for (final (i, b) in c.stichpunkte.indexed) '${i + 1}. $b'].join('\n'),
              style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.6)),
          if (c.agree)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text('Am Ende sollen Sie sich gemeinsam einigen.',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: GoetheColors.accent)),
            ),
        ]),
      );

  /// telc C1 Teil 2: the quote (shown once the exam has started) and the task lines.
  Widget _quoteCard() {
    final q = f.started ? c.quote(f.quoteKey) : null;
    return _box(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _label('TEIL 2 · DISKUSSION'),
        const SizedBox(height: 6),
        if (c.teil2Situation.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(c.teil2Situation, style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.5)),
          ),
        Text(q == null ? 'Das Zitat für die Diskussion sehen Sie in Teil 2.' : '„${q.text}“',
            style: TextStyle(
                fontFamily: serif,
                fontSize: q == null ? 15 : 19,
                fontStyle: q == null ? FontStyle.italic : FontStyle.normal,
                fontWeight: q == null ? FontWeight.normal : FontWeight.bold,
                color: GoetheColors.ink,
                height: 1.35)),
        const SizedBox(height: 10),
        Text([for (final t in c.discussionTasks) '• $t'].join('\n'),
            style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.6)),
      ]),
    );
  }

  Widget _teil2Card() => c.c1 ? _quoteCard() : c.teil2Input.isNotEmpty ? _teil2CardC1() : _box(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _label('TEIL 2 · DISKUSSION'),
          const SizedBox(height: 6),
          Text(c.question,
              style: const TextStyle(fontFamily: serif, fontSize: 18, fontWeight: FontWeight.bold, color: GoetheColors.ink, height: 1.35)),
          const SizedBox(height: 14),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in c.stichpunkte)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: GoetheColors.bgLight,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: GoetheColors.border),
                ),
                child: Text(s, style: const TextStyle(fontSize: 13, color: GoetheColors.ink)),
              ),
          ]),
        ]),
      );

  Widget _notesCard({int minLines = 6}) => _box(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          _label('NOTIZEN'),
          const SizedBox(height: 8),
          TextField(
            controller: _notes,
            minLines: minLines,
            maxLines: minLines + 10,
            style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.5),
            decoration: InputDecoration(
              hintText: 'Stichpunkte für Ihren Vortrag und die Diskussion …',
              hintStyle: const TextStyle(color: GoetheColors.inkFaint),
              filled: true,
              fillColor: Colors.white.withValues(alpha: 0.7),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: GoetheColors.border)),
            ),
          ),
          const SizedBox(height: 6),
          const Text('Saved in this browser only, not graded.',
              style: TextStyle(fontSize: 12, color: GoetheColors.inkFaint)),
        ]),
      );

  // ---------------------------------------------------------------- exam

  /// What the user sees now: own topic (Teil 1), the partner's topic card
  /// (partner's presentation and the question to the partner), Teil 2.
  List<Widget> _material() {
    final partnerPart = f.phase == SprechenPhase.listening ||
        f.stage == 't1_a_frage' ||
        (f.speaker == 'P' && (f.turns.containsKey('t1_pr_frage_a') && !f.turns.containsKey('t1_p_antwort')));
    if (c.c1) {
      if (_teil == 2) return [_quoteCard()];
      final partnerTalk = f.phase == SprechenPhase.listening ||
          {'c_a_sum', 'c_a_q2'}.contains(f.stage) ||
          (f.speaker == 'P' && f.turns.containsKey('c_a_sum'));
      if (partnerTalk) return [_topicCard(c.partner.topic, 'PRÄSENTATION VON ${c.partner.name.toUpperCase()}')];
      if (f.topic != null) return [_topicCard(c.topic(f.topic!), 'IHR THEMA')];
      return const [];
    }
    if (c.telc && _teil == 3) return [_teil3Card()];
    if (_teil == 2) return [_teil2Card()];
    final telcPartner = c.telc && (f.phase == SprechenPhase.listening || (f.stage?.startsWith('e_a_q') ?? false));
    if (telcPartner) return [_topicCard(c.partner.topic, 'ERFAHRUNGEN VON ${c.partner.name.toUpperCase()}')];
    if (partnerPart && !c.telc) return [_topicCard(c.partner.topic, 'VORTRAG VON ${c.partner.name.toUpperCase()}')];
    if (f.topic != null) return [_topicCard(c.topic(f.topic!), 'IHR THEMA')];
    return const [];
  }

  Widget _examPhone() => SingleChildScrollView(
        controller: _scroll,
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 820),
            child: Column(children: [_conversation(), ..._material(), _notesCard()]),
          ),
        ),
      );

  Widget _examDesktop() => Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1360),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: SingleChildScrollView(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(24, 24, 12, 40),
                child: Column(children: [..._material(), _notesCard(minLines: 8)]),
              ),
            ),
            SizedBox(
              width: 460,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(12, 24, 24, 40),
                child: _conversation(),
              ),
            ),
          ]),
        ),
      );

  /// Who speaks, the subtitle (when audio failed), the push-to-talk button.
  Widget _conversation() {
    final userPhase = f.phase == SprechenPhase.userTurn || f.phase == SprechenPhase.recording;
    final recording = f.phase == SprechenPhase.recording;
    final busy = f.phase == SprechenPhase.processing || f.phase == SprechenPhase.thinking || f.phase == SprechenPhase.starting;
    final who = f.speaker == 'PR' ? (c.prueferMale ? 'Prüfer' : 'Prüferin') : c.partner.name;
    final String headline;
    final String sub;
    switch (f.phase) {
      case SprechenPhase.speaking:
        headline = '$who spricht …';
        sub = 'Bitte hören Sie zu.';
      case SprechenPhase.listening:
        headline = c.c1
            ? '${c.partner.name} hält ${c.partner.female ? 'ihre' : 'seine'} Präsentation'
            : c.telc
            ? '${c.partner.name} erzählt von ${c.partner.female ? 'ihren' : 'seinen'} Erfahrungen'
            : '${c.partner.name} hält ${c.partner.female ? 'ihren' : 'seinen'} Vortrag';
        sub = c.c1
            ? 'Machen Sie sich Notizen. Danach fassen Sie zusammen und stellen ${c.partner.female ? 'ihr' : 'ihm'} Fragen.'
            : c.telc
            ? 'Hören Sie zu. Danach stellen Sie ${c.partner.female ? 'ihr' : 'ihm'} Fragen.'
            : 'Hören Sie zu und machen Sie sich Notizen. Danach geben Sie eine Rückmeldung und stellen eine Frage.';
      case SprechenPhase.thinking:
        headline = f.speaker == 'PR' ? 'Die Prüferin überlegt …' : '${c.partner.ihr} überlegt …';
        sub = '';
      case SprechenPhase.processing:
        headline = 'Einen Moment …';
        sub = '';
      case SprechenPhase.blocked:
        headline = 'Start audio';
        sub = 'The browser needs a click to play audio.';
      case SprechenPhase.userTurn:
        headline = f.secondTry ? 'Bitte wiederholen Sie' : 'Sie sind dran';
        sub = 'Tippen Sie auf „Sprechen“. Höchstens ${_mmss(Duration(seconds: f.maxSec))} Minuten.';
      case SprechenPhase.recording:
        headline = 'Aufnahme läuft';
        sub = 'Tippen Sie auf „Stopp“, wenn Sie fertig sind.';
      default:
        headline = '';
        sub = '';
    }
    return _box(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _label(_stageTitle.toUpperCase()),
        const SizedBox(height: 10),
        Semantics(
          liveRegion: true,
          child: Text(headline,
              style: const TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
        ),
        if (sub.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(sub, style: const TextStyle(fontSize: 14, color: GoetheColors.inkSoft, height: 1.5)),
        ],
        if (f.subtitle != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: GoetheColors.bgLight, borderRadius: BorderRadius.circular(12)),
            child: Text('$who: ${f.subtitle}', style: const TextStyle(fontSize: 15, color: GoetheColors.ink, height: 1.5)),
          ),
        ],
        if (f.stage == 't1_vortrag' && recording && f.noch30Said) ...[
          const SizedBox(height: 12),
          const Text('Noch 30 Sekunden', style: TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.red)),
        ],
        if (f.phase == SprechenPhase.blocked) ...[
          const SizedBox(height: 14),
          ElevatedButton.icon(
            onPressed: () {
              unlockWebAudio();
              f.unblock();
            },
            icon: const Icon(Icons.volume_up_rounded),
            label: const Text('START AUDIO', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.0)),
            style: ElevatedButton.styleFrom(
              backgroundColor: GoetheColors.ink,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
          ),
        ],
        const SizedBox(height: 22),
        Center(
          child: busy
              ? const SizedBox(width: 100, height: 100, child: Center(child: CircularProgressIndicator(strokeWidth: 6, color: GoetheColors.accent)))
              : _MicButton(enabled: userPhase, recording: recording, onTap: _mic),
        ),
        if (recording) ...[
          const SizedBox(height: 14),
          _LevelBar(level: _level),
          const SizedBox(height: 8),
          Center(
            child: Text('Noch ${_mmss(_turnLeft)}',
                style: TextStyle(
                    fontFamily: serif,
                    fontWeight: FontWeight.bold,
                    color: _turnLeft.inSeconds <= 10 ? GoetheColors.red : GoetheColors.inkSoft)),
          ),
        ],
      ]),
    );
  }
}

class _MicButton extends StatelessWidget {
  const _MicButton({required this.enabled, required this.recording, required this.onTap});
  final bool enabled;
  final bool recording;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        enabled: enabled,
        label: recording ? 'Stopp' : 'Sprechen',
        excludeSemantics: true,
        child: GestureDetector(
          onTap: enabled ? onTap : null,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 300),
            width: 100,
            height: 100,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: !enabled ? GoetheColors.inkFaint : (recording ? GoetheColors.accent : GoetheColors.ink),
              border: Border.all(color: Colors.white.withValues(alpha: 0.5), width: 6),
              boxShadow: [
                BoxShadow(
                  color: recording ? GoetheColors.accent.withValues(alpha: 0.4) : Colors.black.withValues(alpha: 0.15),
                  blurRadius: recording ? 30 : 15,
                  spreadRadius: recording ? 8 : 2,
                ),
              ],
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(recording ? Icons.stop_rounded : Icons.mic_rounded, size: 36, color: Colors.white),
                const SizedBox(height: 4),
                Text(recording ? 'Stopp' : 'Sprechen',
                    style: const TextStyle(fontFamily: serif, color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold)),
              ],
            ),
          ),
        ),
      );
}

class _LevelBar extends StatelessWidget {
  const _LevelBar({required this.level});
  final double level;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(4),
        child: LinearProgressIndicator(
          value: (level * 6).clamp(0.0, 1.0),
          minHeight: 8,
          backgroundColor: GoetheColors.bgLight,
          color: GoetheColors.accent,
          semanticsLabel: 'Volume',
        ),
      );
}

class _Circle extends StatelessWidget {
  const _Circle({required this.label, required this.current, required this.done, required this.semantics});
  final String label;
  final bool current;
  final bool done;
  final String semantics;

  @override
  Widget build(BuildContext context) => Semantics(
        label: semantics,
        excludeSemantics: true,
        child: Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: current ? GoetheColors.ink : (done ? GoetheColors.accent : Colors.white.withValues(alpha: 0.6)),
            border: Border.all(color: current || done ? Colors.transparent : GoetheColors.border, width: 1.5),
          ),
          alignment: Alignment.center,
          child: done
              ? const Icon(Icons.check_rounded, size: 18, color: Colors.white)
              : Text(label,
                  style: TextStyle(fontWeight: FontWeight.bold, color: current ? Colors.white : GoetheColors.inkSoft)),
        ),
      );
}
