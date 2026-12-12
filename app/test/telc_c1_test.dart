// telc Deutsch C1 in the app, with made-up content (as scripts/content/telc_c1_*.mjs write it).
import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/hoeren_content.dart';
import 'package:gep_app/exams/lesen_content.dart';
import 'package:gep_app/exams/schreiben_content.dart';
import 'package:gep_app/exams/sprechen_content.dart';
import 'package:gep_app/exams/sprechen_flow.dart';
import 'package:gep_app/exams/telc_result.dart';

import 'sprechen_flow_test.dart' show FakePorts, autoUser;

Map<String, dynamic> c1Lesen() => {
      'type': 'lesen', 'provider': 'telc', 'level': 'c1', 'module': 'lesen', 'durationMinutes': 90,
      'block': {'minutes': 90, 'modules': ['lesen', 'sprachbausteine'], 'pauseAfterMinutes': 20},
      'parts': [
        {
          'teil': 1, 'kind': 'gap_sentences', 'rubric': 'Welche Sätze gehören in die Lücken?', 'lead': 'Sie lesen:', 'title': 'Titel',
          'paragraphs': [
            [{'text': 'Vor. '}, {'gap': '1'}, {'text': ' Nach.'}],
          ],
          'sentences': [for (final k in 'abcdefgh'.split('')) {'key': k, 'text': 'Satz $k'}],
          'items': [for (var i = 1; i <= 6; i++) {'id': '$i'}],
        },
        {
          'teil': 2, 'kind': 'match_paragraphs', 'rubric': 'In welchem Absatz?', 'stemPrefix': 'In welchem Abschnitt ...', 'title': 'T2',
          'paragraphs': [for (final k in 'abcde'.split('')) {'key': k, 'text': 'Absatz $k'}],
          'items': [for (var i = 7; i <= 12; i++) {'id': '$i', 'question': 'gibt der Autor Rat $i?'}],
        },
        {
          'teil': 3, 'kind': 'judge_text', 'rubric': '+, – oder x?', 'itemsHeading': 'Aussagen', 'titlePlaceholder': '(ÜBERSCHRIFT)',
          'paragraphs': [for (var n = 1; n <= 3; n++) {'n': n, 'text': 'Absatz $n'}],
          'options': [{'key': '+', 'text': 'richtig'}, {'key': '-', 'text': 'falsch'}, {'key': 'x', 'text': 'nicht im Text'}],
          'items': [for (var i = 13; i <= 23; i++) {'id': '$i', 'statement': 'Aussage $i'}],
          'macro': {'id': '24', 'rubric': 'Welche Überschrift?', 'options': [{'key': 'a', 'text': 'A'}, {'key': 'b', 'text': 'B'}, {'key': 'c', 'text': 'C'}]},
        },
      ],
    };

Map<String, dynamic> c1Sprachbausteine() => {
      'type': 'sprachbausteine', 'provider': 'telc', 'level': 'c1', 'module': 'sprachbausteine',
      'parts': [
        {
          'teil': 1, 'kind': 'gap_options', 'rubric': 'Welche Lösung?', 'title': 'Text',
          'paragraphs': [
            [for (var i = 25; i <= 46; i++) ...[{'text': ' Wort '}, {'gap': '$i'}]],
          ],
          'items': [
            for (var i = 25; i <= 46; i++)
              {'id': '$i', 'options': [for (final k in 'abcd'.split('')) {'key': k, 'text': '$k$i'}]},
          ],
        },
      ],
    };

void main() {
  test('Lesen + Sprachbausteine block: four tabs, 46 items, the pause after it', () {
    final c = LesenContent.block(c1Lesen(), c1Sprachbausteine());
    expect(c.parts.map((p) => p.label), ['Leseverstehen Teil 1', 'Leseverstehen Teil 2', 'Leseverstehen Teil 3', 'Sprachbausteine']);
    expect(c.itemCount, 46);
    expect(c.pauseAfterMinutes, 20);
    expect(c.durationMinutes, 90);
    expect(c.parts[0], isA<GapPart>());
    final t2 = c.parts[1] as PersonsPart;
    expect(t2.questionsFirst, isTrue);
    expect(t2.uniqueKeys, isNull, reason: 'a paragraph may answer several questions');
    expect(t2.items.first.text, 'In welchem Abschnitt gibt der Autor Rat 7?');
    expect(t2.persons.first.name, 'Abschnitt A');
    final t3 = c.parts[2] as JudgePart;
    expect(t3.itemIds.last, '24');
    expect(t3.itemIds.length, 12);
    expect(t3.options.map((o) => o.key), ['+', '-', 'x']);
    expect(c.parts[3], isA<GapOptionsPart>());
    expect(c.partOf('24'), same(t3));
  });

  test('Hören: speakers to statements, multiple choice, notes on the slides', () {
    final c = HoerenContent({
      'parts': [
        {
          'teil': 1, 'kind': 'listen_match', 'rubric': 'Welche Aussage passt?', 'readingNote': 'Lesen Sie.',
          'statements': [for (final k in 'abcdefghij'.split('')) {'key': k, 'text': 'Aussage $k'}],
          'items': [for (var i = 47; i <= 54; i++) {'id': '$i', 'speaker': 'Sprecher ${i - 46}'}],
        },
        {
          'teil': 2, 'kind': 'listen_mc', 'rubric': 'a, b oder c?',
          'items': [{'id': '55', 'kind': 'mc', 'stem': 'Stamm', 'options': [{'key': 'a', 'text': 'A'}]}],
        },
        {
          'teil': 3, 'kind': 'listen_notes', 'rubric': 'Notizen',
          'slides': [
            {'title': 'Folie', 'lines': [{'text': 'Punkt:'}, {'gap': '65'}]},
          ],
          'items': [{'id': '65', 'cue': 'Punkt:'}],
        },
      ],
    });
    expect(c.parts[0].items.first.kind, 'match');
    expect(c.parts[0].items.first.text, 'Sprecher 1');
    expect(c.parts[0].statements.length, 10);
    expect(c.parts[0].readingNote, 'Lesen Sie.');
    expect(c.parts[1].items.first.kind, 'mc');
    expect(c.parts[2].items.first.kind, 'notes');
    expect(c.parts[2].slides.first.lines[1].gap, '65');
  });

  test('Schreiben: Thema 1 or 2 with two quotes', () {
    final c = SchreibenContent({
      'durationMinutes': 70, 'choice': true, 'general': 'Wählen Sie ein Thema.',
      'themes': [
        {'key': '1', 'textType': 'Leserbeitrag', 'situation': 'Situation 1', 'task': 'Führen Sie Argumente an.', 'quotes': ['„Ja.“', '„Nein.“']},
        {'key': '2', 'textType': 'Stellungnahme', 'situation': 'Situation 2', 'task': 'Führen Sie Argumente an.', 'quotes': ['„A.“', '„B.“']},
      ],
      'parts': [
        {'teil': 1, 'kind': 'write_argument_choice', 'targetWords': 350, 'targetMode': 'ca', 'minWords': 175, 'maxWords': 800, 'maxChars': 6400},
      ],
    });
    expect(c.tasks.map((t) => t.key), ['1', '2']);
    expect(c.task('2')!.isThema, isTrue);
    expect(c.task('2')!.quotes, ['„A.“', '„B.“']);
    expect(c.task('A'), isNull);
    expect(c.parts.single.typeLabel, 'Stellungnahme');
  });

  test('result: written 166 (pass 99), oral 48 (pass 29), total 214, C1 grades', () {
    final r = TelcResult({'lesen': 36, 'sprachbausteine': 16, 'hoeren': 34, 'schreiben': 32, 'sprechen': 34}, level: 'c1');
    expect(r.written, 118);
    expect(r.total, 152);
    expect(r.passed, isTrue);
    expect(r.grade, 'befriedigend');
    expect([r.writtenMaxPoints, r.oralMaxPoints, r.totalMaxPoints], [166, 48, 214]);
    expect(TelcResult({'lesen': 48, 'sprachbausteine': 22, 'hoeren': 48, 'schreiben': 48, 'sprechen': 28.5}, level: 'c1').passed, isFalse);
    expect(TelcResult({'lesen': 48, 'sprachbausteine': 22, 'hoeren': 48, 'schreiben': 48, 'sprechen': 48}, level: 'c1').grade, 'sehr gut');
    expect(telcMaxOf('c1')['sprachbausteine'], 22);
    expect(TelcB2Result({'lesen': 75}).totalMaxPoints, 300);
  });

  Map<String, dynamic> c1Sprechen() => {
        'type': 'sprechen', 'provider': 'telc', 'level': 'c1', 'prepSec': 1200,
        'mediaBase': 'https://media.example/', 'mediaPath': 'telc/c1/x/', 'commonPath': 'telc/c1/common/',
        'pruefer': {
          'voice': 'cedar',
          'lines': {
            for (final k in ['start', 't1B_partner', 't1A_partner', 't1B_candidate', 't2', 'end'])
              k: {'file': 'pruefer_$k.m4a', 'text': 'Satz $k.', 'shared': false},
          },
        },
        'parts': [
          {
            'teil': 1, 'kind': 'presentation', 'title': 'Präsentation', 'rubric': 'Halten Sie ein Kurzreferat.', 'talkSec': 180, 'summarySec': 120,
            'summaryRubric': 'Fassen Sie zusammen.', 'sheet': 'A',
            'topics': [{'key': 'A1', 'text': 'Thema A1'}, {'key': 'A2', 'text': 'Thema A2'}],
            'partner': {'name': 'Timo', 'voice': 'ash', 'female': false, 'topic': {'key': 'B2', 'text': 'Thema B2'}, 'talkAudio': 'sprechen_teil1_partner.m4a'},
          },
          {
            'teil': 2, 'kind': 'discussion_quote', 'title': 'Diskussion', 'situation': 'Sie unterhalten sich.',
            'quotes': [{'key': 'Z1', 'text': 'Zitat eins.'}, {'key': 'Z2', 'text': 'Zitat zwei.'}], 'tasks': ['Wie verstehen Sie die Aussage?'],
            'starts': 'partner', 'turnSec': 60, 'minTurns': 4, 'maxTurns': 8, 'maxSec': 360,
          },
        ],
      };

  test('Sprechen content: sheet A topics, the partner presentation, quotes; a male examiner', () {
    final c = SprechenContent(c1Sprechen());
    expect(c.c1, isTrue);
    expect(c.telc, isTrue);
    expect(c.topics.map((t) => t.key), ['A1', 'A2']);
    expect(c.partner.topic.title, 'Thema B2');
    expect(c.partner.presentationAudio, 'sprechen_teil1_partner.m4a');
    expect(c.quote('Z2')!.text, 'Zitat zwei.');
    expect(c.quote(null)!.key, 'Z1');
    expect(c.summarySec, 120);
    expect(c.prueferMale, isTrue);
    expect(c.kennenlernen, '');
  });

  test('Sprechen exam in order: 1A, the partner sums up and asks, the partner presents, 1B, the quote discussion', () async {
    final p = FakePorts();
    final f = SprechenFlow(
      content: SprechenContent(c1Sprechen()),
      ports: p,
      transcript: const {},
      prepEndsAt: DateTime.now().add(const Duration(minutes: 20)),
      timeScale: 0.0001,
    );
    autoUser(f, () {});
    f.chooseTopic('A2');
    await f.ready();
    expect(f.phase, SprechenPhase.done);
    expect(p.log, [
      'start A2',
      'play start', 'rec c_a_talk',
      'play t1B_partner', 'ai c_p_sum', 'play stage:c_p_sum', 'rec c_a_ans1',
      'ai c_p_q2', 'play stage:c_p_q2', 'rec c_a_ans2',
      'play t1A_partner', 'play sprechen_teil1_partner.m4a', 'play t1B_candidate', 'rec c_a_sum',
      'ai c_p_ans1', 'play stage:c_p_ans1', 'rec c_a_q2',
      'ai c_p_ans2', 'play stage:c_p_ans2',
      'play t2', 'ai z_p1', 'play stage:z_p1', 'rec z_a1',
      'ai z_p2', 'play stage:z_p2', 'rec z_a2',
      'ai z_p3', 'play stage:z_p3', 'rec z_a3',
      'ai z_p4', 'play stage:z_p4', 'rec z_a4',
      'ai z_p5', 'play stage:z_p5',
      'play end', 'submit',
    ]);
  });

  test('Sprechen reload in the discussion: Teil 1 is not repeated', () async {
    final p = FakePorts()
      ..startTranscript = {
        'topic': 'A1',
        'quote': 'Z2',
        'started_at': '2026-12-12T10:00:00Z',
        'turns': {
          for (final s in ['c_a_talk', 'c_p_sum', 'c_a_ans1', 'c_p_q2', 'c_a_ans2', 'c_a_sum', 'c_p_ans1', 'c_a_q2', 'c_p_ans2', 'z_p1', 'z_a1'])
            s: {'who': s.contains('_p') ? 'P' : 'A', 'text': 'x', 'at': '2026-12-12T10:05:00Z'},
        },
      };
    final f = SprechenFlow(
      content: SprechenContent(c1Sprechen()),
      ports: p,
      transcript: p.startTranscript,
      prepEndsAt: DateTime.now(),
      timeScale: 0.0001,
    );
    expect(f.quoteKey, 'Z2');
    autoUser(f, () {});
    await f.resume();
    expect(f.phase, SprechenPhase.done);
    expect(p.log.first, 'ai z_p2');
    expect(p.log.contains('play start'), isFalse);
  });
}
