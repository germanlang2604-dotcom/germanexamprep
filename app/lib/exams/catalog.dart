/// Exams the web app offers, identified the same way as in the database:
/// provider + level (+ exam number and module inside a level).
///
/// Phase 1 keeps this list in the app; phase 2 moves it to the database.
class ExamLevel {
  const ExamLevel({
    required this.provider,
    required this.level,
    required this.title,
    required this.modules,
  });

  /// `goethe`, `telc`, ...
  final String provider;

  /// `b2`, `c1`, ...
  final String level;

  final String title;
  final List<String> modules;

  String get id => '$provider-$level';
}

const examLevels = [
  ExamLevel(
    provider: 'goethe',
    level: 'b2',
    title: 'Goethe-Zertifikat B2',
    modules: ['Lesen', 'Hören', 'Schreiben', 'Sprechen'],
  ),
];
