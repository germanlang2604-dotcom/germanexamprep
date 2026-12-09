import 'dart:async';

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
    'durationMinutes': 40,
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
  FakeTrack(this.url, this.plays, {this.blockFirst = false, this.length = const Duration(milliseconds: 2)});
  final String url;
  final List<String> plays;
  final Duration length;
  bool blockFirst;
  bool disposed = false;
  Completer<void>? _end;
  @override
  Duration get duration => length;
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
    final e = _end = Completer<void>();
    Timer(length, () {
      if (!e.isCompleted) e.complete();
    });
    await e.future;
  }

  @override
  void dispose() {
    disposed = true;
    final e = _end;
    if (e != null && !e.isCompleted) e.complete();
  }
}

void main() {
  mainC1Hoeren();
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

  group('flow (as in the mobile app)', () {
    late List<String> plays;
    late List<int> teile;
    late Set<String> missing;
    late List<FakeTrack> tracks;

    HoerenFlow make({Set<String> block = const {}, Duration length = const Duration(milliseconds: 2)}) {
      plays = [];
      teile = [];
      tracks = [];
      return HoerenFlow(
        content: content,
        load: (url) async {
          final file = url.split('/').last;
          if (missing.contains(file)) return null;
          final t = FakeTrack(url, plays, blockFirst: block.contains(file), length: length);
          tracks.add(t);
          return t;
        },
        onTeilStart: (t) async => teile.add(t),
      );
    }

    Future<void> until(HoerenFlow f, HoerenPhase p) async {
      for (var i = 0; i < 200 && f.phase != p; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 5));
      }
      expect(f.phase, p);
    }

    setUp(() => missing = {});

    test('a Teil\'s recording plays once; when it ends nothing happens (no automatic next Teil, no check time)', () async {
      final f = make();
      await f.start();
      expect(f.phase, HoerenPhase.ended);
      expect(f.teil, 1);
      expect(teile, [1]);
      expect(plays, ['horen_teil1.m4a']);
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(f.teil, 1, reason: 'stays in Teil 1 until FERTIG');
      expect(f.log, ['T1 load', 'T1 play', 'T1 end']);
    });

    test('FERTIG / NÄCHSTER TEIL while the recording plays: it stops, the next Teil\'s starts', () async {
      final f = make(length: const Duration(seconds: 30));
      unawaited(f.start());
      await until(f, HoerenPhase.playing);
      unawaited(f.next());
      await until(f, HoerenPhase.playing);
      expect(f.teil, 2);
      expect(tracks.first.disposed, isTrue, reason: 'Teil 1 recording stopped');
      expect(plays, ['horen_teil1.m4a', 'horen_teil2.m4a']);
      expect(teile, [1, 2]);
      // Quickly through all Teile.
      unawaited(f.next());
      await until(f, HoerenPhase.playing);
      unawaited(f.next());
      await until(f, HoerenPhase.playing);
      expect(f.teil, 4);
      expect(f.isLastTeil, isTrue);
      await f.next(); // no Teil 5
      expect(f.teil, 4);
      f.stop(); // MODUL BEENDEN
      expect(f.phase, HoerenPhase.done);
      expect(tracks.last.disposed, isTrue);
      expect(f.log.where((l) => l.endsWith(' end')), isEmpty, reason: 'no recording reached its end');
    });

    test('a reload starts again at the beginning of the saved Teil', () async {
      final f = make();
      await f.start(fromTeil: 3);
      expect(teile, [3]);
      expect(f.log.first, 'T3 load');
      expect(plays, ['horen_teil3.m4a']);
    });

    test('missing recording: retry; FERTIG still leads on', () async {
      missing = {'horen_teil2.m4a'};
      final f = make();
      await f.start(fromTeil: 2);
      expect(f.phase, HoerenPhase.missing);
      expect(f.missingFiles, ['horen_teil2.m4a']);
      expect(plays, isEmpty);
      missing = {};
      await f.retry();
      expect(f.phase, HoerenPhase.ended);
      expect(plays, ['horen_teil2.m4a']);
      missing = {'horen_teil3.m4a'};
      await f.next();
      expect(f.phase, HoerenPhase.missing);
      await f.next();
      expect(f.teil, 4);
      expect(plays, ['horen_teil2.m4a', 'horen_teil4.m4a']);
    });

    test('blocked audio waits for a tap, then plays; FERTIG also works while blocked', () async {
      final f = make(block: {'horen_teil3.m4a', 'horen_teil4.m4a'});
      final run = f.start(fromTeil: 3);
      await until(f, HoerenPhase.blocked);
      f.resumeAudio();
      await run;
      expect(plays, ['horen_teil3.m4a']);
      unawaited(f.next());
      await until(f, HoerenPhase.blocked);
      expect(f.teil, 4);
    });

    test('closing the page stops the recording', () async {
      final f = make(length: const Duration(seconds: 30));
      final run = f.start();
      await until(f, HoerenPhase.playing);
      f.dispose();
      await run.timeout(const Duration(seconds: 2));
      expect(tracks.single.disposed, isTrue);
    });
  });
}

// Goethe C1 in the shape of scripts/content/hoeren_c1.mjs (made up).
void mainC1Hoeren() {
  test('C1: example in Teil 1, three fixed options in Teil 2, Abschnitte in Teil 3', () {
    Map<String, dynamic> mc(int id, {int? section}) => {
          'id': '$id', 'kind': 'mc', 'stem': 'Frage $id', if (section != null) 'section': section,
          'options': [for (final k in ['a', 'b', 'c']) {'key': k, 'text': k}],
        };
    final c = HoerenContent({
      'durationMinutes': 45, 'mediaBase': 'https://m/', 'mediaPath': 'goethe/c1/X/',
      'parts': [
        {'teil': 1, 'kind': 'listen_who', 'situation': 'Podcast.', 'task': '', 'plays': 1, 'audio': 'horen_teil1.m4a',
          'speakers': [for (final k in ['a', 'b', 'c']) {'key': k, 'name': 'Film $k', 'role': ''}],
          'example': {'id': '0', 'statement': 'Beispiel', 'key': 'c'},
          'items': [for (var i = 1; i <= 6; i++) {'id': '$i', 'kind': 'who', 'statement': 'A$i'}]},
        {'teil': 2, 'kind': 'listen_mc', 'situation': 'Interview.', 'task': '', 'plays': 2, 'audio': 'horen_teil2.m4a',
          'items': [for (var i = 7; i <= 15; i++) {'id': '$i', 'kind': 'mc', 'stem': 'S$i',
            'options': [{'key': 'a', 'text': 'stimmt'}, {'key': 'b', 'text': 'stimmt nicht'}, {'key': 'c', 'text': 'dazu wird nichts gesagt'}]}]},
        {'teil': 3, 'kind': 'listen_mc', 'situation': 'Diskussion.', 'task': '', 'plays': 1, 'audio': 'horen_teil3.m4a',
          'items': [for (var i = 16; i <= 23; i++) mc(i, section: (i - 14) ~/ 2)]},
        {'teil': 4, 'kind': 'listen_mc', 'situation': 'Vortrag.', 'task': '', 'plays': 2, 'audio': 'horen_teil4.m4a',
          'items': [for (var i = 24; i <= 30; i++) mc(i)]},
      ],
    });
    expect(c.durationMinutes, 45);
    expect(c.parts.map((p) => p.range), ['1–6', '7–15', '16–23', '24–30']);
    expect(c.parts[0].example!.key, 'c');
    expect(c.parts[0].instructions, 'Podcast.');
    expect(c.parts[1].items.first.options.map((o) => o.text), ['stimmt', 'stimmt nicht', 'dazu wird nichts gesagt']);
    expect([for (final i in c.parts[2].items) i.section], [1, 1, 2, 2, 3, 3, 4, 4]);
    expect(c.parts[3].items.first.section, isNull);
    expect(c.mediaUrl('horen_teil3.m4a'), 'https://m/goethe/c1/X/horen_teil3.m4a');
  });
}
