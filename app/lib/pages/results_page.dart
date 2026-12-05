// Based on the mobile app's lib/screens/goethe_results_page.dart: paper card
// "Prüfungsergebnis" with one card per module (score / 100, bar, Prädikat,
// BESTANDEN / NICHT BESTANDEN) and the overall box. Web changes: scores
// come from web_attempts (the module just submitted, the others' latest
// scores); modules without content yet say so; below the card the answers
// are reviewed (your answer, right answer, evidence; evidence marked in the
// text); no gallery/share (mobile-only); "Try again" and back to the list.
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../exams/exam_session.dart';
import '../exams/lesen_content.dart';
import '../mobile/goethe_widgets.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';
import '../widgets/marked_text.dart';

class ResultsPage extends StatelessWidget {
  const ResultsPage({super.key, required this.ref, this.attemptId});
  final ExamRef ref;
  final String? attemptId;

  @override
  Widget build(BuildContext context) => MobileGate(child: _Results(ref: ref, attemptId: attemptId));
}

bool bestanden(num score) => score >= 60;

String praedikat(num score) => switch (score) {
      >= 90 => 'sehr gut',
      >= 80 => 'gut',
      >= 70 => 'befriedigend',
      >= 60 => 'ausreichend',
      _ => 'nicht bestanden',
    };

class _Data {
  _Data(this.attempt, this.content, this.catalog);
  final AttemptRecord? attempt;
  final LesenContent? content;
  final List<CatalogEntry> catalog;
}

class _Results extends StatefulWidget {
  const _Results({required this.ref, this.attemptId});
  final ExamRef ref;
  final String? attemptId;

  @override
  State<_Results> createState() => _ResultsState();
}

class _ResultsState extends State<_Results> {
  late final Future<_Data> _data = _load();

  Future<_Data> _load() async {
    final auth = AppScope.read(context);
    final r = widget.ref;
    final catalog = await auth.loadCatalog();
    final module = await auth.exams.loadModule(r.provider, r.level, r.exam, r.module);
    AttemptRecord? attempt;
    if (widget.attemptId != null) {
      attempt = await auth.exams.attempt(widget.attemptId!);
    } else {
      final id = module?.id ?? catalog.where((e) => e.ref == r).map((e) => e.moduleId).firstOrNull;
      if (id != null) attempt = await auth.exams.latestScored(id);
    }
    if (attempt != null && !attempt.scored) attempt = null;
    return _Data(attempt, module == null ? null : LesenContent(module.content), catalog);
  }

  String get _listRoute => Routes.level(widget.ref.provider, widget.ref.level);

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: GoetheColors.bg,
      body: Stack(
        children: [
          CustomPaint(painter: GoetheNotebookLinesPainter(), size: Size.infinite),
          SafeArea(
            child: FutureBuilder<_Data>(
              future: _data,
              builder: (context, snap) {
                if (snap.connectionState != ConnectionState.done) {
                  return const Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        CircularProgressIndicator(strokeWidth: 6, color: GoetheColors.accent),
                        SizedBox(height: 24),
                        Text('Auswertung läuft...',
                            style: TextStyle(fontFamily: serif, fontSize: 18, color: GoetheColors.inkSoft)),
                      ],
                    ),
                  );
                }
                if (snap.hasError) {
                  return const Center(
                    child: Text('Ergebnis konnte nicht geladen werden. Bitte Internetverbindung prüfen.',
                        textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.red)),
                  );
                }
                return _body(snap.data!);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _body(_Data d) {
    final r = widget.ref;
    final scores = <String, num?>{};
    final available = <String, bool>{};
    for (final m in moduleOrder) {
      final e = d.catalog.where((e) => e.ref == ExamRef(r.provider, r.level, r.exam, m)).firstOrNull;
      available[m] = e != null;
      scores[m] = m == r.module && d.attempt != null ? d.attempt!.score : e?.lastScore;
    }
    final allPassed = moduleOrder.every((m) => scores[m] != null && bestanden(scores[m]!));
    final open = [for (final m in moduleOrder) if (scores[m] == null || !bestanden(scores[m]!)) moduleName(m)];
    final parts = [for (final p in (d.attempt?.criteria?['parts'] as List? ?? const [])) Map<String, dynamic>.from(p as Map)];
    final items = [for (final i in (d.attempt?.feedback?['items'] as List? ?? const [])) Map<String, dynamic>.from(i as Map)];

    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 820),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 400),
                    child: Container(
                      decoration: BoxDecoration(
                        color: GoetheColors.paper,
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 16, offset: Offset(0, 4))],
                      ),
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          const Text('German Exam Simulator',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                  fontFamily: serif, fontSize: 16, fontWeight: FontWeight.bold, color: GoetheColors.ink, letterSpacing: 1.0)),
                          const SizedBox(height: 16),
                          const Text('Prüfungsergebnis',
                              style: TextStyle(fontFamily: serif, fontSize: 28, fontWeight: FontWeight.w900, color: GoetheColors.ink)),
                          const SizedBox(height: 8),
                          Text('${levelTitle(r.provider, r.level)} · Exam ${r.exam}',
                              style: const TextStyle(fontSize: 13, color: GoetheColors.inkFaint)),
                          const SizedBox(height: 6),
                          const Text('Jedes Modul wird einzeln bewertet · bestanden ab 60 von 100 Punkten',
                              textAlign: TextAlign.center,
                              style: TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: GoetheColors.inkFaint)),
                          const SizedBox(height: 22),
                          if (d.attempt == null && r.module == 'lesen')
                            const Padding(
                              padding: EdgeInsets.only(bottom: 16),
                              child: Text('Noch kein Ergebnis für dieses Modul.',
                                  style: TextStyle(color: GoetheColors.inkSoft)),
                            ),
                          for (final m in moduleOrder) ...[
                            if (scores[m] != null)
                              _ModulCard(
                                title: moduleName(m),
                                score: scores[m]!.toDouble(),
                                details: m == r.module
                                    ? [for (final p in parts) _Detail('Teil ${p['teil']}', (p['correct'] as num).toDouble(), p['total'] as int)]
                                    : null,
                              )
                            else
                              _PendingCard(title: moduleName(m), available: available[m] == true),
                            const SizedBox(height: 10),
                          ],
                          const SizedBox(height: 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(18),
                            decoration: BoxDecoration(
                              color: (allPassed ? GoetheColors.green : GoetheColors.red).withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: allPassed ? GoetheColors.green : GoetheColors.red, width: 2),
                            ),
                            child: Column(
                              children: [
                                Text(
                                  allPassed
                                      ? 'Zertifikat ${r.level.toUpperCase()} — Alle Module bestanden!'
                                      : 'Noch nicht alle Module bestanden',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontFamily: serif,
                                    fontSize: 17,
                                    fontWeight: FontWeight.w900,
                                    color: allPassed ? GoetheColors.green : GoetheColors.red,
                                    height: 1.35,
                                  ),
                                ),
                                if (!allPassed) ...[
                                  const SizedBox(height: 8),
                                  Text('Offen: ${open.join(', ')}\nDiese Module können einzeln wiederholt werden.',
                                      textAlign: TextAlign.center,
                                      style: const TextStyle(fontSize: 12.5, color: GoetheColors.inkSoft, height: 1.5)),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 400),
                  child: Column(
                    children: [
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: () => context.go(Routes.examIntro(r)),
                          icon: const Icon(Icons.refresh_rounded, color: Colors.white),
                          label: Text('${moduleName(r.module).toUpperCase()} WIEDERHOLEN',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: GoetheColors.accent,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: () => context.go(_listRoute),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: GoetheColors.paper,
                            foregroundColor: GoetheColors.ink,
                            padding: const EdgeInsets.symmetric(vertical: 18),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(16),
                              side: const BorderSide(color: GoetheColors.border, width: 2),
                            ),
                            elevation: 0,
                          ),
                          child: const Text('BACK TO EXAMS',
                              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0)),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (items.isNotEmpty) ...[
                const SizedBox(height: 28),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                  child: _Review(items: items, parts: parts, content: d.content, module: moduleName(r.module)),
                ),
              ],
              const SizedBox(height: 20),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 28),
                child: Text(
                  'Dies ist eine Simulation. Das Ergebnis ist eine Einschätzung und kein offizielles Goethe-Ergebnis.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 11, color: GoetheColors.inkFaint, height: 1.4),
                ),
              ),
              const SizedBox(height: 40),
            ],
          ),
        ),
      ),
    );
  }
}

class _Detail {
  const _Detail(this.label, this.score, this.max);
  final String label;
  final double score;
  final int max;
}

/// Mobile _ModulCard (score, bar, Prädikat, BESTANDEN badge, details).
class _ModulCard extends StatelessWidget {
  const _ModulCard({required this.title, required this.score, this.details});
  final String title;
  final double score;
  final List<_Detail>? details;

  @override
  Widget build(BuildContext context) {
    final ok = bestanden(score);
    final color = ok ? GoetheColors.green : GoetheColors.red;
    return Semantics(
      label: '$title ${score.toStringAsFixed(0)} von 100, ${ok ? 'bestanden' : 'nicht bestanden'}',
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.6),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: 0.55), width: 1.5),
        ),
        child: Column(
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Text(title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 17, color: GoetheColors.ink)),
                ),
                const SizedBox(width: 8),
                Text('${score.toStringAsFixed(0)} / 100',
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: GoetheColors.ink)),
              ],
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: (score / 100).clamp(0.0, 1.0),
                backgroundColor: GoetheColors.border,
                valueColor: AlwaysStoppedAnimation<Color>(color),
                minHeight: 6,
              ),
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(praedikat(score),
                    style: const TextStyle(fontSize: 12.5, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft)),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                  decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(8)),
                  child: Text(ok ? 'BESTANDEN' : 'NICHT BESTANDEN',
                      style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 0.5)),
                ),
              ],
            ),
            if (details != null && details!.isNotEmpty) ...[
              const Divider(height: 20, color: GoetheColors.border),
              ...details!.map((d) => Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Flexible(
                          child: Text(d.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 12.5, color: GoetheColors.inkSoft)),
                        ),
                        const SizedBox(width: 8),
                        Text('${d.score.toStringAsFixed(0)} / ${d.max}',
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5, color: GoetheColors.ink)),
                      ],
                    ),
                  )),
            ],
          ],
        ),
      ),
    );
  }
}

/// A module without a score: not taken yet, or no content yet.
class _PendingCard extends StatelessWidget {
  const _PendingCard({required this.title, required this.available});
  final String title;
  final bool available;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.35),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: GoetheColors.border, width: 1.5),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(title,
                style: const TextStyle(fontFamily: serif, fontWeight: FontWeight.bold, fontSize: 17, color: GoetheColors.inkFaint)),
            Text(available ? 'noch nicht abgelegt' : 'bald verfügbar',
                style: const TextStyle(fontSize: 12.5, fontStyle: FontStyle.italic, color: GoetheColors.inkFaint)),
          ],
        ),
      );
}

/// Answers per item: your answer, the right answer, the evidence; the texts
/// with the evidence marked. In the mobile question-box style.
class _Review extends StatelessWidget {
  const _Review({required this.items, required this.parts, required this.content, required this.module});
  final List<Map<String, dynamic>> items;
  final List<Map<String, dynamic>> parts;
  final LesenContent? content;
  final String module;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Lösungen · $module',
            style: const TextStyle(fontFamily: serif, fontSize: 22, fontWeight: FontWeight.w900, color: GoetheColors.ink)),
        const SizedBox(height: 12),
        for (final p in parts) ...[
          GoetheSectionHeader(title: '$module Teil ${p['teil']}', subtitle: '${p['correct']} von ${p['total']} richtig'),
          for (final i in items.where((i) => i['teil'] == p['teil'])) _ItemReview(item: i, part: _part(p['teil'] as int)),
          if (_part(p['teil'] as int) != null)
            Theme(
              data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
              child: ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: const Text('Text mit markierten Belegen anzeigen',
                    style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14, color: GoetheColors.accent)),
                children: [_EvidenceText(part: _part(p['teil'] as int)!, items: items.where((i) => i['teil'] == p['teil']).toList())],
              ),
            ),
          const SizedBox(height: 16),
        ],
      ],
    );
  }

  LesenPart? _part(int teil) => content?.parts.where((x) => x.teil == teil).firstOrNull;
}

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
  return text == null ? key.toUpperCase() : '${key.toUpperCase()} · $text';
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
    final color = ok ? GoetheColors.green : GoetheColors.red;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color.withValues(alpha: 0.55), width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text('$id. ${promptOf(part, id)}',
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: GoetheColors.ink, height: 1.45)),
              ),
              Icon(ok ? Icons.check_circle : Icons.cancel, color: color, size: 20),
            ],
          ),
          const SizedBox(height: 8),
          Text('Ihre Antwort: ${describeKey(part, item['given'] as String?, itemId: id)}',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: color)),
          if (!ok)
            Text('Richtig: ${describeKey(part, item['correct'] as String?, itemId: id)}',
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: GoetheColors.ink)),
          if (item['evidence'] != null) ...[
            const SizedBox(height: 6),
            Text('„${(item['evidence'] as String).replaceAll(RegExp(r'\s*\[\d+\]\s*'), ' … ')}“',
                style: const TextStyle(fontSize: 13, height: 1.5, fontStyle: FontStyle.italic, color: GoetheColors.inkSoft)),
          ],
        ],
      ),
    );
  }
}

class _EvidenceText extends StatelessWidget {
  const _EvidenceText({required this.part, required this.items});
  final LesenPart part;
  final List<Map<String, dynamic>> items;

  List<Mark> _marks(String text) => [for (final i in items) ...findEvidence(text, i['evidence'] as String?)];

  Widget _card(String title, String text) => GoetheInfoCard(
        title: title.isEmpty ? null : title,
        body: MarkedText(segments: [Seg(text)], evidence: _marks(text), style: GoetheInfoCard.textStyle),
      );

  @override
  Widget build(BuildContext context) {
    final p = part;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: switch (p) {
        final PersonsPart x => [for (final e in x.persons) _card('${e.key.toUpperCase()} · ${e.name}', e.text)],
        final GapPart x => [for (final para in x.paragraphs) _card('', para.map((s) => s.text ?? ' [${s.gap}] ').join())],
        final McPart x => [_card(x.title, x.paragraphs.join('\n\n'))],
        final OpinionsPart x => [for (final o in x.opinions) _card('${o.key.toUpperCase()} · ${o.signature}', o.text)],
        final SectionsPart x => [for (final s in x.items) _card(s.section, s.text)],
      },
    );
  }
}
