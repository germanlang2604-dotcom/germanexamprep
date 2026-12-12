// telc Deutsch B2: the result of a whole exam from the points of its modules
// (as supabase/functions/web-submit/scoring.js telcB2Result):
// written exam = Leseverstehen 75 + Sprachbausteine 30 + Hörverstehen 75 +
// Schriftlicher Ausdruck 45 = 225, passed from 135; oral exam 75, passed
// from 45; both must be passed. Grade from the total of 300.

const telcB2Max = {'lesen': 75, 'sprachbausteine': 30, 'hoeren': 75, 'schreiben': 45, 'sprechen': 75};
const telcB2Written = ['lesen', 'sprachbausteine', 'hoeren', 'schreiben'];

String telcGrade(num total) => switch (total) {
      >= 270 => 'sehr gut',
      >= 240 => 'gut',
      >= 210 => 'befriedigend',
      >= 180 => 'ausreichend',
      _ => 'nicht bestanden',
    };

class TelcB2Result {
  TelcB2Result(Map<String, num?> points)
      : written = telcB2Written.fold<num>(0, (n, m) => n + _clamp(m, points[m])),
        oral = _clamp('sprechen', points['sprechen']),
        complete = telcB2Max.keys.every((m) => points[m] != null);

  static num _clamp(String m, num? v) => (v ?? 0).clamp(0, telcB2Max[m]!);

  final num written;
  final num oral;
  final bool complete;

  static const writtenMax = 225, writtenPass = 135, oralMax = 75, oralPass = 45, totalMax = 300;
  num get total => written + oral;
  bool get writtenPassed => written >= writtenPass;
  bool get oralPassed => oral >= oralPass;
  bool get passed => writtenPassed && oralPassed && total >= 180;
  String get grade => passed ? telcGrade(total) : 'nicht bestanden';
}

/// "37,5" / "45": points with a decimal comma when there is a half point.
String points(num v) => v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1).replaceAll('.', ',');
