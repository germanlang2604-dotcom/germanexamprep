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
  });

  factory CatalogEntry.fromJson(Map<String, dynamic> j) => CatalogEntry(
    provider: j['provider'] as String,
    level: j['level'] as String,
    examNumber: (j['exam_number'] as num).toInt(),
    module: j['module'] as String,
    isFree: j['is_free'] == true,
    locked: j['locked'] == true,
  );

  final String provider;
  final String level;
  final int examNumber;
  final String module;
  final bool isFree;
  final bool locked;

  String get levelId => '$provider-$level';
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
}

/// Levels shown even before they have content, in this order.
const announcedLevels = [('goethe', 'b2')];

const moduleOrder = ['lesen', 'hoeren', 'schreiben', 'sprechen'];

String levelTitle(String provider, String level) => switch (provider) {
  'goethe' => 'Goethe-Zertifikat ${level.toUpperCase()}',
  'telc' => 'telc Deutsch ${level.toUpperCase()}',
  _ =>
    '${provider[0].toUpperCase()}${provider.substring(1)} ${level.toUpperCase()}',
};

String moduleName(String module) => switch (module) {
  'lesen' => 'Lesen',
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
