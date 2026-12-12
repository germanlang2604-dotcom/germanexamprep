import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/sprechen_content.dart';
import 'package:gep_app/exams/sprechen_flow.dart';

import 'sprechen_flow_test.dart' show FakePorts, autoUser;

// A made-up telc B2 Sprechen module (as scripts/content/telc_b2_sprechen.mjs writes it).
Map<String, dynamic> telcJson() => {
      'type': 'sprechen', 'provider': 'telc', 'level': 'b2', 'prepSec': 1200,
      'mediaBase': 'https://media.example/', 'mediaPath': 'telc/b2/x/', 'commonPath': 'telc/b2/common/',
      'pruefer': {
        'voice': 'marin',
        'lines': {
          for (final k in ['start', 't1A', 't1Questions', 't1B', 't1AQuestions', 't2', 't3', 'end'])
            k: {'file': 'pruefer_$k.m4a', 'text': 'Satz $k.', 'shared': false},
        },
      },
      'parts': [
        {'teil': 0, 'kind': 'kennenlernen', 'rubric': 'Stellen Sie sich vor.', 'scored': false},
        {
          'teil': 1, 'kind': 'experience', 'title': 'Über Erfahrungen sprechen', 'rubric': 'Wählen Sie ein Thema.', 'talkSec': 90, 'questionSec': 60,
          'topics': [for (var i = 1; i <= 7; i++) {'key': 't$i', 'text': 'Thema $i', 'cues': ['wann?', 'wo?']}],
          'partner': {
            'name': 'Jonas', 'voice': 'verse', 'female': false, 'role': 'Student', 'topicKey': 't3', 'topic': {'text': 'Thema 3'},
            'intro': 'Hallo, ich heiße Jonas.', 'introAudio': 'sprechen_partner_intro.m4a', 'talkAudio': 'sprechen_teil1_partner.m4a',
          },
        },
        {
          'teil': 2, 'kind': 'discussion', 'title': 'Diskussion', 'rubric': 'Diskutieren Sie.', 'headline': 'Homeoffice für alle?',
          'subheadline': 'Unterzeile', 'text': 'Text.', 'starts': 'partner', 'turnSec': 60, 'minTurns': 4, 'maxTurns': 6, 'maxSec': 330,
        },
        {'teil': 3, 'kind': 'planning', 'title': 'Gemeinsam etwas planen', 'task': 'Planen Sie ein Fest.', 'starts': 'candidate', 'turnSec': 60},
      ],
    };

void main() {
  test('telc content: seven topics, partner story, discussion text, planning task', () {
    final c = SprechenContent(telcJson());
    expect(c.telc, isTrue);
    expect(c.topics.length, 7);
    expect(c.topic('t2').title, 'Thema 2');
    expect(c.topic('t2').bullets, ['wann?', 'wo?']);
    expect(c.partner.topic.title, 'Thema 3');
    expect(c.partner.presentationAudio, 'sprechen_teil1_partner.m4a');
    expect(c.question, 'Homeoffice für alle?');
    expect(c.teil2Input['text'], 'Text.');
    expect(c.planningTask, 'Planen Sie ein Fest.');
    expect(c.prepSec, 1200);
  });

  test('telc exam in order: Kennenlernen, Teil 1 both ways, Diskussion (partner first), Planen (candidate first)', () async {
    final p = FakePorts();
    final f = SprechenFlow(
      content: SprechenContent(telcJson()),
      ports: p,
      transcript: const {},
      prepEndsAt: DateTime.now().add(const Duration(minutes: 20)),
      timeScale: 0.0001,
    );
    autoUser(f, () {});
    f.chooseTopic('t5');
    await f.ready();
    expect(f.phase, SprechenPhase.done);
    expect(p.log, [
      'start t5',
      'play start', 'rec k_a',
      'ai k_p', 'play stage:k_p', 'rec k_a2',
      'play t1A', 'rec e_a_talk',
      'play t1Questions', 'ai e_p_q1', 'play stage:e_p_q1', 'rec e_a_ans1',
      'ai e_p_q2', 'play stage:e_p_q2', 'rec e_a_ans2',
      'play t1B', 'play sprechen_teil1_partner.m4a', 'play t1AQuestions', 'rec e_a_q1',
      'ai e_p_ans1', 'play stage:e_p_ans1', 'rec e_a_q2',
      'ai e_p_ans2', 'play stage:e_p_ans2',
      'play t2', 'ai d_p1', 'play stage:d_p1', 'rec d_a1',
      'ai d_p2', 'play stage:d_p2', 'rec d_a2',
      'ai d_p3', 'play stage:d_p3', 'rec d_a3',
      'ai d_p4', 'play stage:d_p4', 'rec d_a4',
      'ai d_p5', 'play stage:d_p5',
      'play t3', 'rec pl_a1',
      'ai pl_p1', 'play stage:pl_p1', 'rec pl_a2',
      'ai pl_p2', 'play stage:pl_p2', 'rec pl_a3',
      'ai pl_p3', 'play stage:pl_p3', 'rec pl_a4',
      'ai pl_p4', 'play stage:pl_p4',
      'play end', 'submit',
    ]);
    expect(p.snippets, containsAll(['Vortrag Anfang', 'Diskussion']));
  });

  test('telc reload in the discussion: Kennenlernen and Teil 1 are not repeated', () async {
    final p = FakePorts()
      ..startTranscript = {
        'topic': 't1',
        'started_at': '2026-12-11T10:00:00Z',
        'turns': {
          for (final s in ['k_a', 'k_p', 'k_a2', 'e_a_talk', 'e_p_q1', 'e_a_ans1', 'e_p_q2', 'e_a_ans2', 'e_a_q1', 'e_p_ans1', 'e_a_q2', 'e_p_ans2', 'd_p1', 'd_a1'])
            s: {'who': s.contains('_p') ? 'P' : 'A', 'text': 'x', 'at': '2026-12-11T10:05:00Z'},
        },
      };
    final f = SprechenFlow(
      content: SprechenContent(telcJson()),
      ports: p,
      transcript: p.startTranscript,
      prepEndsAt: DateTime.now(),
      timeScale: 0.0001,
    );
    autoUser(f, () {});
    await f.resume();
    expect(f.phase, SprechenPhase.done);
    expect(p.log.first, 'ai d_p2');
    expect(p.log.contains('play start'), isFalse);
    expect(p.log.contains('play t2'), isFalse);
  });
}
