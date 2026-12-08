import '../routes.dart';
import '../services/auth_controller.dart';
import 'catalog.dart';
import 'exam_repository.dart';
import 'hoeren_content.dart';
import 'schreiben_content.dart';
import 'sprechen_content.dart';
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
  const ModuleReady({required this.entry, required this.module, this.lesen, this.hoeren, this.schreiben, this.sprechen, this.inProgress});
  final CatalogEntry entry;
  final ModuleRecord module;
  final LesenContent? lesen;
  final HoerenContent? hoeren;
  final SchreibenContent? schreiben;
  final SprechenContent? sprechen;
  final AttemptRecord? inProgress;

  /// Lesen content (Lesen pages only).
  LesenContent get content => lesen!;

  /// "Modul Lesen · 5 Teile · 65 Minuten" / "Modul Hören · 4 Teile · ca. 40 Minuten".
  String get summary => sprechen != null
      ? 'Modul Sprechen · 2 Teile · 15 Minuten Vorbereitung, ca. 15 Minuten Prüfung'
      : hoeren != null
      ? 'Modul Hören · ${hoeren!.parts.length} Teile · ca. 40 Minuten'
      : schreiben != null
          ? 'Modul Schreiben · ${schreiben!.parts.length} Teile · ${schreiben!.durationMinutes} Minuten'
          : 'Modul Lesen · ${content.parts.length} Teile · ${content.durationMinutes} Minuten';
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
  final type = module.content['type'];
  if (!const ['lesen', 'hoeren', 'schreiben', 'sprechen'].contains(type)) return const ModuleUnavailable();
  return ModuleReady(
    entry: entry,
    module: module,
    lesen: type == 'lesen' ? LesenContent(module.content) : null,
    hoeren: type == 'hoeren' ? HoerenContent(module.content) : null,
    schreiben: type == 'schreiben' ? SchreibenContent(module.content) : null,
    sprechen: type == 'sprechen' ? SprechenContent(module.content) : null,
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
