import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/catalog.dart';

CatalogEntry e(String level, int exam, String module, {bool free = false, bool locked = false}) =>
    CatalogEntry.fromJson({
      'provider': 'goethe', 'level': level, 'exam_number': exam, 'module': module,
      'is_free': free, 'locked': locked, 'published': true,
    });

void main() {
  test('empty catalog still shows the announced Goethe B2 and C1 cards, without exams', () {
    final cards = summarize([]);
    expect(cards.map((c) => c.title), ['Goethe-Zertifikat B2', 'Goethe-Zertifikat C1']);
    expect(cards.every((c) => !c.hasExams), isTrue);
  });

  test('groups by level, announced level first, modules in exam order', () {
    final cards = summarize([
      e('c1', 1, 'lesen', locked: true),
      e('b2', 2, 'lesen', locked: true),
      e('b2', 1, 'hoeren', free: true),
      e('b2', 1, 'lesen', free: true),
      e('b2', 1, 'sprechen', locked: true),
    ]);
    expect(cards.map((c) => c.title), ['Goethe-Zertifikat B2', 'Goethe-Zertifikat C1']);
    final b2 = cards.first;
    expect(b2.entries.map((x) => '${x.examNumber}:${x.module}'), ['1:lesen', '1:hoeren', '1:sprechen', '2:lesen']);
    expect(b2.examCount, 2);
    expect(b2.lockedCount, 2);
    expect(freePreviewLine(b2.free), 'Exam 1: Lesen, Hören');
  });
}
