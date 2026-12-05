import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_session.dart';
import '../exams/module_loader.dart';
import '../router.dart';
import '../services/auth_controller.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';
import '../widgets/shell.dart';
import 'exam_intro_page.dart';
import 'lesen_parts.dart';

/// The exam itself: one timer, Teil tabs, text and questions.
class ExamPage extends StatelessWidget {
  const ExamPage({super.key, required this.ref});
  final ExamRef ref;

  @override
  Widget build(BuildContext context) {
    final auth = AppScope.of(context);
    if (auth.access != AccessStatus.allowed) return GatedShell(child: const SizedBox.shrink());
    return _ExamLoader(ref: ref);
  }
}

class _ExamLoader extends StatefulWidget {
  const _ExamLoader({required this.ref});
  final ExamRef ref;

  @override
  State<_ExamLoader> createState() => _ExamLoaderState();
}

class _ExamLoaderState extends State<_ExamLoader> {
  ExamSession? _session;
  Widget? _message;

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
          setState(() => _message = const UnavailableCard());
        case ModuleLocked():
          setState(() => _message = const LockedCard());
        case ModuleReady(inProgress: null):
          context.go(Routes.examIntro(widget.ref)); // start from the intro
        case ModuleReady():
          final s = state;
          final serverNow = await auth.exams.serverNow();
          if (!mounted) return;
          setState(() {
            _session = ExamSession(
              repo: auth.exams,
              content: s.content,
              attempt: s.inProgress!,
              clockOffset: serverNow.difference(DateTime.now()),
            );
          });
      }
    } catch (_) {
      if (mounted) setState(() => _message = const UnavailableCard(error: true));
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
    if (s == null) {
      return Shell(
        actions: const AccountActions(),
        child: _message ??
            const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator(color: C.amber))),
      );
    }
    return _ExamScreen(session: s, ref: widget.ref);
  }
}

class _ExamScreen extends StatefulWidget {
  const _ExamScreen({required this.session, required this.ref});
  final ExamSession session;
  final ExamRef ref;

  @override
  State<_ExamScreen> createState() => _ExamScreenState();
}

class _ExamScreenState extends State<_ExamScreen> {
  ExamSession get s => widget.session;
  Timer? _retry;

  @override
  void initState() {
    super.initState();
    s.addListener(_changed);
    if (s.remaining == Duration.zero) WidgetsBinding.instance.addPostFrameCallback((_) => _autoSubmit());
  }

  @override
  void dispose() {
    _retry?.cancel();
    s.removeListener(_changed);
    super.dispose();
  }

  void _changed() {
    if (s.timeUp && !s.submitting && _retry == null) _autoSubmit();
    if (mounted) setState(() {});
  }

  void _snack(String text) {
    ScaffoldMessenger.of(context)
      ..clearSnackBars()
      ..showSnackBar(SnackBar(content: Text(text), behavior: SnackBarBehavior.floating));
  }

  Future<void> _autoSubmit() async {
    _retry?.cancel();
    _retry = null;
    try {
      final res = await s.submit();
      if (!mounted) return;
      _snack('Time is up. Your answers were submitted.');
      context.go(Routes.examResult(widget.ref, attemptId: res.id));
    } on SubmitException catch (e) {
      if (!mounted) return;
      if (e.alreadySubmitted) {
        context.go(Routes.examResult(widget.ref, attemptId: s.attempt.id));
        return;
      }
      _snack("Time is up. We couldn't submit yet and will try again.");
      _retry = Timer(const Duration(seconds: 10), _autoSubmit);
    } catch (_) {
      if (!mounted) return;
      _snack("Time is up. We couldn't submit yet and will try again.");
      _retry = Timer(const Duration(seconds: 10), _autoSubmit);
    }
  }

  Future<void> _confirmSubmit() async {
    final open = s.unansweredCount;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: C.sheet,
        title: Text('Submit ${moduleName(widget.ref.module)}?', style: headline(24)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('You answered ${s.answeredCount} of ${s.content.itemCount} questions.', style: bodyText),
            if (open > 0) ...[
              const SizedBox(height: 6),
              Text(open == 1 ? '1 question has no answer.' : '$open questions have no answer.',
                  style: bodyText.copyWith(color: C.red, fontWeight: FontWeight.w700)),
            ],
            const SizedBox(height: 6),
            Text('After submitting you cannot change your answers.', style: bodyText.copyWith(fontSize: 14)),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep working')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: C.ink, foregroundColor: C.paper2, shape: const StadiumBorder()),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Submit'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      final res = await s.submit();
      if (mounted) context.go(Routes.examResult(widget.ref, attemptId: res.id));
    } on SubmitException catch (e) {
      if (!mounted) return;
      if (e.alreadySubmitted) {
        context.go(Routes.examResult(widget.ref, attemptId: s.attempt.id));
      } else {
        _snack(e.code == 'no_access' ? 'You no longer have access to this module.' : "Couldn't submit. Please try again.");
      }
    } catch (_) {
      if (mounted) _snack("Couldn't submit. Check your connection and try again.");
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    final wide = w >= twoColumnWidth;
    return Scaffold(
      backgroundColor: C.paper,
      body: SafeArea(
        child: Column(
          children: [
            _TopBar(session: s, ref: widget.ref, onSubmit: _confirmSubmit, compact: w < 760),
            Expanded(child: LesenTeilView(session: s, wide: wide)),
            _BottomBar(session: s, onSubmit: _confirmSubmit),
          ],
        ),
      ),
    );
  }
}

String formatRemaining(Duration d) {
  final m = d.inMinutes;
  final sec = d.inSeconds % 60;
  return '${m.toString().padLeft(2, '0')}:${sec.toString().padLeft(2, '0')}';
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.session, required this.ref, required this.onSubmit, required this.compact});
  final ExamSession session;
  final ExamRef ref;
  final VoidCallback onSubmit;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final s = session;
    final left = s.remaining;
    final low = left.inMinutes < 5;
    final timer = Semantics(
      label: 'Time left ${formatRemaining(left)}',
      liveRegion: false,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(color: low ? C.red : C.ink, borderRadius: BorderRadius.circular(99)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.timer_outlined, size: 18, color: C.paper2),
            const SizedBox(width: 6),
            Text(formatRemaining(left),
                style: const TextStyle(color: C.paper2, fontWeight: FontWeight.w700, fontSize: 15, fontFeatures: [FontFeature.tabularFigures()])),
          ],
        ),
      ),
    );
    final save = switch (s.saveState) {
      SaveState.saved => ('Saved', C.muted),
      SaveState.saving => ('Saving…', C.muted),
      SaveState.failed => ('Not saved – retrying', C.red),
    };
    final tabs = SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final (i, p) in s.content.parts.indexed)
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: Semantics(
                button: true,
                selected: i == s.teilIndex,
                label: 'Teil ${p.teil}, ${s.answeredIn(p)} of ${p.itemIds.length} answered',
                excludeSemantics: true,
                onTap: () => s.goTo(i),
                child: GestureDetector(
                  onTap: () => s.goTo(i),
                  child: MouseRegion(
                    cursor: SystemMouseCursors.click,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                      decoration: BoxDecoration(
                        color: i == s.teilIndex ? C.white : Colors.transparent,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: i == s.teilIndex ? C.ink : C.line, width: 1.5),
                      ),
                      child: Text.rich(TextSpan(children: [
                        TextSpan(text: 'Teil ${p.teil} ', style: const TextStyle(fontWeight: FontWeight.w700)),
                        TextSpan(
                          text: '${s.answeredIn(p)}/${p.itemIds.length}',
                          style: TextStyle(
                              color: s.answeredIn(p) == p.itemIds.length ? C.pass : C.muted, fontWeight: FontWeight.w700),
                        ),
                      ]), style: const TextStyle(fontSize: 14, color: C.ink)),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
    final tools = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (!compact) Text(save.$1, style: TextStyle(fontSize: 13, color: save.$2)),
        const SizedBox(width: 8),
        Tooltip(
          message: s.highlighter ? 'Highlighter on: select text to mark it' : 'Highlighter',
          child: Semantics(
            button: true,
            toggled: s.highlighter,
            label: 'Highlighter',
            excludeSemantics: true,
            onTap: s.toggleHighlighter,
            child: IconButton(
              onPressed: s.toggleHighlighter,
              style: IconButton.styleFrom(backgroundColor: s.highlighter ? const Color(0xFFFFE680) : Colors.transparent),
              icon: const Icon(Icons.border_color_outlined, size: 20, color: C.ink),
            ),
          ),
        ),
        if (s.marks.keys.any((k) => k.startsWith('t${s.part.teil}-')))
          Tooltip(
            message: 'Remove highlights in this Teil',
            child: IconButton(
              onPressed: () => s.clearMarks(prefix: 't${s.part.teil}-'),
              icon: const Icon(Icons.format_color_reset_outlined, size: 20, color: C.ink2),
            ),
          ),
        const SizedBox(width: 6),
        timer,
        const SizedBox(width: 10),
        FilledButton(
          onPressed: s.submitting ? null : onSubmit,
          style: FilledButton.styleFrom(backgroundColor: C.ink, foregroundColor: C.paper2, shape: const StadiumBorder()),
          child: Text(s.submitting ? 'Submitting…' : 'Submit'),
        ),
      ],
    );
    return Container(
      decoration: const BoxDecoration(color: C.paper2, border: Border(bottom: BorderSide(color: C.line))),
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
      child: compact
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(children: [Expanded(child: _Title(ref: ref, compact: true)), tools]),
                const SizedBox(height: 8),
                tabs,
              ],
            )
          : Row(
              children: [
                _Title(ref: ref),
                const SizedBox(width: 18),
                Expanded(child: tabs),
                tools,
              ],
            ),
    );
  }
}

class _Title extends StatelessWidget {
  const _Title({required this.ref, this.compact = false});
  final ExamRef ref;
  final bool compact;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(compact ? '${moduleName(ref.module)} ${ref.exam}' : '${moduleName(ref.module)} · Exam ${ref.exam}',
              style: headline(compact ? 17 : 18), maxLines: 1, overflow: TextOverflow.ellipsis),
          if (!compact) Text(levelTitle(ref.provider, ref.level), style: const TextStyle(fontSize: 12.5, color: C.muted)),
        ],
      );
}

class _BottomBar extends StatelessWidget {
  const _BottomBar({required this.session, required this.onSubmit});
  final ExamSession session;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final s = session;
    final i = s.teilIndex;
    final last = i == s.content.parts.length - 1;
    return Container(
      decoration: const BoxDecoration(color: C.paper2, border: Border(top: BorderSide(color: C.line))),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: Row(
        children: [
          if (i > 0)
            OutlinedButton.icon(
              onPressed: () => s.goTo(i - 1),
              icon: const Icon(Icons.chevron_left_rounded),
              label: Text('Teil ${s.content.parts[i - 1].teil}'),
              style: OutlinedButton.styleFrom(foregroundColor: C.ink, shape: const StadiumBorder()),
            ),
          const Spacer(),
          if (!last)
            FilledButton.icon(
              onPressed: () => s.goTo(i + 1),
              icon: const Icon(Icons.chevron_right_rounded),
              label: Text('Teil ${s.content.parts[i + 1].teil}'),
              iconAlignment: IconAlignment.end,
              style: FilledButton.styleFrom(backgroundColor: C.ink, foregroundColor: C.paper2, shape: const StadiumBorder()),
            )
          else
            FilledButton(
              onPressed: s.submitting ? null : onSubmit,
              style: FilledButton.styleFrom(backgroundColor: C.amber, foregroundColor: C.white, shape: const StadiumBorder()),
              child: const Text('Finish and submit'),
            ),
        ],
      ),
    );
  }
}
