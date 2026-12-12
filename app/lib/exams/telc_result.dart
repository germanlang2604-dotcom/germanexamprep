// telc Deutsch B2 and C1: the result of a whole exam from the points of its
// modules (as supabase/functions/web-submit/scoring.js telcB2Result /
// telcC1Result). Both the written and the oral exam must be passed.
//   B2: Leseverstehen 75 + Sprachbausteine 30 + Hörverstehen 75 + Schriftlicher
//       Ausdruck 45 = 225 (pass 135); oral 75 (pass 45); total 300 (pass 180).
//   C1: 48 + 22 + 48 + 48 = 166 (pass 99); oral 48 (pass 29); total 214 (pass 128).

const telcB2Max = {'lesen': 75, 'sprachbausteine': 30, 'hoeren': 75, 'schreiben': 45, 'sprechen': 75};
const telcC1Max = {'lesen': 48, 'sprachbausteine': 22, 'hoeren': 48, 'schreiben': 48, 'sprechen': 48};
const telcWritten = ['lesen', 'sprachbausteine', 'hoeren', 'schreiben'];
@Deprecated('use telcWritten')
const telcB2Written = telcWritten;

/// The maximum points per module of a telc level.
Map<String, int> telcMaxOf(String level) => level == 'c1' ? telcC1Max : telcB2Max;

class TelcScale {
  const TelcScale({required this.max, required this.writtenPass, required this.oralPass, required this.totalPass, required this.grades});
  final Map<String, int> max;
  final num writtenPass;
  final num oralPass;
  final num totalPass;

  /// Lowest total for "sehr gut", "gut", "befriedigend", "ausreichend".
  final List<num> grades;

  int get writtenMax => telcWritten.fold(0, (n, m) => n + max[m]!);
  int get oralMax => max['sprechen']!;
  int get totalMax => writtenMax + oralMax;
}

const telcB2Scale = TelcScale(max: telcB2Max, writtenPass: 135, oralPass: 45, totalPass: 180, grades: [270, 240, 210, 180]);
const telcC1Scale = TelcScale(max: telcC1Max, writtenPass: 99, oralPass: 29, totalPass: 128, grades: [193, 172, 151, 128]);

String _grade(TelcScale s, num total) {
  const names = ['sehr gut', 'gut', 'befriedigend', 'ausreichend'];
  for (var i = 0; i < names.length; i++) {
    if (total >= s.grades[i]) return names[i];
  }
  return 'nicht bestanden';
}

/// telc B2 grade from the total of 300.
String telcGrade(num total) => _grade(telcB2Scale, total);

class TelcResult {
  TelcResult(Map<String, num?> points, {String level = 'b2'})
      : scale = level == 'c1' ? telcC1Scale : telcB2Scale,
        complete = (level == 'c1' ? telcC1Max : telcB2Max).keys.every((m) => points[m] != null),
        written = telcWritten.fold<num>(0, (n, m) => n + _clamp(level == 'c1' ? telcC1Max : telcB2Max, m, points[m])),
        oral = _clamp(level == 'c1' ? telcC1Max : telcB2Max, 'sprechen', points['sprechen']);

  static num _clamp(Map<String, int> max, String m, num? v) => (v ?? 0).clamp(0, max[m]!);

  final TelcScale scale;
  final num written;
  final num oral;
  final bool complete;

  int get writtenMaxPoints => scale.writtenMax;
  int get oralMaxPoints => scale.oralMax;
  int get totalMaxPoints => scale.totalMax;
  num get total => written + oral;
  bool get writtenPassed => written >= scale.writtenPass;
  bool get oralPassed => oral >= scale.oralPass;
  bool get passed => writtenPassed && oralPassed && total >= scale.totalPass;
  String get grade => passed ? _grade(scale, total) : 'nicht bestanden';
}

/// telc Deutsch B2 (kept for the B2 callers and tests).
class TelcB2Result extends TelcResult {
  TelcB2Result(super.points) : super(level: 'b2');
  static const writtenMax = 225, writtenPass = 135, oralMax = 75, oralPass = 45, totalMax = 300;
}

/// "37,5" / "45": points with a decimal comma when there is a half point.
String points(num v) => v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1).replaceAll('.', ',');
