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
import '../exams/telc_result.dart';
import '../exams/exam_run.dart';
import '../exams/exam_repository.dart';
import '../mobile/app_dialogs.dart';
import '../exams/sprechen_content.dart' show sprechenMax;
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

/// The results of the run (as on the mobile app's results page): the
/// attempt of each module taken in this sitting, nothing older.
class _Data {
  _Data(this.attempts, this.catalog);
  final Map<String, AttemptRecord?> attempts;
  final List<CatalogEntry> catalog;

  /// Handed in, the evaluation still running (or failed).
  AttemptRecord? get evaluating => attempts.values.where((a) => a != null && a.evaluating).firstOrNull;
}

/// No run for this exam in this tab (reload, bookmark).
class _NoRun implements Exception {
  const _NoRun();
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

  /// Schreiben/Sprechen: while an evaluation runs, look again every 3 s.
  void _watch(_Data d) {
    final e = d.evaluating;
    if (_poll != null || e == null || e.evaluationError != null) return;
    _poll = Timer.periodic(const Duration(seconds: 3), (_) async {
      final a = await AppScope.read(context).exams.attempt(e.id).catchError((Object _) => null);
      if (!mounted || a == null || (a.evaluating && a.evaluationError == null)) return;
      _poll?.cancel();
      _poll = null;
      setState(() => _data = _load());
    });
  }

  Future<void> _retryEvaluation(AttemptRecord a) async {
    setState(() => _retrying = true);
    try {
      await AppScope.read(context).exams.submitSchreiben(a.id, const {}, retry: true);
    } on SubmitException catch (e) {
      if (e.quotaExceeded && mounted) await showSchreibenLimitDialog(context, e);
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _retrying = false;
      _data = _load();
    });
  }

  Future<_Data> _load() async {
    final auth = AppScope.read(context);
    final run = auth.run;
    if (run == null || !run.isFor(widget.ref)) throw const _NoRun();
    final catalog = await auth.loadCatalog();
    final attempts = <String, AttemptRecord?>{};
    for (final e in run.attempts.entries) {
      final a = await auth.exams.attempt(e.value);
      attempts[e.key] = a != null && (a.scored || a.evaluating) ? a : null;
    }
    return _Data(attempts, catalog);
  }

  Future<void> _mainMenu() async {
    await endRun(AppScope.read(context));
    if (mounted) context.go(Routes.home);
  }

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
                const Text('This usually takes less than a minute. You can leave this page open.',
                    textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.inkSoft, height: 1.5)),
              ] else ...[
                Icon(a.quotaHeld ? Icons.hourglass_bottom_rounded : Icons.error_outline_rounded, size: 48,
                    color: a.quotaHeld ? GoetheColors.accent : GoetheColors.red),
                const SizedBox(height: 16),
                Text(a.quotaHeld ? 'Daily limit reached' : 'Scoring failed.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
                const SizedBox(height: 10),
                Text(
                    a.quotaHeld
                        ? (a.criteria?['plan'] == null
                            ? 'Free accounts can have ${a.criteria?['limit'] ?? 2} Schreiben texts scored per day. '
                                'Your texts are saved and wait to be scored: try again tomorrow, or right away with a plan. '
                                'If you leave, they come back the next time you open this Schreiben.'
                            : 'Today\'s Schreiben evaluations are used up. Your texts are saved: try again tomorrow.')
                        : 'Your texts are saved. This evaluation was not counted towards your daily limit.',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: GoetheColors.inkSoft, height: 1.5)),
                const SizedBox(height: 20),
                ElevatedButton(
                  onPressed: _retrying ? null : () => _retryEvaluation(a),
                  style: ElevatedButton.styleFrom(backgroundColor: GoetheColors.accent, foregroundColor: Colors.white),
                  child: Text(_retrying ? 'PLEASE WAIT…' : 'TRY AGAIN'),
                ),
                if (a.quotaHeld && a.criteria?['plan'] == null)
                  TextButton(
                    onPressed: () => showWebAccessSheet(context),
                    child: const Text('SEE PLANS', style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.bold)),
                  ),
              ],
              const SizedBox(height: 24),
              TextButton(
                onPressed: _mainMenu,
                child: const Text('BACK TO MAIN MENU', style: TextStyle(color: GoetheColors.accent, fontWeight: FontWeight.bold)),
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
                if (snap.error is _NoRun) {
                  // As in the mobile app the results exist only right after
                  // the exam.
                  WidgetsBinding.instance.addPostFrameCallback((_) {
                    if (mounted) context.go(Routes.home);
                  });
                  return const SizedBox.shrink();
                }
                if (snap.hasError) {
                  return const Center(
                    child: Text('The result could not be loaded. Please check your internet connection.',
                        textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.red)),
                  );
                }
                final d = snap.data!;
                final e = d.evaluating;
                if (e != null) {
                  _watch(d);
                  return _pending(e);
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
    final telc = r.provider == 'telc';
    // Goethe has no Sprachbausteine.
    final modules = [for (final m in moduleOrder) if (telc || m != 'sprachbausteine') m];
    final scores = <String, num?>{};
    final label = <String, String>{};
    for (final m in modules) {
      final e = d.catalog.where((e) => e.ref == ExamRef(r.provider, r.level, r.exam, m)).firstOrNull;
      final a = d.attempts[m];
      scores[m] = a != null && a.scored ? a.score : null;
      label[m] = e == null ? 'coming soon' : (e.locked ? 'Premium Only' : 'not taken');
    }
    final allPassed = modules.every((m) => scores[m] != null && bestanden(scores[m]!));
    final open = [for (final m in modules) if (scores[m] == null || !bestanden(scores[m]!)) moduleName(m)];
    final tr = telc ? TelcResult(scores, level: r.level) : null;
    final schreiben = d.attempts['schreiben'];
    final sprechen = d.attempts['sprechen'];
    final teile = [for (final t in (schreiben?.criteria?['teile'] as List? ?? const [])) Map<String, dynamic>.from(t as Map)];
    List<_Detail> details(String m) {
      final a = d.attempts[m];
      final parts = [for (final p in (a?.criteria?['parts'] as List? ?? const [])) Map<String, dynamic>.from(p as Map)];
      final tt = [for (final t in (a?.criteria?['teile'] as List? ?? const [])) Map<String, dynamic>.from(t as Map)];
      return [
        for (final p in parts)
          p['maxPoints'] != null
              ? _Detail('Teil ${p['teil']}', (p['points'] as num).toDouble(), (p['maxPoints'] as num).round())
              : _Detail('Teil ${p['teil']}', (p['correct'] as num).toDouble(), p['total'] as int),
        // telc C1 Sprechen: "Teil 1A", "Teil 1B", "Teil 2", then the language points.
        for (final t in tt) _Detail('Teil ${t['label'] ?? t['teil']}', (t['total'] as num).toDouble(), (t['max'] as num).round()),
        if (a?.criteria?['languageTotal'] is num)
          _Detail('Sprache', (a!.criteria!['languageTotal'] as num).toDouble(),
              [for (final l in (a.criteria!['language'] as List? ?? const [])) ((l as Map)['max'] as num).round()].fold(0, (x, y) => x + y)),
        ..._sprechenDetails(a?.criteria),
      ];
    }

    final wide = isDesktop(context);
    final cardWidth = wide ? 820.0 : 400.0;
    final moduleCards = [
      for (final m in modules)
        if (scores[m] != null)
          _ModulCard(title: moduleName(m), score: scores[m]!.toDouble(), details: details(m), max: telc ? telcMaxOf(r.level)[m] : null)
        else
          _PendingCard(title: moduleName(m), label: label[m]!),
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
                          Text(
                              telc
                                  ? 'Schriftliche Prüfung bestanden ab 135 von 225 Punkten · Mündliche Prüfung ab 45 von 75'
                                  : 'Jedes Modul wird einzeln bewertet · bestanden ab 60 von 100 Punkten',
                              textAlign: TextAlign.center,
                              style: const TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: GoetheColors.inkFaint)),
                          const SizedBox(height: 22),
                          if (wide)
                            // Desktop: Lesen and Hören next to Schreiben and Sprechen.
                            Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                for (final (k, col) in [moduleCards.sublist(0, 2), moduleCards.sublist(2)].indexed) ...[
                                  if (k > 0) const SizedBox(width: 16),
                                  Expanded(child: Column(children: [for (final c in col) ...[c, const SizedBox(height: 10)]])),
                                ],
                              ],
                            )
                          else
                            for (final c in moduleCards) ...[c, const SizedBox(height: 10)],
                          const SizedBox(height: 8),
                          if (tr != null)
                            _TelcSummary(result: tr)
                          else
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
                  // As in the mobile app: one way out, back to the main menu.
                  child: SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _mainMenu,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: GoetheColors.ink,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 18),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                        elevation: 0,
                      ),
                      child: const Text('BACK TO MAIN MENU',
                          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, letterSpacing: 1.0)),
                    ),
                  ),
                ),
              ),
              if (sprechen?.criteria?['letters'] != null && sprechen?.feedback != null)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: cardWidth),
                    child: _SprechenReview(attempt: sprechen!),
                  ),
                ),
              if (schreiben?.feedback?['teile'] != null && teile.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: cardWidth),
                    child: _SchreibenReview(teile: teile, feedback: schreiben!.feedback!),
                  ),
                ),
              const SizedBox(height: 20),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 28),
                child: Text(
                  'This is a simulation. The result is an estimate, not an official exam result.',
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

/// Sprechen: Teil 1 (Vortrag + Fragen), Teil 2, Aussprache (B2 44/40/16, C1 52/32/16).
List<_Detail> _sprechenDetails(Map<String, dynamic>? criteria) {
  final p = criteria?['points'];
  if (p is! Map || criteria?['letters'] == null) return const [];
  num v(String k) => (p[k] as num?) ?? 0;
  final m = sprechenMax(criteria);
  return [
    _Detail('Teil 1', (v('vortrag') + v('fragen')).toDouble(), m['vortrag']! + m['fragen']!),
    _Detail('Teil 2', v('diskussion').toDouble(), m['diskussion']!),
    _Detail('Aussprache', v('aussprache').toDouble(), m['aussprache']!),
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
  const _ModulCard({required this.title, required this.score, this.details, this.max});
  final String title;
  final double score;
  final List<_Detail>? details;

  /// telc: points out of the module's maximum; telc passes no single module.
  final int? max;

  @override
  Widget build(BuildContext context) {
    if (max != null) return _pointsCard();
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

  Widget _pointsCard() => Semantics(
        label: '$title ${points(score)} von $max Punkten',
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.6),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: GoetheColors.border, width: 1.5),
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
                  Text('${points(score)} / $max', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17, color: GoetheColors.ink)),
                ],
              ),
              const SizedBox(height: 8),
              ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: LinearProgressIndicator(
                  value: (score / max!).clamp(0.0, 1.0),
                  backgroundColor: GoetheColors.border,
                  valueColor: const AlwaysStoppedAnimation<Color>(GoetheColors.accent),
                  minHeight: 6,
                ),
              ),
              if (details != null && details!.isNotEmpty) ...[
                const Divider(height: 20, color: GoetheColors.border),
                for (final d in details!)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(d.label, style: const TextStyle(fontSize: 13, color: GoetheColors.inkSoft)),
                        Text('${points(d.score)} / ${d.max}',
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
                      ],
                    ),
                  ),
              ],
            ],
          ),
        ),
      );
}

/// A module without a score: not taken yet, or no content yet.
/// telc Deutsch B2 / C1: written and oral points, the total and the grade.
class _TelcSummary extends StatelessWidget {
  const _TelcSummary({required this.result});
  final TelcResult result;

  @override
  Widget build(BuildContext context) {
    final ok = result.passed;
    final color = ok ? GoetheColors.green : GoetheColors.red;
    Widget row(String label, num v, int max, bool passed) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: const TextStyle(fontSize: 14, color: GoetheColors.ink)),
              Text('${points(v)} / $max  ${passed ? '✓' : '✗'}',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: passed ? GoetheColors.green : GoetheColors.red)),
            ],
          ),
        );
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color, width: 2),
      ),
      child: Column(
        children: [
          row('Schriftliche Prüfung', result.written, result.writtenMaxPoints, result.writtenPassed),
          row('Mündliche Prüfung', result.oral, result.oralMaxPoints, result.oralPassed),
          const Divider(height: 18, color: GoetheColors.border),
          Text('Gesamt ${points(result.total)} / ${result.totalMaxPoints} · ${result.grade}',
              textAlign: TextAlign.center,
              style: TextStyle(fontFamily: serif, fontSize: 17, fontWeight: FontWeight.w900, color: color, height: 1.35)),
          if (!result.complete) ...[
            const SizedBox(height: 6),
            const Text('Nicht alle Teile wurden abgelegt: fehlende Teile zählen mit 0 Punkten.',
                textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: GoetheColors.inkSoft, height: 1.5)),
          ],
        ],
      ),
    );
  }
}

class _PendingCard extends StatelessWidget {
  const _PendingCard({required this.title, required this.label});
  final String title;
  final String label;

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
            Text(label,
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
    final words = 'Words: ${t['counted']}${(t['copied'] ?? 0) > 0 ? ' (${t['copied']} words copied from the task not counted)' : ''}'
        '${t['truncated'] == true ? ' · only the first ${t['teil'] == 1 ? 400 : 300} words were graded' : ''}';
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
                      ? 'Text under 50 % of the target length: this Teil was scored 0 points.'
                      : 'This Teil was scored 0 points (${f['reason']}).',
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
            const Text('Tips for improvement', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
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
    'vortrag_zu_kurz': 'The presentation was too short (under 60 words or 45 seconds): 0 points.',
    'keine_antworten': 'No answers to the questions: 0 points.',
    'zu_wenig_beitraege': 'Too few contributions to the discussion (under 40 words): 0 points.',
    'nicht_deutsch': 'Mostly not in German: 0 points.',
  };
  static const _stageNames = {
    'intro_a': 'Begrüßung (not graded)',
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
    // Per-criterion points (shown evaluation), from the full points of the
    // level (B2: Vortrag 8 each, Diskussion 10 each; C1: 10 each and 8/4/10/10).
    const factor = {'A': 1.0, 'B': 0.75, 'C': 0.5, 'D': 0.25};
    num pts(String l, num a) => a * (factor[l] ?? 0);
    final max = sprechenMax(c);
    final w = _map(c['weights']);
    num full(String part, String k, num d) {
      final x = _map(w[part])[k];
      return x is num ? x : d;
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('Bewertung · Sprechen',
          style: TextStyle(fontFamily: serif, fontSize: 20, fontWeight: FontWeight.bold, color: GoetheColors.ink)),
      const SizedBox(height: 12),
      _card([
        GoetheSectionHeader(title: 'Teil 1 · Vortrag', subtitle: '${_fmt((points['vortrag'] as num?) ?? 0)} von ${max['vortrag']} Punkten'),
        _zeroNote(zero['vortrag']),
        for (final e in _t1.entries) _row(e.value, '${vortrag[e.key] ?? '–'}', pts('${vortrag[e.key]}', full('vortrag', e.key, 8)), zero['vortrag'] == null ? r1[e.key] : null),
      ]),
      _card([
        GoetheSectionHeader(title: 'Teil 1 · Fragen und Antworten', subtitle: '${_fmt((points['fragen'] as num?) ?? 0)} von ${max['fragen']} Punkten'),
        _zeroNote(zero['fragen']),
        _row('Fragen beantworten und stellen', '${letters['fragen'] ?? '–'}', null, zero['fragen'] == null ? r1['fragenAntworten'] : null),
      ]),
      _card([
        GoetheSectionHeader(title: 'Teil 2 · Diskussion', subtitle: '${_fmt((points['diskussion'] as num?) ?? 0)} von ${max['diskussion']} Punkten'),
        _zeroNote(zero['diskussion']),
        for (final e in _t2.entries) _row(e.value, '${disk[e.key] ?? '–'}', pts('${disk[e.key]}', full('diskussion', e.key, 10)), zero['diskussion'] == null ? r2[e.key] : null),
      ]),
      _card([
        GoetheSectionHeader(
            title: 'Aussprache', subtitle: '${_fmt((points['aussprache'] as num?) ?? 0)} von ${max['aussprache']} Punkten${estimated ? ' · estimated' : ''}'),
        _row('Satzmelodie, Wortakzent, Laute', '${letters['aussprache'] ?? '–'}${estimated ? ' (estimated)' : ''}', null,
            estimated ? 'Estimated from the transcript, without audio analysis.' : f['aussprache']),
      ]),
      if (tipps.isNotEmpty)
        _card([
          const Text('Tips for improvement', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
          const SizedBox(height: 8),
          for (final t in tipps)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Text('• $t', style: const TextStyle(fontSize: 13.5, color: GoetheColors.inkSoft, height: 1.45)),
            ),
        ]),
      if (turns.isNotEmpty)
        _card([
          const Text('Your contributions (transcript)', style: TextStyle(fontWeight: FontWeight.w700, color: GoetheColors.ink)),
          const SizedBox(height: 4),
          const Text('Recognised automatically; single words may be wrong.',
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
