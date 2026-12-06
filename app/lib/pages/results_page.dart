// Based on the mobile app's lib/screens/goethe_results_page.dart: paper card
// "Prüfungsergebnis" with one card per module (score / 100, bar, Prädikat,
// BESTANDEN / NICHT BESTANDEN) and the overall box. Web changes: scores
// come from web_attempts (the module just submitted, the others' latest
// scores); modules without content yet say so; as in the real exam there
// are no solutions (score, Prädikat, bestanden and right answers per Teil
// only); no gallery/share (mobile-only); "Try again" and back to the list.
// Desktop (≥ 900 px): a wider card with the module cards in two columns.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_repository.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';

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
  _Data(this.attempt, this.catalog);
  final AttemptRecord? attempt;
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
  late Future<_Data> _data = _load();
  Timer? _poll;
  bool _retrying = false;

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  /// Schreiben/Sprechen: while the evaluation runs, look again every 3 s.
  void _watch(_Data d) {
    if (_poll != null || d.attempt == null || !d.attempt!.evaluating || d.attempt!.evaluationError != null) return;
    final id = d.attempt!.id;
    _poll = Timer.periodic(const Duration(seconds: 3), (_) async {
      final a = await AppScope.read(context).exams.attempt(id).catchError((Object _) => null);
      if (!mounted || a == null || (a.evaluating && a.evaluationError == null)) return;
      _poll?.cancel();
      _poll = null;
      setState(() => _data = _load(attemptId: id));
    });
  }

  Future<void> _retryEvaluation(AttemptRecord a) async {
    setState(() => _retrying = true);
    try {
      await AppScope.read(context).exams.submitSchreiben(a.id, const {}, retry: true);
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _retrying = false;
      _data = _load(attemptId: a.id);
    });
  }

  Future<_Data> _load({String? attemptId}) async {
    final auth = AppScope.read(context);
    final r = widget.ref;
    final catalog = await auth.loadCatalog();
    final module = await auth.exams.loadModule(r.provider, r.level, r.exam, r.module);
    AttemptRecord? attempt;
    final wanted = attemptId ?? widget.attemptId;
    if (wanted != null) {
      attempt = await auth.exams.attempt(wanted);
    } else {
      final id = module?.id ?? catalog.where((e) => e.ref == r).map((e) => e.moduleId).firstOrNull;
      if (id != null) attempt = await auth.exams.latestFinished(id);
    }
    if (attempt != null && !attempt.scored && !attempt.evaluating) attempt = null;
    return _Data(attempt, catalog);
  }

  String get _listRoute => Routes.level(widget.ref.provider, widget.ref.level);

  /// Submitted, the AI evaluation runs (or failed and can be started again).
  Widget _pending(AttemptRecord a) {
    final failed = a.evaluationError != null;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!failed) ...[
                const CircularProgressIndicator(strokeWidth: 6, color: GoetheColors.accent),
                const SizedBox(height: 24),
                Semantics(
                  liveRegion: true,
                  child: const Text('Ihre Leistung wird bewertet',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontFamily: serif, fontSize: 22, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
                ),
                const SizedBox(height: 10),
                const Text('Das dauert meist weniger als eine Minute. Sie können diese Seite offen lassen.',
                    textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.inkSoft, height: 1.5)),
              ] else ...[
                const Icon(Icons.error_outline_rounded, size: 48, color: GoetheColors.red),
                const SizedBox(height: 16),
                const Text('Die Bewertung ist fehlgeschlagen.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
                const SizedBox(height: 10),
                const Text('Ihre Texte sind gespeichert. Die Bewertung wurde nicht auf Ihr Tageskontingent angerechnet.',
                    textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.inkSoft, height: 1.5)),
                const SizedBox(height: 20),
                ElevatedButton(
                  onPressed: _retrying ? null : () => _retryEvaluation(a),
                  style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.accent, foregroundColor: Colors.white),
                  child: Text(_retrying ? 'BITTE WARTEN…' : 'ERNEUT BEWERTEN'),
                ),
              ],
              const SizedBox(height: 24),
              TextButton(
                onPressed: () => context.go(_listRoute),
                child: const Text('BACK TO EXAMS', style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.bold)),
              ),
            ],
          ),
        ),
      ),
    );
  }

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
                final d = snap.data!;
                if (d.attempt != null && d.attempt!.evaluating) {
                  _watch(d);
                  return _pending(d.attempt!);
                }
                return _body(d);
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
    final teile = [for (final t in (d.attempt?.criteria?['teile'] as List? ?? const [])) Map<String, dynamic>.from(t as Map)];
    final wide = isDesktop(context);
    final cardWidth = wide ? 820.0 : 400.0;
    final moduleCards = [
      for (final m in moduleOrder)
        if (scores[m] != null)
          _ModulCard(
            title: moduleName(m),
            score: scores[m]!.toDouble(),
            details: m == r.module
                ? [
                    for (final p in parts) _Detail('Teil ${p['teil']}', (p['correct'] as num).toDouble(), p['total'] as int),
                    for (final t in teile) _Detail('Teil ${t['teil']}', (t['total'] as num).toDouble(), t['max'] as int),
                    ..._sprechenDetails(d.attempt?.criteria),
                  ]
                : null,
          )
        else
          _PendingCard(title: moduleName(m), available: available[m] == true),
    ];

    final page = SingleChildScrollView(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: cardWidth + 40),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                child: Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: cardWidth),
                    child: Container(
                      decoration: BoxDecoration(
                        color: GoetheColors.paper,
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 16, offset: Offset(0, 4))],
                      ),
                      padding: EdgeInsets.all(wide ? 36 : 20),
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
                          if (wide)
                            // Two columns: the module just taken (with its
                            // Teile) next to the other modules.
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(child: moduleCards[moduleOrder.indexOf(r.module)]),
                                const SizedBox(width: 16),
                                Expanded(
                                  child: Column(children: [
                                    for (final (i, c) in moduleCards.indexed)
                                      if (i != moduleOrder.indexOf(r.module)) ...[c, const SizedBox(height: 10)],
                                  ]),
                                ),
                              ],
                            )
                          else
                            for (final c in moduleCards) ...[c, const SizedBox(height: 10)],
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
                  constraints: BoxConstraints(maxWidth: cardWidth),
                  child: wide
                      ? Row(children: [
                          Expanded(child: SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: () => context.go(Routes.examIntro(r)),
                          icon: const Icon(Icons.refresh_rounded, color: Colors.white),
                          label: Text('${moduleName(r.module).toUpperCase()} WIEDERHOLEN',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: GoetheColors.accent,
                            padding: const EdgeInsets.symmetric(vertical: 18),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                        ),
                      )),
                          const SizedBox(width: 16),
                          Expanded(child: SizedBox(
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
                      )),
                        ])
                      : Column(children: [
                          SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: () => context.go(Routes.examIntro(r)),
                          icon: const Icon(Icons.refresh_rounded, color: Colors.white),
                          label: Text('${moduleName(r.module).toUpperCase()} WIEDERHOLEN',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: GoetheColors.accent,
                            padding: const EdgeInsets.symmetric(vertical: 18),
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
                        ]),
                ),
              ),
              if (d.attempt?.criteria?['letters'] != null && d.attempt?.feedback != null)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: cardWidth),
                    child: _SprechenReview(attempt: d.attempt!),
                  ),
                ),
              if (d.attempt?.feedback?['teile'] != null && teile.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: cardWidth),
                    child: _SchreibenReview(teile: teile, feedback: d.attempt!.feedback!),
                  ),
                ),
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
    // Desktop: larger type for the wider card.
    if (!wide) return page;
    return MediaQuery(
      data: MediaQuery.of(context).copyWith(textScaler: const TextScaler.linear(1.2)),
      child: page,
    );
  }
}

/// Sprechen: Teil 1 (Vortrag 32 + Fragen 12), Teil 2 (40), Aussprache (16).
List<_Detail> _sprechenDetails(Map<String, dynamic>? criteria) {
  final p = criteria?['points'];
  if (p is! Map || criteria?['letters'] == null) return const [];
  num v(String k) => (p[k] as num?) ?? 0;
  return [
    _Detail('Teil 1', (v('vortrag') + v('fragen')).toDouble(), 44),
    _Detail('Teil 2', v('diskussion').toDouble(), 40),
    _Detail('Aussprache', v('aussprache').toDouble(), 16),
  ];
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
                        Text('${_fmt(d.score)} / ${d.max}',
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

String _fmt(num n) => n == n.roundToDouble() ? n.toStringAsFixed(0) : n.toStringAsFixed(1).replaceAll('.', ',');

const _criterionNames = {
  'erfuellung': 'Aufgabenerfüllung',
  'kohaerenz': 'Kohärenz',
  'wortschatz': 'Wortschatz',
  'strukturen': 'Strukturen',
};

/// Schreiben feedback per Teil: letters and points per criterion, the
/// graders' reasons, up to three corrections and the word count.
class _SchreibenReview extends StatelessWidget {
  const _SchreibenReview({required this.teile, required this.feedback});
  final List<Map<String, dynamic>> teile;
  final Map<String, dynamic> feedback;

  @override
  Widget build(BuildContext context) {
    final fb = {for (final t in (feedback['teile'] as List)) (t as Map)['teil']: Map<String, dynamic>.from(t)};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('Bewertung · Schreiben',
            style: TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
        const SizedBox(height: 12),
        for (final t in teile) _teil(t, fb[t['teil']] ?? const {}),
      ],
    );
  }

  Widget _teil(Map<String, dynamic> t, Map<String, dynamic> f) {
    final letters = Map<String, dynamic>.from(t['letters'] as Map? ?? const {});
    final points = Map<String, dynamic>.from(t['points'] as Map? ?? const {});
    final reasons = Map<String, dynamic>.from(f['begruendung'] as Map? ?? const {});
    final fixes = [for (final k in (f['korrekturen'] as List? ?? const [])) Map<String, dynamic>.from(k as Map)];
    final words = 'Wörter: ${t['counted']}${(t['copied'] ?? 0) > 0 ? ' (${t['copied']} aus der Aufgabe übernommene Wörter nicht gezählt)' : ''}'
        '${t['truncated'] == true ? ' · bewertet wurden die ersten ${t['teil'] == 1 ? 400 : 300} Wörter' : ''}';
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.6),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: GoetheColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GoetheSectionHeader(title: 'Schreiben Teil ${t['teil']}', subtitle: '${_fmt(t['total'] as num)} von ${t['max']} Punkten · $words'),
          if (f['reason'] != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(
                  f['reason'] == 'Textumfang unter 50 %'
                      ? 'Textumfang unter 50 %: Dieser Teil wurde mit 0 Punkten bewertet.'
                      : 'Dieser Teil wurde mit 0 Punkten bewertet (${f['reason']}).',
                  style: const TextStyle(color: GoetheColors.red, fontWeight: FontWeight.w700)),
            ),
          for (final c in _criterionNames.keys)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Expanded(
                        child: Text(_criterionNames[c]!,
                            style: const TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink))),
                    Text('${letters[c] ?? '–'} · ${_fmt((points[c] as num?) ?? 0)} P.',
                        style: const TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.accentDark)),
                  ]),
                  if (reasons[c] != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 3),
                      child: Text('${reasons[c]}', style: const TextStyle(fontSize: 13.5, color: GoetheColors.inkSoft, height: 1.45)),
                    ),
                ],
              ),
            ),
          if (fixes.isNotEmpty) ...[
            const SizedBox(height: 4),
            const Text('Verbesserungsvorschläge', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
            const SizedBox(height: 6),
            for (final k in fixes)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text.rich(TextSpan(children: [
                  TextSpan(
                      text: '${k['original']}',
                      style: const TextStyle(color: GoetheColors.red, decoration: TextDecoration.lineThrough)),
                  const TextSpan(text: '  →  '),
                  TextSpan(text: '${k['korrigiert']}', style: const TextStyle(color: GoetheColors.green, fontWeight: FontWeight.w600)),
                ]), style: const TextStyle(fontSize: 13.5, height: 1.45)),
              ),
          ],
        ],
      ),
    );
  }
}

class _SprechenReview extends StatelessWidget {
  const _SprechenReview({required this.attempt});
  final AttemptRecord attempt;

  static const _t1 = {'erfuellung': 'Aufgabenerfüllung', 'kohaerenz': 'Kohärenz und Flüssigkeit', 'wortschatz': 'Wortschatz', 'strukturen': 'Strukturen'};
  static const _t2 = {'erfuellung': 'Aufgabenerfüllung', 'interaktion': 'Interaktion', 'wortschatz': 'Wortschatz', 'strukturen': 'Strukturen'};
  static const _zero = {
    'vortrag_zu_kurz': 'Der Vortrag war zu kurz (unter 60 Wörtern oder 45 Sekunden): 0 Punkte.',
    'keine_antworten': 'Keine Antworten auf die Fragen: 0 Punkte.',
    'zu_wenig_beitraege': 'Zu wenige Beiträge in der Diskussion (unter 40 Wörtern): 0 Punkte.',
    'nicht_deutsch': 'Überwiegend nicht auf Deutsch: 0 Punkte.',
  };
  static const _stageNames = {
    'intro_a': 'Begrüßung (nicht bewertet)',
    't1_vortrag': 'Teil 1 · Vortrag',
    't1_p_frage_a': 'Teil 1 · Antwort an die Partnerin / den Partner',
    't1_pr_frage_a': 'Teil 1 · Antwort an die Prüferin',
    't1_a_frage': 'Teil 1 · Rückmeldung und Frage',
    't2_schluss_a': 'Teil 2 · Zusammenfassung',
  };
  static const _order = ['intro_a', 't1_vortrag', 't1_p_frage_a', 't1_pr_frage_a', 't1_a_frage', 't2_a1', 't2_a2', 't2_a3', 't2_a4',
    't2_a5', 't2_a6', 't2_schluss_a'];

  Map<String, dynamic> _map(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};

  Widget _card(List<Widget> children) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 16),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.6),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: GoetheColors.border),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
      );

  Widget _row(String name, String letter, num? points, Object? reason) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(name, style: const TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink))),
            Text(points == null ? letter : '$letter · ${_fmt(points)} P.',
                style: const TextStyle(fontWeight: FontWeight.bold, color: GoetheColors.accentDark)),
          ]),
          if (reason != null && '$reason'.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Text('$reason', style: const TextStyle(fontSize: 13.5, color: GoetheColors.inkSoft, height: 1.45)),
            ),
        ]),
      );

  Widget _zeroNote(Object? code) => code == null || _zero[code] == null
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Text(_zero[code]!, style: const TextStyle(color: GoetheColors.red, fontWeight: FontWeight.w700)),
        );

  @override
  Widget build(BuildContext context) {
    final c = attempt.criteria!;
    final f = attempt.feedback!;
    final letters = _map(c['letters']);
    final zero = _map(c['zero']);
    final points = _map(c['points']);
    final vortrag = _map(letters['vortrag']);
    final disk = _map(letters['diskussion']);
    final r1 = _map(f['teil1']);
    final r2 = _map(f['teil2']);
    final aus = _map(c['aussprache']);
    final tipps = [for (final t in (f['tipps'] as List? ?? const [])) '$t'];
    final turns = _map(attempt.transcript?['turns']);
    final estimated = aus['source'] == 'geschätzt';
    // Per-criterion points (shown evaluation): Vortrag A8…, Diskussion A10…
    const factor = {'A': 1.0, 'B': 0.75, 'C': 0.5, 'D': 0.25};
    num pts(String l, num a) => a * (factor[l] ?? 0);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('Bewertung · Sprechen',
          style: TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
      const SizedBox(height: 12),
      _card([
        GoetheSectionHeader(title: 'Teil 1 · Vortrag', subtitle: '${_fmt((points['vortrag'] as num?) ?? 0)} von 32 Punkten'),
        _zeroNote(zero['vortrag']),
        for (final e in _t1.entries) _row(e.value, '${vortrag[e.key] ?? '–'}', pts('${vortrag[e.key]}', 8), zero['vortrag'] == null ? r1[e.key] : null),
      ]),
      _card([
        GoetheSectionHeader(title: 'Teil 1 · Fragen und Antworten', subtitle: '${_fmt((points['fragen'] as num?) ?? 0)} von 12 Punkten'),
        _zeroNote(zero['fragen']),
        _row('Fragen beantworten und stellen', '${letters['fragen'] ?? '–'}', null, zero['fragen'] == null ? r1['fragenAntworten'] : null),
      ]),
      _card([
        GoetheSectionHeader(title: 'Teil 2 · Diskussion', subtitle: '${_fmt((points['diskussion'] as num?) ?? 0)} von 40 Punkten'),
        _zeroNote(zero['diskussion']),
        for (final e in _t2.entries) _row(e.value, '${disk[e.key] ?? '–'}', pts('${disk[e.key]}', 10), zero['diskussion'] == null ? r2[e.key] : null),
      ]),
      _card([
        GoetheSectionHeader(
            title: 'Aussprache', subtitle: '${_fmt((points['aussprache'] as num?) ?? 0)} von 16 Punkten${estimated ? ' · geschätzt' : ''}'),
        _row('Satzmelodie, Wortakzent, Laute', '${letters['aussprache'] ?? '–'}${estimated ? ' (geschätzt)' : ''}', null,
            estimated ? 'Ohne Audioauswertung aus dem Transkript geschätzt.' : f['aussprache']),
      ]),
      if (tipps.isNotEmpty)
        _card([
          const Text('Verbesserungsvorschläge', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
          const SizedBox(height: 8),
          for (final t in tipps)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Text('• $t', style: const TextStyle(fontSize: 13.5, color: GoetheColors.inkSoft, height: 1.45)),
            ),
        ]),
      if (turns.isNotEmpty)
        _card([
          const Text('Ihre Beiträge (Transkript)', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
          const SizedBox(height: 4),
          const Text('Automatisch erkannt; einzelne Wörter können falsch erkannt sein.',
              style: TextStyle(fontSize: 12, color: GoetheColors.inkFaint)),
          const SizedBox(height: 10),
          for (final k in _order)
            if (turns[k] is Map)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(_stageNames[k] ?? 'Teil 2 · Diskussion, Beitrag ${k.substring(4)}',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: GoetheColors.accent, letterSpacing: 0.5)),
                  const SizedBox(height: 2),
                  Text(('${(turns[k] as Map)['text'] ?? ''}').trim().isEmpty ? '(keine Antwort)' : '${(turns[k] as Map)['text']}',
                      style: const TextStyle(fontSize: 14, color: GoetheColors.ink, height: 1.5)),
                ]),
              ),
        ]),
    ]);
  }
}
