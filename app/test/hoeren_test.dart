import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/hoeren_content.dart';
import 'package:gep_app/exams/hoeren_flow.dart';

/// Made-up Hören content in the converter's shape (no real exam content).
Map<String, dynamic> fixture() {
  Map<String, dynamic> mc(String id) => {
        'id': id,
        'kind': 'mc',
        'stem': 'Frage $id',
        'options': [
          {'key': 'a', 'text': 'A'},
          {'key': 'b', 'text': 'B'},
          {'key': 'c', 'text': 'C'},
        ],
      };
  return {
    'type': 'hoeren',
    'exam': 1,
    'itemCount': 30,
    'checkSec': 60,
    'mediaBase': 'https://media.example/audios/',
    'mediaPath': 'goethe/b2/RANDOM/',
    'commonPath': 'goethe/b2/common/',
    'signal': 'signal.m4a',
    'parts': [
      {
        'teil': 1, 'kind': 'listen_rf_mc', 'situation': '', 'task': 'Sie hören fünf kurze Texte.',
        'readSec': 15, 'plays': 1, 'betweenSec': 0,
        'texts': [
          for (var n = 1; n <= 5; n++)
            {
              'id': '$n',
              'audio': 'horen_teil1_text$n.m4a',
              'items': [
                {'id': '${2 * n - 1}', 'kind': 'rf', 'statement': 'Aussage $n'},
                mc('${2 * n}'),
              ],
            },
        ],
      },
      {
        'teil': 2, 'kind': 'listen_mc', 'situation': 'Radio.', 'task': 'Zweimal.', 'readSec': 90, 'plays': 2, 'betweenSec': 15,
        'audio': 'horen_teil2.m4a', 'items': [for (var i = 11; i <= 16; i++) mc('$i')],
      },
      {
        'teil': 3, 'kind': 'listen_who', 'situation': 'Gespräch.', 'task': 'Wer sagt was?', 'readSec': 60, 'plays': 1, 'betweenSec': 0,
        'audio': 'horen_teil3.m4a',
        'speakers': [
          {'key': 'a', 'name': 'Moderator', 'role': '', 'image': 'horen_teil3_imagea.jpg'},
          {'key': 'b', 'name': 'Frau B', 'role': 'Musikerin', 'image': 'horen_teil3_imageb.jpg'},
          {'key': 'c', 'name': 'Herr C', 'role': 'Berater', 'image': 'horen_teil3_imagec.jpg'},
        ],
        'items': [for (var i = 17; i <= 22; i++) {'id': '$i', 'kind': 'who', 'statement': 'Er/Sie $i'}],
      },
      {
        'teil': 4, 'kind': 'listen_mc', 'situation': 'Vortrag.', 'task': 'Zweimal.', 'readSec': 90, 'plays': 2, 'betweenSec': 20,
        'audio': 'horen_teil4.m4a', 'items': [for (var i = 23; i <= 30; i++) mc('$i')],
      },
    ],
  };
}

class FakeTrack implements AudioTrack {
  FakeTrack(this.url, this.plays, {this.blockFirst = false});
  final String url;
  final List<String> plays;
  bool blockFirst;
  @override
  Duration get duration => const Duration(milliseconds: 5);
  @override
  Duration get position => Duration.zero;
  @override
  set volume(double v) {}
  @override
  Future<void> play() async {
    if (blockFirst) {
      blockFirst = false;
      throw const AudioBlocked();
    }
    plays.add(url.split('/').last);
    await Future<void>.delayed(const Duration(milliseconds: 2));
  }

  @override
  void dispose() {}
}

void main() {
  final content = HoerenContent(fixture());

  group('content', () {
    test('parts, items, audio files and instructions', () {
      expect(content.parts.map((p) => p.itemIds.length), [10, 6, 6, 8]);
      expect(content.parts[0].audioFiles.length, 5);
      expect(content.parts[0].audioFiles.first, 'horen_teil1_text1.m4a');
      expect(content.parts[1].audioFiles, ['horen_teil2.m4a']);
      expect(content.parts[1].instructions, 'Radio. Zweimal.');
      expect(content.parts[0].instructions, 'Sie hören fünf kurze Texte.');
      expect(content.parts[2].speakers.map((s) => s.name), ['Moderator', 'Frau B', 'Herr C']);
      expect(content.partOf('17').teil, 3);
      expect(content.mediaUrl('horen_teil2.m4a'), 'https://media.example/audios/goethe/b2/RANDOM/horen_teil2.m4a');
      expect(content.signalUrl, 'https://media.example/audios/goethe/b2/common/signal.m4a');
      expect(content.parts[0].range, '1–10');
    });
  });

  group('flow', () {
    late List<String> plays;
    late List<int> teile;
    late Set<String> missing;
    late bool done;

    HoerenFlow make({bool tester = false, bool signal = true, Set<String> block = const {}}) {
      plays = [];
      teile = [];
      done = false;
      return HoerenFlow(
        content: content,
        timeScale: 0.0005,
        canSkipMissing: tester,
        load: (url) async {
          final file = url.split('/').last;
          if (missing.contains(file) || (!signal && file == 'signal.m4a')) return null;
          return FakeTrack(url, plays, blockFirst: block.contains(file));
        },
        onTeilStart: (t) async => teile.add(t),
        onDone: () async => done = true,
      );
    }

    setUp(() => missing = {});

    test('official order: reading time, signal, recordings, pauses, check time, submit', () async {
      final f = make();
      await f.run();
      expect(done, isTrue);
      expect(teile, [1, 2, 3, 4]);
      expect(f.log, [
        'T1 load',
        for (var n = 1; n <= 5; n++) ...['T1 text $n read 15', 'T1 text $n play 1/1'],
        'T2 load', 'T2 read 90', 'T2 play 1/2', 'T2 pause 15', 'T2 play 2/2',
        'T3 load', 'T3 read 60', 'T3 play 1/1',
        'T4 load', 'T4 read 90', 'T4 play 1/2', 'T4 pause 20', 'T4 play 2/2',
        'check 60', 'done',
      ]);
      // A signal before every recording block (after each reading time), not before a repeat.
      expect(plays, [
        for (var n = 1; n <= 5; n++) ...['signal.m4a', 'horen_teil1_text$n.m4a'],
        'signal.m4a', 'horen_teil2.m4a', 'horen_teil2.m4a',
        'signal.m4a', 'horen_teil3.m4a',
        'signal.m4a', 'horen_teil4.m4a', 'horen_teil4.m4a',
      ]);
      expect(f.phase, HoerenPhase.done);
    });

    test('without a signal file the flow goes on silently', () async {
      final f = make(signal: false);
      await f.run(fromTeil: 4);
      expect(plays, ['horen_teil4.m4a', 'horen_teil4.m4a']);
      expect(done, isTrue);
    });

    test('a reload starts again at the beginning of the saved Teil', () async {
      final f = make();
      await f.run(fromTeil: 3);
      expect(teile, [3, 4]);
      expect(f.log.first, 'T3 load');
      expect(f.log, contains('T3 read 60'));
    });

    test('missing recording: waits; users can retry, nothing plays meanwhile', () async {
      missing = {'horen_teil2.m4a'};
      final f = make();
      final run = f.run(fromTeil: 2);
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.phase, HoerenPhase.missing);
      expect(f.missingFiles, ['horen_teil2.m4a']);
      f.skipMissing(); // not a tester: ignored
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.phase, HoerenPhase.missing);
      expect(plays, isEmpty);
      missing = {};
      f.retry();
      await run;
      expect(done, isTrue);
      expect(plays.where((p) => p == 'horen_teil2.m4a').length, 2);
    });

    test('testers may skip a missing recording', () async {
      missing = {'horen_teil3.m4a'};
      final f = make(tester: true);
      final run = f.run(fromTeil: 3);
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.phase, HoerenPhase.missing);
      f.skipMissing();
      await run;
      expect(done, isTrue);
      expect(plays.contains('horen_teil3.m4a'), isFalse);
      expect(f.log, contains('T3 read 60'));
    });

    test('blocked audio waits for a tap, then plays', () async {
      final f = make(block: {'horen_teil4.m4a'});
      final run = f.run(fromTeil: 4);
      for (var i = 0; i < 100 && f.phase != HoerenPhase.blocked; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 5));
      }
      expect(f.phase, HoerenPhase.blocked);
      f.resumeAudio();
      await run;
      expect(plays.where((p) => p == 'horen_teil4.m4a').length, 2);
    });

    test('check time can be ended early; closing the page stops everything', () async {
      final f = HoerenFlow(
        content: content,
        timeScale: 1, // real seconds: the check time would take a minute
        load: (url) async => FakeTrack(url, []),
        onTeilStart: (_) async {},
        onDone: () async => done = true,
      );
      done = false;
      // Jump straight to the check time by running past Teil 4 with no reading time.
      final c2 = HoerenContent({...fixture(), 'parts': [
        {...(fixture()['parts'] as List)[3] as Map<String, dynamic>, 'readSec': 0, 'betweenSec': 0, 'plays': 1},
      ]});
      final g = HoerenFlow(content: c2, timeScale: 1, load: (url) async => FakeTrack(url, []), onTeilStart: (_) async {},
          onDone: () async => done = true);
      final run = g.run();
      for (var i = 0; i < 100 && g.phase != HoerenPhase.check; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 5));
      }
      expect(g.phase, HoerenPhase.check);
      g.finishNow();
      await run;
      expect(done, isTrue);

      final stopped = f.run();
      await Future<void>.delayed(const Duration(milliseconds: 20));
      f.dispose();
      await stopped.timeout(const Duration(seconds: 2));
    });
  });
}
