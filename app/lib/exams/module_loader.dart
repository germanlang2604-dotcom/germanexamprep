import '../routes.dart';
import '../services/auth_controller.dart';
import 'catalog.dart';
import 'exam_repository.dart';
import 'lesen_content.dart';

/// What the user can do with a module right now.
sealed class ModuleState {
  const ModuleState();
}

/// No published content for this module (yet).
class ModuleUnavailable extends ModuleState {
  const ModuleUnavailable();
}

/// Published, but the user has no access (needs web access).
class ModuleLocked extends ModuleState {
  const ModuleLocked(this.entry);
  final CatalogEntry entry;
}

class ModuleReady extends ModuleState {
  const ModuleReady({required this.entry, required this.module, required this.content, this.inProgress});
  final CatalogEntry entry;
  final ModuleRecord module;
  final LesenContent content;
  final AttemptRecord? inProgress;
}

Future<ModuleState> loadModuleState(AuthController auth, ExamRef ref) async {
  final catalog = await auth.loadCatalog();
  CatalogEntry? entry;
  for (final e in catalog) {
    if (e.ref == ref) entry = e;
  }
  if (entry == null) return const ModuleUnavailable();
  if (entry.locked) return ModuleLocked(entry);
  final module = await auth.exams.loadModule(ref.provider, ref.level, ref.exam, ref.module);
  if (module == null) return ModuleLocked(entry);
  if (module.content['type'] != 'lesen') return const ModuleUnavailable();
  return ModuleReady(
    entry: entry,
    module: module,
    content: LesenContent(module.content),
    inProgress: await auth.exams.inProgress(module.id),
  );
}

String levelLine(ExamRef r) => '${levelTitle(r.provider, r.level)} · Exam ${r.exam}';

/// After [ref] is submitted: the next module of the same exam the user can
/// take (content, not locked, not yet scored), or null when there is none.
Future<ExamRef?> nextModuleAfter(AuthController auth, ExamRef ref) async {
  final catalog = await auth.loadCatalog();
  final idx = moduleOrder.indexOf(ref.module);
  for (final m in moduleOrder.skip(idx + 1)) {
    for (final e in catalog) {
      if (e.provider == ref.provider && e.level == ref.level && e.examNumber == ref.exam && e.module == m &&
          !e.locked && !e.done) {
        return e.ref;
      }
    }
  }
  return null;
}
