import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/sprechen_content.dart';
import 'package:gep_app/exams/sprechen_flow.dart';

Map<String, dynamic> contentJson() => {
      'type': 'sprechen',
      'prepSec': 900,
      'mediaBase': 'https://media.example/',
      'mediaPath': 'goethe/b2/x/',
      'commonPath': 'goethe/b2/common/',
      'pruefer': {
        'voice': 'marin',
        'lines': {
          for (final k in [
            'begruessung', 'vorstellung_partner', 'aufwaermen', 'teil1_start', 'noch_30', 'danke_vortrag', 'partner_vortrag',
            'frage_an_partner', 'danke_teil1', 'teil2_start', 'was_meinen_sie', 'zum_schluss', 'ende', 'nicht_verstanden',
          ])
            k: {'file': 'pruefer_$k.m4a', 'text': 'Satz $k.', 'shared': k != 'vorstellung_partner'},
        },
      },
      'parts': [
        {
          'teil': 1, 'talkSec': 240, 'questionSec': 60,
          'topics': [
            {'key': '1', 'title': 'Mobilität', 'bullets': ['a', 'b', 'c']},
            {'key': '2', 'title': 'Wohnen', 'bullets': ['d', 'e', 'f']},
          ],
          'partner': {
            'name': 'Lena', 'voice': 'shimmer', 'female': true, 'intro': 'Hallo, ich heiße Lena.',
            'introAudio': 'sprechen_partner_intro.m4a', 'presentationAudio': 'sprechen_teil1_partner.m4a',
            'topic': {'title': 'Sprachen', 'bullets': ['x', 'y', 'z']},
          },
        },
        {
          'teil': 2, 'turnSec': 60, 'closeSec': 45, 'minTurns': 4, 'maxTurns': 6, 'maxSec': 255,
          'question': 'Sollen Museen kostenlos sein?', 'stichpunkte': ['A?', 'B?', 'C?', 'D?'],
          'questionAudio': 'sprechen_teil2_frage.m4a',
          'images': [{'file': 'sprechen_teil2_image1.jpg', 'alt': ''}],
        },
      ],
    };

class FakePorts implements SprechenPorts {
  final log = <String>[];
  final transcribeTexts = <String, List<String>>{};
  bool quota = false;
  bool partnerSlow = false;
  Set<String> failPlay = {};
  Set<String> blockOnce = {};
  Map<String, dynamic> startTranscript = {'topic': '1', 'turns': {}};
  final snippets = <String>[];

  @override
  Future<bool> ensureMic() async => true;
  @override
  Future<Map<String, dynamic>> start(String topic) async {
    if (quota) throw const QuotaExceeded(3);
    log.add('start $topic');
    return {...startTranscript, 'topic': topic};
  }

  @override
  Future<void> play(Utterance u) async {
    final id = u.key ?? u.asset ?? 'stage:${u.stage}';
    if (blockOnce.remove(id)) {
      log.add('blocked $id');
      throw const PlaybackBlocked();
    }
    log.add('play $id');
    if (failPlay.contains(id)) throw StateError('no audio');
    await Future<void>.delayed(Duration.zero);
  }

  @override
  void stopPlayback() {}
  @override
  Future<bool> startRecording() async => true;
  @override
  Future<Recording?> stopRecording() async => const Recording(sec: 30, pauses: 1);
  @override
  Future<void> snippet(String label, double start, double len) async => snippets.add(label);
  @override
  Future<String> transcribe(String stage, {required bool finalTry}) async {
    log.add('rec $stage${finalTry ? ' final' : ''}');
    final list = transcribeTexts[stage];
    if (list != null && list.isNotEmpty) return list.removeAt(0);
    return 'Antwort $stage';
  }

  @override
  void discardRecording() {}
  @override
  Future<PartnerReply> partner(String stage, {bool fallback = false}) async {
    log.add('ai $stage${fallback ? ' fallback' : ''}');
    if (partnerSlow && !fallback && stage == 't1_p_frage') await Future<void>.delayed(const Duration(seconds: 12));
    return PartnerReply('Antwort von $stage?', endsWithQuestion: true, fallback: fallback);
  }

  int submits = 0;
  @override
  Future<void> submit() async {
    submits++;
    log.add('submit');
  }
}

/// Presses "Sprechen" and "Stopp" whenever it is the user's turn; advances
/// the fake clock by [perTurn] for every Teil 2 turn.
void autoUser(SprechenFlow f, void Function() onTurn) {
  var busy = false;
  f.addListener(() {
    if (f.phase == SprechenPhase.userTurn && !busy) {
      busy = true;
      onTurn();
      scheduleMicrotask(() async {
        await f.pressMic();
        await Future<void>.delayed(Duration.zero);
        await f.pressMic();
        busy = false;
      });
    }
  });
}

void main() {
  late SprechenContent content;
  setUp(() => content = SprechenContent(contentJson()));

  SprechenFlow make(FakePorts p, {Map<String, dynamic>? transcript, DateTime Function()? now}) => SprechenFlow(
        content: content,
        ports: p,
        transcript: transcript ?? const {},
        prepEndsAt: DateTime.now().add(const Duration(minutes: 15)),
        now: now,
        timeScale: 0.0001,
      );

  test('content: lines, partner, Teil 2, media urls', () {
    expect(content.lines.length, 14);
    expect(content.lineUrl(content.lines['begruessung']!), 'https://media.example/goethe/b2/common/pruefer_begruessung.m4a');
    expect(content.lineUrl(content.lines['vorstellung_partner']!), 'https://media.example/goethe/b2/x/pruefer_vorstellung_partner.m4a');
    expect(content.partner.ihr, 'Ihre Partnerin');
    expect(content.topic('2').title, 'Wohnen');
    expect(content.maxSec, 255);
  });

  test('whole exam in order; Teil 2 closes after 4 user turns once 4:15 have passed', () async {
    final p = FakePorts();
    var clock = DateTime(2026, 12, 5, 10);
    final f = make(p, now: () => clock);
    autoUser(f, () {
      if (f.stage?.startsWith('t2_a') == true) clock = clock.add(const Duration(seconds: 70));
    });
    expect(f.phase, SprechenPhase.prep);
    await f.ready();
    expect(f.phase, SprechenPhase.prep, reason: 'no topic yet');
    f.chooseTopic('2');
    await f.ready();
    expect(f.phase, SprechenPhase.done);
    expect(p.log, [
      'start 2',
      'play begruessung', 'play vorstellung_partner', 'play aufwaermen', 'rec intro_a',
      'play sprechen_partner_intro.m4a', 'play teil1_start', 'rec t1_vortrag',
      'play danke_vortrag', 'ai t1_p_frage', 'play stage:t1_p_frage', 'rec t1_p_frage_a',
      'ai t1_pr_frage', 'play stage:t1_pr_frage', 'rec t1_pr_frage_a',
      'play partner_vortrag', 'play sprechen_teil1_partner.m4a', 'play frage_an_partner', 'rec t1_a_frage',
      'ai t1_p_antwort', 'play stage:t1_p_antwort', 'play danke_teil1',
      'play teil2_start', 'play sprechen_teil2_frage.m4a', 'rec t2_a1',
      'ai t2_p1', 'play stage:t2_p1', 'rec t2_a2',
      'ai t2_p2', 'play stage:t2_p2', 'rec t2_a3',
      'ai t2_p3', 'play stage:t2_p3', 'rec t2_a4',
      'play zum_schluss', 'rec t2_schluss_a',
      'ai t2_schluss_p', 'play stage:t2_schluss_p', 'play ende', 'submit',
    ]);
    expect(p.snippets, ['Vortrag Anfang', 'Diskussion'], reason: 'Vortrag under 45 s: no middle snippet');
  });

  test('short turns: the discussion goes on until 6 user turns', () async {
    final p = FakePorts();
    final f = make(p, now: () => DateTime(2026, 12, 5, 10));
    autoUser(f, () {});
    f.chooseTopic('1');
    await f.ready();
    expect(p.log.where((l) => l.startsWith('rec t2_a')).length, 6);
    expect(p.log.contains('ai t2_p5'), isTrue);
    expect(p.log.contains('ai t2_p6'), isFalse);
  });

  test('reload: finished turns kept, the interrupted stage starts again with its question', () async {
    final p = FakePorts();
    final f = make(p, transcript: {
      'topic': '1', 'started_at': '2026-12-05T10:00:00Z',
      'turns': {
        'intro_a': {'who': 'A', 'text': 'x'}, 't1_vortrag': {'who': 'A', 'text': 'x'},
        't1_p_frage': {'who': 'P', 'text': 'Warum?'},
      },
    });
    expect(f.phase, SprechenPhase.resume);
    autoUser(f, () {});
    await f.resume();
    expect(p.log.take(3).toList(), ['ai t1_p_frage', 'play stage:t1_p_frage', 'rec t1_p_frage_a']);
    expect(p.log.contains('play begruessung'), isFalse);
    expect(p.log.contains('play danke_vortrag'), isFalse);
    expect(f.phase, SprechenPhase.done);
  });

  test('nothing understood: Prüferin asks once to repeat; the second empty turn is kept', () async {
    final p = FakePorts()..transcribeTexts['intro_a'] = ['', ''];
    final f = make(p);
    autoUser(f, () {});
    f.chooseTopic('1');
    await f.ready();
    final i = p.log.indexOf('rec intro_a');
    expect(p.log.sublist(i, i + 3), ['rec intro_a', 'play nicht_verstanden', 'rec intro_a final']);
    expect(f.turns['intro_a']!['text'], '');
    expect(p.log.where((l) => l == 'play nicht_verstanden').length, 1);
  });

  test('partner too slow (10 s): the fallback sentence is used', () async {
    final p = FakePorts()..partnerSlow = true;
    final f = make(p);
    autoUser(f, () {});
    f.chooseTopic('1');
    await f.ready();
    expect(p.log, containsAllInOrder(['ai t1_p_frage', 'ai t1_p_frage fallback', 'play stage:t1_p_frage', 'rec t1_p_frage_a']));
    expect(f.phase, SprechenPhase.done);
  }, timeout: const Timeout(Duration(seconds: 30)));

  test('no audio: the text is shown as a subtitle and the exam goes on; a blocked browser waits for a tap', () async {
    final p = FakePorts()
      ..failPlay = {'begruessung'}
      ..blockOnce = {'vorstellung_partner'};
    final f = make(p);
    String? seen;
    f.addListener(() {
      if (f.subtitle != null) seen = f.subtitle;
      if (f.phase == SprechenPhase.blocked) scheduleMicrotask(f.unblock);
    });
    autoUser(f, () {});
    f.chooseTopic('1');
    await f.ready();
    expect(seen, 'Satz begruessung.');
    expect(p.log, containsAllInOrder(['blocked vorstellung_partner', 'play vorstellung_partner']));
    expect(f.phase, SprechenPhase.done);
  });

  test('quota used up: no exam, the limit is shown', () async {
    final p = FakePorts()..quota = true;
    final f = make(p);
    f.chooseTopic('1');
    await f.ready();
    expect(f.phase, SprechenPhase.quota);
    expect(f.quotaLimit, 3);
  });

  test('preparation over: starts by itself with the first topic', () async {
    final p = FakePorts();
    final f = SprechenFlow(
      content: content, ports: p, transcript: const {}, prepEndsAt: DateTime.now().subtract(const Duration(seconds: 1)), timeScale: 0.0001);
    autoUser(f, () {});
    await Future<void>.delayed(const Duration(milliseconds: 600));
    expect(p.log.first, 'start 1');
    f.dispose();
  });

  test('Vortrag: stopping before 2:00 needs a confirmation', () async {
    final p = FakePorts();
    final f = SprechenFlow(content: content, ports: p, transcript: const {
      'topic': '1', 'started_at': 'x', 'turns': {'intro_a': {'who': 'A', 'text': 'x'}},
    }, prepEndsAt: DateTime.now(), timeScale: 1);
    final c = Completer<void>();
    f.addListener(() {
      if (f.phase == SprechenPhase.userTurn && f.stage == 't1_vortrag' && !c.isCompleted) c.complete();
    });
    unawaited(f.resume());
    await c.future;
    await f.pressMic();
    expect(f.stopNeedsConfirm, isTrue);
    f.dispose();
  });

  group('navigation as in the mobile app', () {
    test('"Teil 2 ›" during the Vortrag recording: discarded, Teil 2 starts at once; "Fertig ›" in Teil 2 hands in', () async {
      final p = FakePorts();
      final f = make(p, now: () => DateTime(2026, 12, 5, 10));
      var recordingVortrag = false;
      var inT2 = false;
      f.addListener(() {
        if (f.phase == SprechenPhase.userTurn && f.stage == 'intro_a') {
          scheduleMicrotask(() async {
            await f.pressMic();
            await f.pressMic();
          });
        }
        if (f.phase == SprechenPhase.userTurn && f.stage == 't1_vortrag' && !recordingVortrag) {
          recordingVortrag = true;
          scheduleMicrotask(() async {
            await f.pressMic(); // recording …
            expect(f.phase, SprechenPhase.recording);
            expect(f.canSkip, isTrue);
            await f.skipSection(); // "Teil 2 ›"
          });
        }
        if (f.phase == SprechenPhase.userTurn && f.stage == 't2_a1' && !inT2) {
          inT2 = true;
          scheduleMicrotask(() async {
            expect(f.section, 2);
            await f.skipSection(); // "Fertig ›"
          });
        }
      });
      f.chooseTopic('1');
      await f.ready();
      expect(f.phase, SprechenPhase.done);
      expect(p.log, [
        'start 1',
        'play begruessung', 'play vorstellung_partner', 'play aufwaermen', 'rec intro_a',
        'play sprechen_partner_intro.m4a', 'play teil1_start',
        // no 'rec t1_vortrag': the recording was discarded; the rest of Teil 1 is skipped
        'play teil2_start', 'play sprechen_teil2_frage.m4a',
        'submit',
      ]);
      expect(f.log, ['skip to Teil 2', 'skip to end']);
    });

    test('"Teil 2 ›" while the Prüferin speaks or the partner thinks', () async {
      final p = FakePorts()..partnerSlow = true;
      final f = make(p, transcript: {
        'topic': '1', 'started_at': '2026-12-05T10:00:00Z',
        'turns': {'intro_a': {'who': 'A', 'text': 'x'}, 't1_vortrag': {'who': 'A', 'text': 'x'}},
      });
      var skipped = false;
      f.addListener(() {
        if (f.phase == SprechenPhase.thinking && !skipped) {
          skipped = true;
          scheduleMicrotask(() => f.skipSection());
        }
        if (f.phase == SprechenPhase.userTurn && f.stage == 't2_a1') scheduleMicrotask(() => f.skipSection());
      });
      final run = f.resume();
      await run.timeout(const Duration(seconds: 5), onTimeout: () => fail('waited for the slow partner'));
      expect(p.log.contains('rec t1_p_frage_a'), isFalse);
      expect(p.log.where((l) => l == 'play teil2_start').length, 1);
      expect(p.submits, 1);
    });

    test('a reload in Teil 2 does not go back to Teil 1', () async {
      final p = FakePorts();
      final f = make(p, transcript: {
        'topic': '1', 'started_at': '2026-12-05T10:00:00Z',
        'turns': {'intro_a': {'who': 'A', 'text': 'x'}, 't2_a1': {'who': 'A', 'text': 'x', 'sec': 20, 'at': '2026-12-05T10:05:00Z'}},
      });
      f.addListener(() {
        if (f.phase == SprechenPhase.userTurn) scheduleMicrotask(() => f.skipSection());
      });
      await f.resume();
      expect(p.log.any((l) => l.contains('t1_')), isFalse);
      expect(p.log.first, 'ai t2_p1');
      expect(p.submits, 1);
    });
  });
}
