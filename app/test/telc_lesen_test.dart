import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/lesen_content.dart';
import 'package:gep_app/exams/schreiben_content.dart';

// Made-up telc B2 content (converted by scripts/content, no answers).
void main() {
  final fx = jsonDecode(File('test/fixtures/telc_b2_lesen_block.json').readAsStringSync()) as Map<String, dynamic>;

  test('telc block: Leseverstehen 1–3 and Sprachbausteine 1–2 as five Teile on one 90-minute clock', () {
    final c = LesenContent.block(fx['lesen'] as Map, fx['sprachbausteine'] as Map);
    expect(c.durationMinutes, 90);
    expect(c.blockModules, ['lesen', 'sprachbausteine']);
    expect(c.parts.map((p) => p.label).toList(), [
      'Leseverstehen Teil 1', 'Leseverstehen Teil 2', 'Leseverstehen Teil 3', 'Sprachbausteine Teil 1', 'Sprachbausteine Teil 2',
    ]);
    expect(c.parts.map((p) => p.teil).toList(), [1, 2, 3, 4, 5]);
    expect(c.itemCount, 40);
    expect(c.parts[0], isA<SectionsPart>());
    expect((c.parts[0] as SectionsPart).headings.length, 10);
    expect(c.parts[1], isA<McPart>());
    expect((c.parts[1] as McPart).paragraphs.first, 'Artikel A');
    expect(c.parts[2], isA<AdsPart>());
    expect(c.parts[3], isA<GapOptionsPart>());
    expect(c.parts[4], isA<GapPart>());
    expect((c.parts[4] as GapPart).wordBox, isTrue);
    expect((c.parts[4] as GapPart).sentences.length, 15);
    expect(c.partOf('35').label, 'Sprachbausteine Teil 2');
  });

  test('telc Teil 3: ads once each, "x" (keine Anzeige) as often as needed', () {
    final c = LesenContent.block(fx['lesen'] as Map, fx['sprachbausteine'] as Map);
    final ads = c.parts[2] as AdsPart;
    expect(ads.persons.length, 12);
    expect(ads.nobodyKey, 'x');
    expect(ads.nobodyName, 'keine Anzeige');
    expect(ads.items.first.id, '11');
    final answers = {'11': 'b', '12': 'x'};
    expect(keyUsedBy(ads, answers, 'b', except: '13'), '11');
    expect(keyUsedBy(ads, answers, 'x', except: '13'), isNull);
    // Headings in Teil 1 are once-only too.
    expect(keyUsedBy(c.parts[0], {'1': 'c'}, 'c', except: '2'), '1');
  });

  test('a telc module alone is labelled by its own name', () {
    final s = LesenContent(fx['sprachbausteine'] as Map);
    expect(s.parts.first.label, 'Sprachbausteine Teil 1');
    expect(s.parts.first.situation, isNotEmpty);
  });

  test('telc Schreiben: tasks A and B, one text of at least 150 words', () {
    final c = SchreibenContent({
      'durationMinutes': 30, 'choice': true, 'general': 'Wählen Sie.',
      'tasks': [
        {'key': 'A', 'type': 'Bitte um Informationen', 'intro': 'i', 'ad': {'title': 'Kurs', 'body': 'b'}, 'task': 't', 'pointsRule': 'drei', 'points': ['1', '2', '3', '4'], 'planning': 'p'},
        {'key': 'B', 'type': 'Beschwerde', 'intro': 'i', 'ad': {'title': 'Reise', 'body': 'b'}, 'task': 't', 'pointsRule': 'drei', 'points': ['1', '2', '3', '4'], 'planning': 'p'},
      ],
      'parts': [
        {'teil': 1, 'kind': 'write_letter_choice', 'targetWords': 150, 'targetMode': 'min', 'minWords': 150, 'maxWords': 500, 'maxChars': 4000},
      ],
    });
    expect(c.choice, isTrue);
    expect(c.task('B')!.type, 'Beschwerde');
    expect(c.task(null), isNull);
    expect(c.parts.single.targetLabel, 'mindestens 150 Wörter');
    expect(c.parts.single.typeLabel, 'Brief / E-Mail');
  });
}
