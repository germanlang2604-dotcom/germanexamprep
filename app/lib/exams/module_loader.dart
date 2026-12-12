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
  /// telc: the exam's own parts and times (B2 / C1).
  String get summary {
    final telc = entry.provider == 'telc', c1 = entry.level == 'c1';
    if (sprechen != null) {
      if (telc) {
        final prep = sprechen!.prepSec ~/ 60;
        return c1
            ? 'Mündlicher Ausdruck · Teil 1A, 1B und 2 · $prep Minuten Vorbereitung, ca. 16 Minuten Prüfung'
            : 'Mündlicher Ausdruck · 3 Teile · $prep Minuten Vorbereitung, ca. 15 Minuten Prüfung';
      }
      return 'Modul Sprechen · 2 Teile · 15 Minuten Vorbereitung, ca. 15 Minuten Prüfung';
    }
    if (hoeren != null) {
      return telc
          ? 'Hörverstehen · ${hoeren!.parts.length} Teile · ca. ${hoeren!.durationMinutes} Minuten'
          : 'Modul Hören · ${hoeren!.parts.length} Teile · ca. 40 Minuten';
    }
    if (schreiben != null) {
      if (schreiben!.choice) {
        final thema = schreiben!.tasks.any((t) => t.isThema);
        return 'Schriftlicher Ausdruck · ${thema ? 'Thema 1 oder 2' : 'Aufgabe A oder B'} · ${schreiben!.durationMinutes} Minuten';
      }
      return 'Modul Schreiben · ${schreiben!.parts.length} Teile · ${schreiben!.durationMinutes} Minuten';
    }
    if (content.blockModules.length > 1) {
      // Sprachbausteine: B2 two parts, C1 one.
      return 'Leseverstehen und Sprachbausteine · ${content.parts.length} + ${c1 ? 1 : 2} Teile · ${content.durationMinutes} Minuten';
    }
    return 'Modul Lesen · ${content.parts.length} Teile · ${content.durationMinutes} Minuten';
  }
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
  if (!const ['lesen', 'sprachbausteine', 'hoeren', 'schreiben', 'sprechen'].contains(type)) return const ModuleUnavailable();
  return ModuleReady(
    entry: entry,
    module: module,
    lesen: type == 'lesen' || type == 'sprachbausteine' ? LesenContent(module.content) : null,
    hoeren: type == 'hoeren' ? HoerenContent(module.content) : null,
    schreiben: type == 'schreiben' ? SchreibenContent(module.content) : null,
    sprechen: type == 'sprechen' ? SprechenContent(module.content) : null,
    inProgress: await auth.exams.inProgress(module.id),
  );
}

String levelLine(ExamRef r) => '${levelTitle(r.provider, r.level)} · Exam ${r.exam}';
