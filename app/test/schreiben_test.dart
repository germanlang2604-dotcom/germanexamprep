import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/schreiben_content.dart';

void main() {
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
}
