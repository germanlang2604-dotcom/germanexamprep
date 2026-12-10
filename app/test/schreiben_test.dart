import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/schreiben_content.dart';

void main() {
  mainHeld();
  // Same cases as supabase/functions/web-evaluate/schreiben.test.mjs: the
  // counter in the app and the server count alike.
  test('official word count', () {
    expect(countWords(''), 0);
    expect(countWords('   '), 0);
    expect(countWords('Ich wohne seit 2019 in Köln.'), 6);
    expect(countWords('z. B. das usw. und d.h. so'), 7);
    expect(countWords('Hallo – wie geht’s? …'), 3);
    expect(countWords('Sehr geehrter Herr Brandt,\n\nich schreibe Ihnen'), 7);
    expect(countWords('E-Mail-Adresse 10:30 Uhr 5 %'), 4);
  });

  test('content: two Teile with target and minimum words', () {
    final c = SchreibenContent({
      'durationMinutes': 75,
      'mediaBase': 'https://m/',
      'mediaPath': 'goethe/b2/X/',
      'parts': [
        {'teil': 1, 'kind': 'write_forum', 'situation': 'S1', 'points': ['a', 'b', 'c', 'd'], 'hints': 'h', 'targetWords': 150, 'minWords': 75, 'suggestedMin': 50, 'image': 'schreiben_teil1_image.jpg'},
        {'teil': 2, 'kind': 'write_message', 'situation': 'S2', 'points': ['a', 'b', 'c', 'd'], 'hints': 'h', 'targetWords': 100, 'minWords': 50, 'suggestedMin': 25, 'recipient': 'Herr Brandt', 'register': 'formell'},
      ],
    });
    expect(c.parts.map((p) => p.minWords), [75, 50]);
    expect(c.parts[0].typeLabel, 'Forumsbeitrag');
    expect(c.parts[1].recipient, 'Herr Brandt');
    // An old 'image' field in stored content is ignored: Goethe B2 shows no pictures.
    expect(c.mediaUrl('x.m4a'), 'https://m/goethe/b2/X/x.m4a');
  });

  test('targets and safety caps: label, fits, B2 fallbacks for older content', () {
    final p1 = SchreibenPart({'teil': 1, 'kind': 'write_forum', 'targetWords': 150, 'targetMode': 'min', 'minWords': 75, 'maxWords': 500, 'maxChars': 4000});
    final p2 = SchreibenPart({'teil': 2, 'kind': 'write_message', 'targetWords': 100, 'minWords': 50});
    expect(p1.targetLabel, 'mindestens 150 Wörter');
    expect(p2.targetLabel, 'ca. 100 Wörter');
    expect([p2.maxWords, p2.maxChars], [350, 2800]);
    String w(int n) => List.generate(n, (i) => 'wort$i').join(' ');
    expect(p1.fits(w(500)), isTrue);
    expect(p1.fits(w(501)), isFalse);
    expect(p2.fits('a' * 2800), isTrue);
    expect(p2.fits('a' * 2801), isFalse);
  });
}

void mainHeld() {
  test('texts held back by the daily limit are taken over into empty fields only', () {
    final content = SchreibenContent({
      'durationMinutes': 75,
      'parts': [
        {'teil': 1, 'kind': 'write_forum', 'situation': 'S1', 'points': ['a'], 'targetWords': 230, 'minWords': 115, 'maxWords': 700, 'maxChars': 5600},
        {'teil': 2, 'kind': 'write_message', 'situation': 'S2', 'points': ['a'], 'targetWords': 120, 'minWords': 60, 'maxWords': 400, 'maxChars': 3200},
      ],
    });
    final merged = mergeHeldTexts({1: '', 2: 'Schon geschrieben.'}, {'1': 'Alter Text eins.', '2': 'Alter Text zwei.'}, content.parts);
    expect(merged, {1: 'Alter Text eins.', 2: 'Schon geschrieben.'}); // a field with text is not overwritten
    expect(mergeHeldTexts({1: '', 2: ''}, {'1': ' ', '2': ''}, content.parts), isNull);
    final long = List.filled(800, 'Wort').join(' ');
    expect(mergeHeldTexts({1: '', 2: ''}, {'1': long}, content.parts)![1]!.length, lessThanOrEqualTo(5600));
  });
}
