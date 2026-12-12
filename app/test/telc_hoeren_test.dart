// telc Hören content: the items carry no kind of their own (made-up content).
import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/hoeren_content.dart';

void main() {
  test('telc B2 Hören: richtig/falsch items take the kind of their Teil; the rubric is the task', () {
    final c = HoerenContent({
      'parts': [
        {'teil': 1, 'kind': 'listen_rf', 'situation': 'Sie hören Nachrichten.', 'rubric': 'Richtig oder falsch?', 'items': [{'id': '41', 'statement': 'Aussage'}]},
      ],
    });
    expect(c.parts.single.items.single.kind, 'rf');
    expect(c.parts.single.instructions, 'Sie hören Nachrichten. Richtig oder falsch?');
  });
}
