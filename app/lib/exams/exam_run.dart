// One sitting of an exam, as in the mobile app (ExamProvider state): the
// modules come one after another (Lesen → Hören → Schreiben → Sprechen) and
// nothing is resumed. The run lives in memory only: a reload or a bookmark
// of an exam page ends it, and the unfinished attempt on the server is
// deleted (web_abandon_attempts), like the answers in the mobile app when
// it is closed or the candidate leaves ("Prüfung verlassen?").
import '../routes.dart';
import '../services/auth_controller.dart';
import 'catalog.dart';
import 'module_loader.dart';

class ExamRun {
  ExamRun(this.provider, this.level, this.exam);
  final String provider;
  final String level;
  final int exam;

  /// Attempt id per module started in this run.
  final Map<String, String> attempts = {};

  /// telc C1: the pause after the Lesen + Sprachbausteine block, shown
  /// before the next module's countdown (minutes; 0 = none).
  int pauseMinutes = 0;

  bool isFor(ExamRef r) => r.provider == provider && r.level == level && r.exam == exam;
  ExamRef ref(String module) => ExamRef(provider, level, exam, module);
}

/// Starts a new run of [exam]: unfinished attempts are thrown away first.
Future<void> startRun(AuthController auth, ExamRef exam) async {
  await auth.exams.abandonUnfinished();
  auth.run = ExamRun(exam.provider, exam.level, exam.exam);
}

/// Ends the run (leave, reload, end of the exam). Unfinished answers are
/// deleted on the server; handed-in modules keep their result.
Future<void> endRun(AuthController auth) async {
  auth.run = null;
  try {
    await auth.exams.abandonUnfinished();
  } catch (_) {}
}

/// The countdown of [ref] may start its module: it belongs to the run and
/// was not taken in it yet.
bool runMayStart(AuthController auth, ExamRef ref) {
  final run = auth.run;
  return run != null && run.isFor(ref) && !run.attempts.containsKey(ref.module);
}

/// [attemptId] is the attempt this run started for [ref].
bool runOwns(AuthController auth, ExamRef ref, String? attemptId) {
  final run = auth.run;
  return run != null && run.isFor(ref) && attemptId != null && run.attempts[ref.module] == attemptId;
}

/// After [ref]: the next module of the exam (locked ones too: they show the
/// free-preview end), or null after the last module.
Future<ExamRef?> nextModule(AuthController auth, ExamRef ref) async {
  final catalog = await auth.loadCatalog();
  for (final m in moduleOrder.skip(moduleOrder.indexOf(ref.module) + 1)) {
    // Taken inside the block of the module before it (telc Sprachbausteine).
    if (blockFollowers.contains(m)) continue;
    for (final e in catalog) {
      if (e.provider == ref.provider && e.level == ref.level && e.examNumber == ref.exam && e.module == m) return e.ref;
    }
  }
  return null;
}

/// Creates the attempt of a ready module for the run and records it.
Future<String> beginModule(AuthController auth, ExamRef ref, ModuleReady s) async {
  if (s.inProgress != null) await auth.exams.abandonUnfinished();
  final a = await auth.exams.start(s.module.id);
  auth.run?.attempts[ref.module] = a.id;
  // telc block: the Sprachbausteine start together with the Leseverstehen.
  for (final m in s.lesen?.blockModules.skip(1) ?? const <String>[]) {
    final other = await loadModuleState(auth, ExamRef(ref.provider, ref.level, ref.exam, m));
    if (other is! ModuleReady) continue;
    final b = await auth.exams.start(other.module.id);
    auth.run?.attempts[m] = b.id;
  }
  return a.id;
}
