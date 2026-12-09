import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/lesen_content.dart';

// A made-up module in the shape the converter produces (no real content).
Map<String, dynamic> sample() => {
      'type': 'lesen', 'durationMinutes': 65,
      'mediaBase': 'https://media.example/', 'mediaPath': 'goethe/b2/exam1/',
      'parts': [
        {'teil': 1, 'kind': 'match_persons', 'recommendedMinutes': 18, 'situation': 'S1.', 'task': 'T1.',
          'persons': [for (final k in ['a', 'b', 'c', 'd']) {'key': k, 'name': 'P$k', 'text': 'Text $k', 'image': 'lesen_teil1_image$k.jpg'}],
          'items': [for (var i = 1; i <= 9; i++) {'id': '$i', 'statement': 'Aussage $i'}]},
        {'teil': 2, 'kind': 'gap_sentences', 'recommendedMinutes': 12, 'situation': 'S2.', 'task': 'T2.',
          'title': 'Titel', 'lead': 'Lead', 'image': 'lesen_teil2_image.jpg',
          'paragraphs': [[{'text': 'A '}, {'gap': '10'}, {'text': ' B'}]],
          'sentences': [for (final k in ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {'key': k, 'text': 'Satz $k'}],
          'items': [for (var i = 10; i <= 15; i++) {'id': '$i'}]},
        {'teil': 3, 'kind': 'mc_article', 'recommendedMinutes': 12, 'situation': 'S3.', 'task': 'T3.', 'title': 'T', 'lead': '',
          'paragraphs': ['P1', 'P2'],
          'items': [for (var i = 16; i <= 21; i++) {'id': '$i', 'stem': 'F$i', 'options': [for (final k in ['a', 'b', 'c']) {'key': k, 'text': 'O$k'}]}]},
        {'teil': 4, 'kind': 'match_headings_opinions', 'recommendedMinutes': 12, 'situation': 'S4.', 'task': 'T4.',
          'opinions': [for (final k in ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {'key': k, 'text': 'M$k', 'signature': 'N$k'}],
          'items': [for (var i = 22; i <= 27; i++) {'id': '$i', 'heading': 'H$i'}]},
        {'teil': 5, 'kind': 'match_sections', 'recommendedMinutes': 6, 'situation': 'S5.', 'task': 'T5.', 'documentTitle': 'D',
          'headings': [for (final k in ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {'key': k, 'text': 'K$k'}],
          'items': [for (var i = 28; i <= 30; i++) {'id': '$i', 'section': '§ $i', 'text': 'R$i'}]},
      ],
    };

void main() {
  mainC1();
  test('parses all five Teile', () {
    final c = LesenContent(sample());
    expect(c.parts.map((p) => p.runtimeType.toString()), ['PersonsPart', 'GapPart', 'McPart', 'OpinionsPart', 'SectionsPart']);
    expect(c.itemCount, 30);
    expect(c.parts.map((p) => p.range), ['1–9', '10–15', '16–21', '22–27', '28–30']);
    expect(c.partOf('12').teil, 2);
    expect((c.parts[1] as GapPart).paragraphs.first[1].gap, '10');
  });

  test('media URLs, and none when a file is missing', () {
    final c = LesenContent(sample());
    expect(c.mediaUrl('lesen_teil2.m4a'), 'https://media.example/goethe/b2/exam1/lesen_teil2.m4a');
    expect(c.mediaUrl(null), isNull);
    expect(c.mediaUrl(''), isNull);
  });

  test('once-only rule in Teile 2, 4 and 5; Teil 1 and 3 allow repeats', () {
    final c = LesenContent(sample());
    final answers = {'10': 'c', '22': 'a', '28': 'b', '1': 'a', '2': 'a'};
    expect(keyUsedBy(c.parts[1], answers, 'c'), '10');
    expect(keyUsedBy(c.parts[1], answers, 'c', except: '10'), isNull);
    expect(keyUsedBy(c.parts[3], answers, 'a'), '22');
    expect(keyUsedBy(c.parts[4], answers, 'b'), '28');
    expect(keyUsedBy(c.parts[0], answers, 'a'), isNull); // a person may be chosen many times
    expect(keyUsedBy(c.parts[2], answers, 'a'), isNull);
  });
}

// Goethe C1 in the shape of scripts/content/lesen_c1.mjs (made up).
Map<String, dynamic> sampleC1() => {
      'type': 'lesen', 'level': 'c1', 'durationMinutes': 65, 'mediaBase': '', 'mediaPath': '',
      'parts': [
        {'teil': 1, 'kind': 'gap_options', 'recommendedMinutes': 15, 'situation': 'S1. Wählen Sie.', 'task': '',
          'overline': 'RUBRIK', 'title': 'Titel', 'lead': 'Lead',
          'paragraphs': [[{'text': 'A '}, {'gap': '0'}, {'text': ' B '}, {'gap': '1'}]],
          'example': {'id': '0', 'options': [for (final k in ['a', 'b', 'c', 'd']) {'key': k, 'text': 'W$k'}], 'key': 'b'},
          'items': [for (var i = 1; i <= 8; i++) {'id': '$i', 'options': [for (final k in ['a', 'b', 'c', 'd']) {'key': k, 'text': 'O$i$k'}]}]},
        {'teil': 2, 'kind': 'mc_article', 'recommendedMinutes': 20, 'situation': 'S2.', 'task': '', 'overline': 'NATUR', 'title': 'T',
          'paragraphs': ['P1'],
          'items': [for (var i = 9; i <= 15; i++) {'id': '$i', 'stem': 'F$i', 'options': [for (final k in ['a', 'b', 'c']) {'key': k, 'text': 'O$k'}]}]},
        {'teil': 3, 'kind': 'gap_sentences', 'recommendedMinutes': 15, 'situation': 'S3.', 'task': '', 'title': 'T3', 'lead': '',
          'paragraphs': [[{'gap': '0'}, {'text': ' x '}, {'gap': '16'}]],
          'sentences': [for (final k in 'abcdefghij'.split('')) {'key': k, 'text': 'Satz $k'}],
          'example': {'id': '0', 'key': '0', 'text': 'Beispielsatz.'},
          'items': [for (var i = 16; i <= 23; i++) {'id': '$i'}]},
        {'teil': 4, 'kind': 'match_persons', 'recommendedMinutes': 15, 'situation': 'S4. Markieren Sie 0.', 'task': '',
          'overline': 'FORUM', 'title': 'Debatte', 'nobodyKey': '0',
          'persons': [for (final k in ['a', 'b', 'c']) {'key': k, 'name': 'N$k', 'role': 'Rolle $k', 'text': 'Text $k'}],
          'example': {'id': '0', 'statement': 'Beispiel', 'key': 'b'},
          'items': [for (var i = 24; i <= 30; i++) {'id': '$i', 'statement': 'Aussage $i'}]},
      ],
    };

void mainC1() {
  test('C1: four Teile, gap options, solved examples, "0" for nobody', () {
    final c = LesenContent(sampleC1());
    expect(c.parts.map((p) => p.runtimeType.toString()), ['GapOptionsPart', 'McPart', 'GapPart', 'PersonsPart']);
    expect(c.itemCount, 30);
    expect(c.parts.map((p) => p.range), ['1–8', '9–15', '16–23', '24–30']);
    final t1 = c.parts[0] as GapOptionsPart;
    expect(t1.example!.keyText, 'Wb');
    expect(t1.item('3')!.options.length, 4);
    expect(t1.instructions, 'S1. Wählen Sie.');
    expect(t1.overline, 'RUBRIK');
    final t3 = c.parts[2] as GapPart;
    expect(t3.example!.text, 'Beispielsatz.');
    expect(t3.uniqueKeys!.length, 10);
    final t4 = c.parts[3] as PersonsPart;
    expect(t4.nobodyKey, '0');
    expect(t4.persons.first.role, 'Rolle a');
    expect(t4.example!.text, 'Beispiel');
    expect(c.parts[1].example, isNull);
  });
}
