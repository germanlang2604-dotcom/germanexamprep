// Based on the mobile app's lib/screens/goethe_lesen_page.dart: app bar with
// "Restzeit", module name and Teil circles 1–5, notebook-lined body, one
// button at the bottom ("FERTIG / NÄCHSTER TEIL", last Teil "MODUL BEENDEN").
// Web changes:
// - data: ExamSession (answers saved to web_attempts, time from the server's
//   started_at, submit through web-submit) instead of ExamProvider;
// - B2 Teile use the closest mobile widgets: speaker picker (Teil 1), the
//   Zuordnung dropdown with once-only options (Teile 2, 4, 5), option tiles
//   (Teil 3), forum-comment cards (Teil 4 opinions);
// - reading texts can be highlighted (app bar marker), pictures are optional;
// - leaving keeps the attempt (time runs on); MODUL BEENDEN submits at once,
//   as in the mobile app;
// - desktop (≥ 900 px): same app bar and bottom button; texts on the left
//   and tasks on the right, each scrolling on its own, text scaled to ~17.5 px.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_session.dart';
import '../exams/lesen_content.dart';
import '../exams/exam_run.dart';
import '../exams/module_loader.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';
import '../widgets/marked_text.dart';

class LesenPage extends StatelessWidget {
  const LesenPage({super.key, required this.ref});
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
  ExamSession? _session;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final auth = AppScope.read(context);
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
          // telc: Leseverstehen and Sprachbausteine are one block on one clock.
          var content = s.content;
          AttemptRecord? second;
          var secondIds = <String>{};
          for (final m in s.content.blockModules.skip(1)) {
            final other = await loadModuleState(auth, ExamRef(widget.ref.provider, widget.ref.level, widget.ref.exam, m));
            if (other is! ModuleReady || !runOwns(auth, other.entry.ref, other.inProgress?.id)) continue;
            content = LesenContent.block(s.module.content, other.module.content);
            second = other.inProgress;
            secondIds = {for (final p in other.content.parts) ...p.itemIds};
          }
          final serverNow = await auth.exams.serverNow();
          if (!mounted) return;
          setState(() {
            _session = ExamSession(
              repo: auth.exams,
              content: content,
              attempt: s.inProgress!,
              clockOffset: serverNow.difference(DateTime.now()),
              second: second,
              secondIds: secondIds,
            );
          });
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
    if (s != null) return _LesenScreen(session: s, ref: widget.ref);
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

class _LesenScreen extends StatefulWidget {
  const _LesenScreen({required this.session, required this.ref});
  final ExamSession session;
  final ExamRef ref;

  @override
  State<_LesenScreen> createState() => _LesenScreenState();
}

class _LesenScreenState extends State<_LesenScreen> {
  final ScrollController _scrollController = ScrollController();
  final ScrollController _taskScroll = ScrollController();
  int _maxVisitedTeil = 1;
  Timer? _retry;
  SaveState _lastSave = SaveState.saved;

  ExamSession get s => widget.session;
  int get _activeTeil => s.teilIndex + 1;

  @override
  void initState() {
    super.initState();
    s.addListener(_changed);
    if (s.remaining == Duration.zero) WidgetsBinding.instance.addPostFrameCallback((_) => _submit(auto: true));
  }

  @override
  void dispose() {
    _retry?.cancel();
    s.removeListener(_changed);
    _scrollController.dispose();
    _taskScroll.dispose();
    super.dispose();
  }

  void _changed() {
    if (s.timeUp && !s.submitting && _retry == null) _submit(auto: true);
    if (s.saveState == SaveState.failed && _lastSave != SaveState.failed) {
      _snack('Failed to save! Retrying…', GoetheColors.red);
    }
    _lastSave = s.saveState;
    if (mounted) setState(() {});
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

  void _scrollToTop() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) _scrollController.jumpTo(0.0);
      if (_taskScroll.hasClients) _taskScroll.jumpTo(0.0);
    });
  }

  void _goTo(int teil) {
    s.goTo(teil - 1);
    _scrollToTop();
  }

  void _answer(String id, String? key) {
    s.setAnswer(id, key);
    if (_activeTeil != _maxVisitedTeil) showGoetheSavedSnack(context);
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


  /// Submits, then opens the next module's countdown or the result.
  Future<void> _submit({bool auto = false}) async {
    _retry?.cancel();
    _retry = null;
    final AuthController auth = AppScope.read(context);
    try {
      final res = await s.submit();
      if (!mounted) return;
      if (auto) _snack('Time is up. Your answers have been submitted.', GoetheColors.accent);
      await _after(auth, res.id);
    } on SubmitException catch (e) {
      if (!mounted) return;
      if (e.alreadySubmitted) {
        await _after(auth, s.attempt.id);
      } else if (auto) {
        _retryLater();
      } else {
        _snack(e.code == 'no_access' ? 'Kein Zugriff auf dieses Modul.' : 'Submission failed. Please try again.',
            GoetheColors.red);
      }
    } catch (_) {
      if (!mounted) return;
      if (auto) {
        _retryLater();
      } else {
        _snack('Submission failed. Please check your internet connection.', GoetheColors.red);
      }
    }
  }

  void _retryLater() {
    _snack('Time is up. Retrying the submission…', GoetheColors.red);
    _retry = Timer(const Duration(seconds: 10), () => _submit(auto: true));
  }

  Future<void> _after(AuthController auth, String attemptId) async {
    // telc C1: a pause follows the Lesen + Sprachbausteine block.
    if (s.content.pauseAfterMinutes > 0) auth.run?.pauseMinutes = s.content.pauseAfterMinutes;
    ExamRef? next;
    try {
      next = await nextModule(auth, widget.ref);
    } catch (_) {}
    if (!mounted) return;
    // As in the mobile app: straight on to the next module's countdown
    // (a locked one shows the end of the free preview there).
    context.go(next != null ? Routes.examIntro(next) : Routes.examResult(widget.ref));
  }

  /// Desktop: texts left, tasks right, each with its own scrolling.
  Widget _desktopBody(BuildContext context) {
    final mq = MediaQuery.of(context);
    Widget pane(ScrollController c, LesenPane which) => Scrollbar(
          controller: c,
          child: SingleChildScrollView(
            controller: c,
            padding: const EdgeInsets.fromLTRB(28, 24, 28, 32),
            child: LesenTeil(session: s, part: s.part, onAnswer: _answer, pane: which),
          ),
        );
    return MediaQuery(
      data: mq.copyWith(textScaler: const TextScaler.linear(desktopTextScale)),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1400),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(flex: 11, child: pane(_scrollController, LesenPane.texts)),
              const VerticalDivider(width: 1.5, thickness: 1.5, color: GoetheColors.border),
              Expanded(flex: 9, child: pane(_taskScroll, LesenPane.tasks)),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bool isLastTeil = _activeTeil == s.content.parts.length;
    final bool isRetroTeil = _activeTeil != _maxVisitedTeil;
    final name = moduleName(widget.ref.module);

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (!didPop) await _handleBack();
      },
      child: Scaffold(
        backgroundColor: GoetheColors.bg,
        appBar: AppBar(
          title: Semantics(
            label: 'Restzeit ${_format(s.remaining)}',
            excludeSemantics: true,
            child: Text(
              'Restzeit: ${_format(s.remaining)}',
              style: TextStyle(
                  fontFamily: serif,
                  fontWeight: FontWeight.w900,
                  color: s.remaining.inMinutes < 5 ? GoetheColors.red : GoetheColors.ink,
                  letterSpacing: 1.0),
            ),
          ),
          centerTitle: true,
          backgroundColor: GoetheColors.bgLight,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: _handleBack),
          actions: [
            Semantics(
              button: true,
              toggled: s.highlighter,
              label: 'Highlighter',
              excludeSemantics: true,
              onTap: s.toggleHighlighter,
              child: IconButton(
                tooltip: s.highlighter ? 'Highlighter on: select text' : 'Highlighter',
                onPressed: s.toggleHighlighter,
                style: IconButton.styleFrom(backgroundColor: s.highlighter ? markColor : Colors.transparent),
                icon: const Icon(Icons.border_color_outlined, color: GoetheColors.ink),
              ),
            ),
            const SizedBox(width: 8),
          ],
          automaticallyImplyLeading: false,
          elevation: 0,
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(110),
            child: Column(
              children: [
                const Divider(height: 1, color: GoetheColors.border, thickness: 1.5),
                const SizedBox(height: 16),
                Text(name,
                    style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 18, color: GoetheColors.ink)),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(s.content.parts.length, (i) {
                    final bool sel = _activeTeil == i + 1;
                    final p = s.content.parts[i];
                    return Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 5),
                      child: Semantics(
                        button: true,
                        selected: sel,
                        label: 'Teil ${i + 1}, ${s.answeredIn(p)} of ${p.itemIds.length} answered',
                        excludeSemantics: true,
                        onTap: () => _goTo(i + 1),
                        child: GestureDetector(
                          onTap: () => _goTo(i + 1),
                          child: Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: sel ? GoetheColors.accent : Colors.transparent,
                              shape: BoxShape.circle,
                              border: Border.all(color: sel ? GoetheColors.accent : GoetheColors.inkFaint, width: 1.5),
                            ),
                            child: Center(
                              child: Text('${i + 1}',
                                  style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      fontSize: 15,
                                      color: sel ? Colors.white : GoetheColors.inkSoft)),
                            ),
                          ),
                        ),
                      ),
                    );
                  }),
                ),
                const SizedBox(height: 12),
              ],
            ),
          ),
        ),
        body: CustomPaint(
          painter: GoetheNotebookLinesPainter(),
          child: isDesktop(context)
              ? _desktopBody(context)
              : SingleChildScrollView(
                  controller: _scrollController,
                  padding: const EdgeInsets.all(20),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 820),
                      child: LesenTeil(session: s, part: s.part, onAnswer: _answer),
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
                constraints: const BoxConstraints(maxWidth: 820),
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
                    onPressed: isRetroTeil || s.submitting
                        ? null
                        : () {
                            if (!isLastTeil) {
                              final int next = _activeTeil + 1;
                              setState(() => _maxVisitedTeil = next);
                              _goTo(next);
                            } else {
                              _submit();
                            }
                          },
                    child: Text(
                      s.submitting
                          ? 'WIRD ABGEGEBEN…'
                          : isRetroTeil
                              ? 'BEREITS ABGESCHLOSSEN'
                              : isLastTeil
                                  ? 'MODUL BEENDEN / KEINE RÜCKKEHR'
                                  : 'FERTIG / NÄCHSTER TEIL',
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
}

String _format(Duration d) =>
    '${d.inMinutes.toString().padLeft(2, '0')}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';

/// Which part of a Teil to build: everything in one column (phone), or the
/// texts / the tasks for the desktop's two panes.
enum LesenPane { all, texts, tasks }

/// One Teil of a B2 Lesen module, built from the mobile Goethe widgets.
class LesenTeil extends StatelessWidget {
  const LesenTeil({super.key, required this.session, required this.part, required this.onAnswer, this.pane = LesenPane.all});
  final ExamSession session;
  final LesenPart part;
  final void Function(String id, String? key) onAnswer;
  final LesenPane pane;

  ExamSession get s => session;

  Widget _marked(String block, String text) => MarkedText(
        key: ValueKey('mt-$block'),
        segments: [Seg(text)],
        marks: s.marks[block] ?? const [],
        highlighter: s.highlighter,
        onMark: (a, b) => s.addMark(block, a, b),
        style: GoetheInfoCard.textStyle,
      );

  Map<String, String> _usedBy(String itemId) => {
        for (final key in part.uniqueKeys ?? const <String>[])
          if (s.usedBy(part, key, except: itemId) != null) key: s.usedBy(part, key, except: itemId)!,
      };

  Widget _header() => GoetheSectionHeader(
        title: part.label,
        // telc Teile have no time of their own (one clock for the block).
        subtitle: '${part.instructions}\nAufgaben ${part.range}${part.recommendedMinutes > 0 ? ' · ca. ${part.recommendedMinutes} Minuten' : ''}',
      );

  /// One choice row per option (richtig / falsch / nicht im Text, or a–c).
  Widget _options(String id, List<Choice> options, {bool showKey = true}) => Column(
        children: [
          for (final o in options)
            GoetheOptionTile(
              label: showKey ? (o.key == '-' ? '–' : o.key) : '',
              text: o.text,
              isSelected: s.answers[id] == o.key,
              semanticsLabel: 'Aufgabe $id: ${o.text}',
              onTap: () => onAnswer(id, o.key),
            ),
        ],
      );

  String _titled(String title) => part.overline.isEmpty ? title : '${part.overline}  ·  $title';

  /// A text with gaps: each gap shows its number and the chosen answer.
  Widget _gapText(String block, List<List<Segment>> paragraphs, String Function(String gap) shown) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (i, para) in paragraphs.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: MarkedText(
                key: ValueKey('mt-$block-p$i'),
                segments: [
                  for (final seg in para)
                    if (seg.gap == null)
                      Seg(seg.text ?? '')
                    else
                      Seg(' (${seg.gap}: ${shown(seg.gap!)}) ',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: s.answers[seg.gap!] == null
                                ? GoetheColors.accent
                                : GoetheColors.accentDark,
                            backgroundColor: GoetheColors.accent.withValues(alpha: .12),
                          )),
                ],
                marks: s.marks['$block-p$i'] ?? const [],
                highlighter: s.highlighter,
                onMark: (a, b) => s.addMark('$block-p$i', a, b),
                style: GoetheInfoCard.textStyle,
              ),
            ),
        ],
      );

  /// Mobile Teil 3/4 situation box: numbered prompt + Zuordnung dropdown.
  Widget _zuordnung(String id, String prompt, List<Choice> choices, {Widget? extra, String? semantics}) {
    final selected = s.answers[id];
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: selected != null ? GoetheColors.accent : GoetheColors.border, width: selected != null ? 1.5 : 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('$id. $prompt',
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: GoetheColors.ink, height: 1.45)),
          const SizedBox(height: 10),
          GoetheZuordnungDropdown(
            currentValue: selected,
            options: [for (final c in choices) c.key],
            labels: {for (final c in choices) c.key: c.text},
            usedBy: _usedBy(id),
            semanticsLabel: semantics ?? 'Aufgabe $id',
            onChanged: (v) => onAnswer(id, v),
          ),
          if (extra != null) ...[const SizedBox(height: 10), extra],
        ],
      ),
    );
  }

  /// List of once-only choices, used ones greyed with their item.
  Widget _choiceList(List<Choice> choices) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final c in choices)
            Opacity(
              opacity: s.usedBy(part, c.key) == null ? 1 : .45,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 24,
                      child: Text(c.key.toUpperCase(),
                          style: const TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.accent, fontSize: 13.5)),
                    ),
                    Expanded(child: Text(c.text, style: GoetheInfoCard.textStyle)),
                    if (s.usedBy(part, c.key) != null)
                      Text('  → ${s.usedBy(part, c.key)}',
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: GoetheColors.inkSoft)),
                  ],
                ),
              ),
            ),
        ],
      );

  @override
  Widget build(BuildContext context) {
    final p = part;
    final split = pane != LesenPane.all;
    final texts = <Widget>[];
    final tasks = <Widget>[];
    switch (p) {
      case PersonsPart():
        if (p.title.isNotEmpty) {
          texts.add(Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(_titled(p.title),
                style: const TextStyle(fontFamily: serif, fontSize: 17, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
          ));
        }
        for (final person in p.persons) {
          texts.add(GoetheInfoCard(
            title: '${person.key.toUpperCase()}  ·  ${person.name}${person.role.isEmpty ? '' : ', ${person.role}'}',
            body: _marked('t${p.teil}-${person.key}', person.text),
          ));
        }
        final sprecher = [
          for (final person in p.persons) {'label': person.key, 'name': person.name},
          if (p.nobodyKey != null) {'label': p.nobodyKey!, 'name': p.nobodyName},
        ];
        for (final item in p.items) {
          tasks.add(GoetheQuestionBox(
            id: item.id,
            question: item.text,
            child: GoetheSprecherPicker(
              sprecher: sprecher,
              value: s.answers[item.id],
              semanticsPrefix: 'Aufgabe ${item.id}',
              onChanged: (v) => onAnswer(item.id, s.answers[item.id] == v ? null : v),
            ),
          ));
        }
      case JudgePart():
        texts.add(GoetheInfoCard(
          title: p.titlePlaceholder,
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final para in p.paragraphs)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: 26,
                        child: Text('${para.n}',
                            style: const TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.accent, fontSize: 13.5)),
                      ),
                      Expanded(child: _marked('t${p.teil}-p${para.n}', para.text)),
                    ],
                  ),
                ),
            ],
          ),
        ));
        if (p.itemsHeading.isNotEmpty) {
          tasks.add(Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(p.itemsHeading, style: const TextStyle(fontWeight: FontWeight.w600, color: GoetheColors.ink, fontSize: 14)),
          ));
        }
        for (final item in p.items) {
          tasks.add(GoetheQuestionBox(id: item.id, question: item.text, child: _options(item.id, p.options)));
        }
        tasks.add(GoetheQuestionBox(id: p.macroId, question: p.macroRubric, child: _options(p.macroId, p.macroOptions)));
      case GapPart():
        texts.add(GoetheInfoCard(
          title: _titled(p.title),
          source: p.lead,
          body: _gapText('t${p.teil}', p.paragraphs, (gap) => (s.answers[gap] ?? '…').toUpperCase()),
        ));
        (split ? tasks : texts).add(GoetheInfoCard(title: p.wordBox ? 'Wörter' : 'Sätze', body: _choiceList(p.sentences)));
        for (final id in p.ids) {
          tasks.add(_zuordnung(id, p.wordBox ? 'Welches Wort passt in Lücke $id?' : 'Welcher Satz passt in Lücke $id?', p.sentences,
              semantics: 'Lücke $id'));
        }
      case GapOptionsPart():
        texts.add(GoetheInfoCard(
          title: _titled(p.title),
          source: p.lead,
          body: _gapText('t${p.teil}', p.paragraphs, (gap) {
            final a = s.answers[gap];
            if (a == null) return '…';
            return p.item(gap)?.options.firstWhere((o) => o.key == a, orElse: () => Choice(a, a)).text ?? a;
          }),
        ));
        for (final item in p.items) {
          tasks.add(GoetheQuestionBox(
            id: item.id,
            question: 'Lücke ${item.id}',
            child: Column(
              children: [
                for (final o in item.options)
                  GoetheOptionTile(
                    label: o.key,
                    text: o.text,
                    isSelected: s.answers[item.id] == o.key,
                    semanticsLabel: 'Lücke ${item.id}: ${o.key}',
                    onTap: () => onAnswer(item.id, o.key),
                  ),
              ],
            ),
          ));
        }
      case McPart():
        texts.add(GoetheInfoCard(
          title: _titled(p.title),
          source: p.lead,
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final (i, para) in p.paragraphs.indexed)
                Padding(padding: const EdgeInsets.only(bottom: 10), child: _marked('t3-p$i', para)),
            ],
          ),
        ));
        for (final item in p.items) {
          tasks.add(GoetheQuestionBox(
            id: item.id,
            question: item.stem,
            child: Column(
              children: [
                for (final o in item.options)
                  GoetheOptionTile(
                    label: o.key,
                    text: o.text,
                    isSelected: s.answers[item.id] == o.key,
                    semanticsLabel: 'Aufgabe ${item.id}: ${o.key}',
                    onTap: () => onAnswer(item.id, o.key),
                  ),
              ],
            ),
          ));
        }
      case OpinionsPart():
        // Mobile Teil 4 comment cards: name line in the accent colour.
        for (final o in p.opinions) {
          final used = s.usedBy(p, o.key);
          texts.add(Opacity(
            opacity: used == null ? 1 : .6,
            child: Container(
              margin: const EdgeInsets.only(bottom: 16),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.5),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: GoetheColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text('${o.key.toUpperCase()}. ${o.signature}',
                            style: const TextStyle(
                                fontFamily: serif, fontSize: 15, fontWeight: FontWeight.bold, color: GoetheColors.accent)),
                      ),
                      if (used != null)
                        Text('→ $used',
                            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold, color: GoetheColors.inkSoft)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  _marked('t4-${o.key}', o.text),
                ],
              ),
            ),
          ));
        }
        final choices = [for (final o in p.opinions) Choice(o.key, o.signature)];
        for (final item in p.items) {
          tasks.add(_zuordnung(item.id, item.text, choices));
        }
      case SectionsPart():
        final contents = GoetheInfoCard(
          title: split ? 'Inhaltsverzeichnis' : p.documentTitle,
          body: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (!split) ...[
                const Text('Inhaltsverzeichnis',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 13.5, color: GoetheColors.ink)),
                const SizedBox(height: 6),
              ],
              _choiceList(p.headings),
            ],
          ),
        );
        if (split) {
          // Desktop: the document's sections on the left, the contents list
          // and one picker per section on the right.
          texts.add(GoetheInfoCard(
            title: p.documentTitle,
            body: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final item in p.items) ...[
                  Text('${item.section}  ·  Aufgabe ${item.id}',
                      style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 14, color: GoetheColors.accent)),
                  const SizedBox(height: 4),
                  _marked('t5-${item.id}', item.text),
                  const SizedBox(height: 14),
                ],
              ],
            ),
          ));
          tasks.add(contents);
        } else {
          texts.add(contents);
        }
        for (final item in p.items) {
          tasks.add(_zuordnung(
            item.id,
            '${item.section}: Welche Überschrift passt?',
            p.headings,
            semantics: item.section,
            extra: split ? null : _marked('t5-${item.id}', item.text),
          ));
        }
    }
    final questionsFirst = p is PersonsPart && p.questionsFirst;
    final children = switch (pane) {
      LesenPane.all => questionsFirst ? [_header(), ...tasks, ...texts] : [_header(), ...texts, ...tasks],
      LesenPane.texts => [_header(), ...texts],
      LesenPane.tasks => [
          GoetheSectionHeader(title: 'Aufgaben ${p.range}', subtitle: p.task.isEmpty ? null : p.task),
          ...tasks,
        ],
    };
    return Column(
      crossAxisAlignment: pane == LesenPane.tasks ? CrossAxisAlignment.stretch : CrossAxisAlignment.start,
      children: children,
    );
  }
}
