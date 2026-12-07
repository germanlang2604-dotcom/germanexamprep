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
    'parts': [
      {
        'teil': 1, 'kind': 'listen_rf_mc', 'situation': '', 'task': 'Sie hören fünf kurze Texte.', 'plays': 1,
        'audio': 'horen_teil1.m4a',
        'texts': [
          for (var n = 1; n <= 5; n++)
            {
              'id': '$n',
              'items': [
                {'id': '${2 * n - 1}', 'kind': 'rf', 'statement': 'Aussage $n'},
                mc('${2 * n}'),
              ],
            },
        ],
      },
      {
        'teil': 2, 'kind': 'listen_mc', 'situation': 'Radio.', 'task': 'Zweimal.', 'plays': 2,
        'audio': 'horen_teil2.m4a', 'items': [for (var i = 11; i <= 16; i++) mc('$i')],
      },
      {
        'teil': 3, 'kind': 'listen_who', 'situation': 'Gespräch.', 'task': 'Wer sagt was?', 'plays': 1,
        'audio': 'horen_teil3.m4a',
        'speakers': [
          {'key': 'a', 'name': 'Moderator', 'role': '', 'image': 'horen_teil3_imagea.jpg'},
          {'key': 'b', 'name': 'Frau B', 'role': 'Musikerin', 'image': 'horen_teil3_imageb.jpg'},
          {'key': 'c', 'name': 'Herr C', 'role': 'Berater', 'image': 'horen_teil3_imagec.jpg'},
        ],
        'items': [for (var i = 17; i <= 22; i++) {'id': '$i', 'kind': 'who', 'statement': 'Er/Sie $i'}],
      },
      {
        'teil': 4, 'kind': 'listen_mc', 'situation': 'Vortrag.', 'task': 'Zweimal.', 'plays': 2,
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
      expect(content.parts.map((p) => p.audio), ['horen_teil1.m4a', 'horen_teil2.m4a', 'horen_teil3.m4a', 'horen_teil4.m4a']);
      expect(content.parts.map((p) => p.plays), [1, 2, 1, 2]);
      expect(content.parts[1].instructions, 'Radio. Zweimal.');
      expect(content.parts[0].instructions, 'Sie hören fünf kurze Texte.');
      expect(content.parts[2].speakers.map((s) => s.name), ['Moderator', 'Frau B', 'Herr C']);
      expect(content.parts[2].speakers.map((s) => s.optionLabel), ['Moderator', 'Frau B (Musikerin)', 'Herr C (Berater)']);
      expect(content.partOf('17').teil, 3);
      expect(content.mediaUrl('horen_teil2.m4a'), 'https://media.example/audios/goethe/b2/RANDOM/horen_teil2.m4a');
      expect(content.parts[0].range, '1–10');
    });
  });

  group('flow', () {
    late List<String> plays;
    late List<int> teile;
    late Set<String> missing;
    late bool done;

    HoerenFlow make({bool tester = false, Set<String> block = const {}}) {
      plays = [];
      teile = [];
      done = false;
      return HoerenFlow(
        content: content,
        timeScale: 0.0005,
        canSkipMissing: tester,
        load: (url) async {
          final file = url.split('/').last;
          if (missing.contains(file)) return null;
          return FakeTrack(url, plays, blockFirst: block.contains(file));
        },
        onTeilStart: (t) async => teile.add(t),
        onDone: () async => done = true,
      );
    }

    setUp(() => missing = {});

    test('one recording per Teil, played once; next Teil when it ends; check time, submit', () async {
      final f = make();
      await f.run();
      expect(done, isTrue);
      expect(teile, [1, 2, 3, 4]);
      expect(f.log, ['T1 load', 'T1 play', 'T2 load', 'T2 play', 'T3 load', 'T3 play', 'T4 load', 'T4 play', 'check 60', 'done']);
      // No signal, reading time or second playback from the app: all inside the files.
      expect(plays, ['horen_teil1.m4a', 'horen_teil2.m4a', 'horen_teil3.m4a', 'horen_teil4.m4a']);
      expect(f.phase, HoerenPhase.done);
    });

    test('a reload starts again at the beginning of the saved Teil', () async {
      final f = make();
      await f.run(fromTeil: 3);
      expect(teile, [3, 4]);
      expect(f.log.first, 'T3 load');
      expect(plays, ['horen_teil3.m4a', 'horen_teil4.m4a']);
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
      expect(plays.where((p) => p == 'horen_teil2.m4a').length, 1);
    });

    test('testers may skip a missing recording; the tasks stay open until they continue', () async {
      missing = {'horen_teil3.m4a'};
      final f = make(tester: true);
      final run = f.run(fromTeil: 3);
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.phase, HoerenPhase.missing);
      f.skipMissing();
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.phase, HoerenPhase.skipped);
      expect(f.teil, 3);
      f.continueWithoutAudio();
      await run;
      expect(done, isTrue);
      expect(plays, ['horen_teil4.m4a']);
      expect(f.log, contains('T3 skipped'));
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
      expect(plays.where((p) => p == 'horen_teil4.m4a').length, 1);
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
      // Jump straight to the check time: a module with Teil 4 only.
      final c2 = HoerenContent({...fixture(), 'parts': [(fixture()['parts'] as List)[3] as Map<String, dynamic>]});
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
