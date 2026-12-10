import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/sprechen_content.dart' show sprechenMax;

void main() {
  test('Sprechen maximum points come from the evaluation: C1 52 / 32 / 16, B2 44 / 40 / 16 by default', () {
    final c1 = sprechenMax({'max': {'vortrag': 40, 'fragen': 12, 'diskussion': 32, 'aussprache': 16}});
    expect(c1['vortrag']! + c1['fragen']!, 52);
    expect(c1['diskussion'], 32);
    expect(c1['aussprache'], 16);
    final b2 = sprechenMax({});
    expect(b2['vortrag']! + b2['fragen']!, 44);
    expect(b2['diskussion'], 40);
  });
}
