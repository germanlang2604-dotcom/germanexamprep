import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/telc_result.dart';

void main() {
  test('telc B2: written ≥ 135 of 225 and oral ≥ 45 of 75, grade from 300', () {
    final r = TelcB2Result({'lesen': 60, 'sprachbausteine': 24, 'hoeren': 52.5, 'schreiben': 33, 'sprechen': 60});
    expect(r.written, 169.5);
    expect(r.total, 229.5);
    expect(r.passed, isTrue);
    expect(r.grade, 'befriedigend');
    expect(r.complete, isTrue);
    expect(TelcB2Result({'lesen': 75, 'sprachbausteine': 30, 'hoeren': 75, 'schreiben': 45, 'sprechen': 44.5}).grade, 'nicht bestanden');
    expect(TelcB2Result({'lesen': 45, 'sprachbausteine': 15, 'hoeren': 45, 'schreiben': 29.5, 'sprechen': 75}).passed, isFalse);
    expect(TelcB2Result({'lesen': 75}).complete, isFalse);
    expect([300, 270, 269.5, 240, 239.5, 210, 209.5, 180, 179.5].map(telcGrade).toList(),
        ['sehr gut', 'sehr gut', 'gut', 'gut', 'befriedigend', 'befriedigend', 'ausreichend', 'ausreichend', 'nicht bestanden']);
    expect(points(37.5), '37,5');
    expect(points(45), '45');
  });
}
