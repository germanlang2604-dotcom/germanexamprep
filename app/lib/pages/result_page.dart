import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_session.dart';
import '../exams/lesen_content.dart';
import '../exams/module_loader.dart';
import '../router.dart';
import '../theme.dart';
import '../widgets/app_scope.dart';
import '../widgets/form_bits.dart';
import '../widgets/gate.dart';
import '../widgets/marked_text.dart';
import '../widgets/shell.dart';
import 'exam_intro_page.dart';

/// Score, Prädikat, per-Teil counts and, per item, the answer, the right
/// answer and the evidence sentence (also marked in the text).
class ResultPage extends StatelessWidget {
  const ResultPage({super.key, required this.ref, this.attemptId});
  final ExamRef ref;
  final String? attemptId;

  @override
  Widget build(BuildContext context) => GatedShell(child: _Result(ref: ref, attemptId: attemptId));
}

class _Loaded {
  _Loaded(this.attempt, this.content);
  final AttemptRecord attempt;
  final LesenContent? content;
}

class _Result extends StatefulWidget {
  const _Result({required this.ref, this.attemptId});
  final ExamRef ref;
  final String? attemptId;

  @override
  State<_Result> createState() => _ResultState();
}

class _ResultState extends State<_Result> {
  late Future<_Loaded?> _data;

  @override
  void initState() {
    super.initState();
    _data = _load();
  }

  Future<_Loaded?> _load() async {
    final auth = AppScope.read(context);
    final module = await auth.exams.loadModule(widget.ref.provider, widget.ref.level, widget.ref.exam, widget.ref.module);
    AttemptRecord? attempt;
    if (widget.attemptId != null) {
      attempt = await auth.exams.attempt(widget.attemptId!);
    } else if (module != null) {
      attempt = await auth.exams.latestScored(module.id);
    } else {
      final cat = await auth.loadCatalog();
      final id = cat.where((e) => e.ref == widget.ref).map((e) => e.moduleId).firstOrNull;
      if (id != null) attempt = await auth.exams.latestScored(id);
    }
    if (attempt == null || !attempt.scored) return null;
    // Content is shown with the evidence when the module is still readable.
    return _Loaded(attempt, module == null ? null : LesenContent(module.content));
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_Loaded?>(
      future: _data,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator(color: C.amber)));
        }
        if (snap.hasError) return const UnavailableCard(error: true);
        final d = snap.data;
        if (d == null) {
          return CenteredCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const CardHeader(title: 'No result yet', subtitle: 'Finish the module to see your result here.'),
                PillButton(label: 'Back to your exams', onPressed: () => context.go(Routes.home)),
              ],
            ),
          );
        }
        return _ResultBody(ref: widget.ref, attempt: d.attempt, content: d.content);
      },
    );
  }
}

class _ResultBody extends StatelessWidget {
  const _ResultBody({required this.ref, required this.attempt, required this.content});
  final ExamRef ref;
  final AttemptRecord attempt;
  final LesenContent? content;

  @override
  Widget build(BuildContext context) {
    final c = attempt.criteria ?? const {};
    final score = (attempt.score ?? 0).round();
    final passed = c['passed'] == true;
    final items = [for (final i in (attempt.feedback?['items'] as List? ?? const [])) Map<String, dynamic>.from(i as Map)];
    final parts = [for (final p in (c['parts'] as List? ?? const [])) Map<String, dynamic>.from(p as Map)];
    final w = MediaQuery.sizeOf(context).width;
    return SizedBox(
      width: double.infinity,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Eyebrow('${levelLine(ref)} · ${moduleName(ref.module)}'),
          const SizedBox(height: 18),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.end,
            spacing: 18,
            runSpacing: 10,
            children: [
              Semantics(
                label: 'Score $score of 100',
                excludeSemantics: true,
                child: Text.rich(TextSpan(children: [
                  TextSpan(text: '$score', style: headline(w < 600 ? 72 : 96)),
                  TextSpan(text: ' / 100', style: headline(28).copyWith(color: C.muted)),
                ])),
              ),
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                      decoration: BoxDecoration(color: passed ? C.pass : C.red, borderRadius: BorderRadius.circular(99)),
                      child: Text(passed ? 'Bestanden' : 'Nicht bestanden',
                          style: const TextStyle(color: C.white, fontWeight: FontWeight.w700, fontSize: 14)),
                    ),
                    const SizedBox(height: 8),
                    Text('${c['predicate'] ?? ''} · ${attempt.rawScore ?? 0} of ${c['maxRaw'] ?? items.length} correct',
                        style: const TextStyle(fontSize: 16, color: C.ink2)),
                  ],
                ),
              ),
            ],
          ),
          if (c['overdue'] == true)
            const Padding(
              padding: EdgeInsets.only(top: 6),
              child: Text('Submitted after the time was up: your saved answers were scored.',
                  style: TextStyle(fontSize: 14, color: C.ink2)),
            ),
          const SizedBox(height: 22),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              for (final p in parts)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(color: C.sheet, borderRadius: BorderRadius.circular(12), border: Border.all(color: C.line)),
                  child: Text('Teil ${p['teil']}: ${p['correct']}/${p['total']}',
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                ),
            ],
          ),
          const SizedBox(height: 22),
          Wrap(spacing: 12, runSpacing: 10, children: [
            PillButton(label: 'Try again', expand: false, onPressed: () => context.go(Routes.examIntro(ref))),
            PillButton(label: 'Back to your exams', expand: false, outlined: true, onPressed: () => context.go(Routes.home)),
          ]),
          const SizedBox(height: 36),
          for (final p in parts) _TeilReview(teil: p['teil'] as int, items: items.where((i) => i['teil'] == p['teil']).toList(), content: content),
          const SizedBox(height: 20),
          const Text(
            'Dies ist eine Simulation. Das Ergebnis ist eine Einschätzung und kein offizielles Goethe-Ergebnis.',
            style: TextStyle(fontSize: 13.5, color: C.muted, fontStyle: FontStyle.italic),
          ),
        ],
      ),
    );
  }
}

class _TeilReview extends StatelessWidget {
  const _TeilReview({required this.teil, required this.items, required this.content});
  final int teil;
  final List<Map<String, dynamic>> items;
  final LesenContent? content;

  LesenPart? get part => content?.parts.where((p) => p.teil == teil).firstOrNull;

  @override
  Widget build(BuildContext context) {
    final p = part;
    return Padding(
      padding: const EdgeInsets.only(bottom: 30),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Teil $teil', style: headline(26)),
          const SizedBox(height: 12),
          for (final i in items) _ItemReview(item: i, part: p),
          if (p != null)
            Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: const Text('Show the text with the evidence marked',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: C.amber)),
                children: [_EvidenceText(part: p, items: items)],
              ),
            ),
        ],
      ),
    );
  }
}

/// How an answer key reads in this Teil, e.g. "c · Theo" or "b · Ausfall …".
String describeKey(LesenPart? p, String? key, {String? itemId}) {
  if (key == null) return '—';
  String? text;
  switch (p) {
    case final PersonsPart x:
      text = x.persons.where((e) => e.key == key).firstOrNull?.name;
    case final GapPart x:
      text = x.sentences.where((e) => e.key == key).firstOrNull?.text;
    case final McPart x:
      text = x.items.where((e) => e.id == itemId).firstOrNull?.options.where((o) => o.key == key).firstOrNull?.text;
    case final OpinionsPart x:
      text = x.opinions.where((e) => e.key == key).firstOrNull?.signature;
    case final SectionsPart x:
      text = x.headings.where((e) => e.key == key).firstOrNull?.text;
    case null:
      break;
  }
  return text == null ? key : '$key · $text';
}

String promptOf(LesenPart? p, String id) => switch (p) {
      final PersonsPart x => x.items.where((i) => i.id == id).firstOrNull?.text ?? '',
      GapPart() => 'Lücke $id',
      final McPart x => x.items.where((i) => i.id == id).firstOrNull?.stem ?? '',
      final OpinionsPart x => x.items.where((i) => i.id == id).firstOrNull?.text ?? '',
      final SectionsPart x => x.items.where((i) => i.id == id).firstOrNull?.section ?? '',
      null => '',
    };

class _ItemReview extends StatelessWidget {
  const _ItemReview({required this.item, required this.part});
  final Map<String, dynamic> item;
  final LesenPart? part;

  @override
  Widget build(BuildContext context) {
    final id = '${item['id']}';
    final ok = item['isCorrect'] == true;
    final given = item['given'] as String?;
    final correct = item['correct'] as String?;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: C.sheet,
        borderRadius: BorderRadius.circular(12),
        border: Border(left: BorderSide(color: ok ? C.pass : C.red, width: 4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('$id  ', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              Expanded(child: Text(promptOf(part, id), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500))),
              Icon(ok ? Icons.check_circle_rounded : Icons.cancel_rounded, color: ok ? C.pass : C.red, size: 20),
            ],
          ),
          const SizedBox(height: 6),
          Text('Your answer: ${describeKey(part, given, itemId: id)}',
              style: TextStyle(fontSize: 14.5, color: ok ? C.pass : C.red, fontWeight: FontWeight.w600)),
          if (!ok)
            Text('Correct: ${describeKey(part, correct, itemId: id)}',
                style: const TextStyle(fontSize: 14.5, color: C.ink, fontWeight: FontWeight.w600)),
          if (item['evidence'] != null) ...[
            const SizedBox(height: 6),
            Text('„${(item['evidence'] as String).replaceAll(RegExp(r'\s*\[\d+\]\s*'), ' … ')}“',
                style: const TextStyle(fontSize: 14.5, height: 1.5, color: C.ink2, fontStyle: FontStyle.italic)),
          ],
        ],
      ),
    );
  }
}

/// The Teil's texts with every evidence sentence marked green.
class _EvidenceText extends StatelessWidget {
  const _EvidenceText({required this.part, required this.items});
  final LesenPart part;
  final List<Map<String, dynamic>> items;

  List<Mark> _marks(String text) => [for (final i in items) ...findEvidence(text, i['evidence'] as String?)];

  Widget _block(String label, String text) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (label.isNotEmpty) Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            MarkedText(segments: [Seg(text)], evidence: _marks(text)),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final p = part;
    final blocks = <Widget>[
      ...switch (p) {
        final PersonsPart x => [for (final e in x.persons) _block('${e.key} · ${e.name}', e.text)],
        final GapPart x => [
            for (final para in x.paragraphs)
              _block('', para.map((s) => s.text ?? ' [${s.gap}] ').join()),
          ],
        final McPart x => [for (final para in x.paragraphs) _block('', para)],
        final OpinionsPart x => [for (final o in x.opinions) _block('${o.key} · ${o.signature}', o.text)],
        final SectionsPart x => [for (final s in x.items) _block(s.section, s.text)],
      },
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: blocks);
  }
}
