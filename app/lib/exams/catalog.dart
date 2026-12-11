import '../routes.dart';

// Exam levels and modules as the panel shows them. Which modules exist and
// whether they are free or locked comes from the database (`web_catalog()`);
// this file only names and orders them.

/// One row of `web_catalog()`: a published module the user can see.
class CatalogEntry {
  const CatalogEntry({
    required this.provider,
    required this.level,
    required this.examNumber,
    required this.module,
    required this.isFree,
    required this.locked,
    this.moduleId,
    this.attemptId,
    this.attemptStatus,
    this.lastScore,
  });

  factory CatalogEntry.fromJson(Map<String, dynamic> j) => CatalogEntry(
    provider: j['provider'] as String,
    level: j['level'] as String,
    examNumber: (j['exam_number'] as num).toInt(),
    module: j['module'] as String,
    isFree: j['is_free'] == true,
    locked: j['locked'] == true,
    moduleId: j['module_id'] as String?,
    attemptId: j['attempt_id'] as String?,
    attemptStatus: j['attempt_status'] as String?,
    lastScore: switch (j['last_score']) {
      final num n => n,
      final String s => num.tryParse(s),
      _ => null,
    },
  );

  final String provider;
  final String level;
  final int examNumber;
  final String module;
  final bool isFree;
  final bool locked;
  final String? moduleId;

  /// Latest attempt of the user on this module, if any.
  final String? attemptId;
  final String? attemptStatus;

  /// Score of the latest scored attempt (kept while a new one runs).
  final num? lastScore;

  String get levelId => '$provider-$level';
  ExamRef get ref => ExamRef(provider, level, examNumber, module);
  bool get inProgress => attemptStatus == 'in_progress';

  /// Submitted and waiting for the AI evaluation (Schreiben, Sprechen).
  bool get evaluating => attemptStatus == 'submitted';
  bool get done => lastScore != null || evaluating;
}

/// A level card in the panel and the catalog rows that belong to it.
class LevelSummary {
  LevelSummary({
    required this.provider,
    required this.level,
    required this.entries,
  });

  final String provider;
  final String level;
  final List<CatalogEntry> entries;

  String get id => '$provider-$level';
  String get title => levelTitle(provider, level);
  bool get hasExams => entries.isNotEmpty;
  int get examCount => entries.map((e) => e.examNumber).toSet().length;
  int get lockedCount => entries.where((e) => e.locked).length;
  List<CatalogEntry> get free => entries.where((e) => e.isFree).toList();

  /// Exam numbers to show: the planned ones plus any that have content.
  List<int> get examNumbers {
    final planned = plannedExams[id] ?? 0;
    final nums = {for (var n = 1; n <= planned; n++) n, ...entries.map((e) => e.examNumber)};
    return nums.toList()..sort();
  }

  /// The catalog row for one module, or null when it has no content yet.
  CatalogEntry? entry(int exam, String module) {
    for (final e in entries) {
      if (e.examNumber == exam && e.module == module) return e;
    }
    return null;
  }
}

/// Levels shown even before they have content, in this order, with the
/// number of exams planned for each.
const announcedLevels = [('goethe', 'b2'), ('goethe', 'c1')];
const plannedExams = {'goethe-b2': 5, 'goethe-c1': 5};

const moduleOrder = ['lesen', 'sprachbausteine', 'hoeren', 'schreiben', 'sprechen'];

/// Modules taken together with the one before them (telc Deutsch B2: the
/// Sprachbausteine belong to the 90-minute Leseverstehen block). They have
/// no countdown or page of their own.
const blockFollowers = {'sprachbausteine'};

String levelTitle(String provider, String level) => switch (provider) {
  'goethe' => 'Goethe-Zertifikat ${level.toUpperCase()}',
  'telc' => 'telc Deutsch ${level.toUpperCase()}',
  _ =>
    '${provider[0].toUpperCase()}${provider.substring(1)} ${level.toUpperCase()}',
};

String moduleName(String module) => switch (module) {
  'lesen' => 'Lesen',
  'sprachbausteine' => 'Sprachbausteine',
  'hoeren' => 'Hören',
  'schreiben' => 'Schreiben',
  'sprechen' => 'Sprechen',
  _ => module,
};

/// Cards for the panel: announced levels first (with or without content),
/// then any other level the catalog returns.
List<LevelSummary> summarize(List<CatalogEntry> entries) {
  final byLevel = <String, List<CatalogEntry>>{};
  for (final e in entries) {
    byLevel.putIfAbsent(e.levelId, () => []).add(e);
  }
  final cards = <LevelSummary>[
    for (final (p, l) in announcedLevels)
      LevelSummary(
        provider: p,
        level: l,
        entries: byLevel.remove('$p-$l') ?? [],
      ),
  ];
  final rest = byLevel.keys.toList()..sort();
  for (final id in rest) {
    final list = byLevel[id]!;
    cards.add(
      LevelSummary(
        provider: list.first.provider,
        level: list.first.level,
        entries: list,
      ),
    );
  }
  for (final c in cards) {
    c.entries.sort((a, b) {
      final byExam = a.examNumber.compareTo(b.examNumber);
      return byExam != 0
          ? byExam
          : moduleOrder
                .indexOf(a.module)
                .compareTo(moduleOrder.indexOf(b.module));
    });
  }
  return cards;
}

/// "Exam 1: Lesen, Hören" for the free modules of a level.
String freePreviewLine(List<CatalogEntry> free) {
  final byExam = <int, List<String>>{};
  for (final e in free) {
    byExam.putIfAbsent(e.examNumber, () => []).add(moduleName(e.module));
  }
  return byExam.entries
      .map((e) => 'Exam ${e.key}: ${e.value.join(', ')}')
      .join(' · ');
}
