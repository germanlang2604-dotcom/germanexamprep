// The browser side of the Sprechen exam ([SprechenPorts]): microphone and
// recordings (window.gepRec in web/sprechen_recorder.js), playback, and the
// Edge Functions web-partner, web-transcribe, web-tts and web-submit.
//
// Voices: a pre-voiced file from the media folder when it exists, otherwise
// web-tts voices the same text on the server (looked up there; the app
// never sends text to voice). The partner's live turns always come from
// web-tts. Recordings stay in memory only until they are transcribed; the
// three Aussprache snippets until the exam is handed in.
import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';

import 'exam_repository.dart';
import 'hoeren_flow.dart' show AudioBlocked, AudioTrack;
import 'sprechen_content.dart';
import 'sprechen_flow.dart';
import 'web_audio.dart';

@JS('gepRec')
external _GepRec? get _gepRec;

extension type _GepRec._(JSObject _) implements JSObject {
  external JSPromise<JSBoolean> ensureMic();
  external JSPromise<JSBoolean> start();
  external JSPromise<_StopResult?> stop();
  external JSNumber level();
  external JSPromise<_UploadResult> upload(JSString url, JSAny headers, JSAny fields);
  external void discard();
  external JSPromise<JSBoolean> playLast();
  external JSPromise<JSString> snippet(JSNumber start, JSNumber len);
  external void release();
}

extension type _StopResult._(JSObject _) implements JSObject {
  external JSNumber get sec;
  external JSNumber get pauses;
  external JSNumber get peak;
}

extension type _UploadResult._(JSObject _) implements JSObject {
  external JSNumber get status;
  external JSString get text;
}

/// Microphone only (preparation: the 5-second test).
class WebMic {
  static bool get available => _gepRec != null;
  static Future<bool> ensure() async => (await _gepRec?.ensureMic().toDart)?.toDart ?? false;
  static double level() => _gepRec?.level().toDartDouble ?? 0;
  static Future<bool> start() async => (await _gepRec?.start().toDart)?.toDart ?? false;

  /// Stops and returns the loudest level heard (0 when nothing was recorded).
  static Future<double> stop() async {
    final r = await _gepRec?.stop().toDart;
    return r?.peak.toDartDouble ?? 0;
  }

  static Future<void> playLast() async => _gepRec?.playLast().toDart;
  static void discard() => _gepRec?.discard();
  static void release() => _gepRec?.release();
}

class WebSprechenPorts implements SprechenPorts {
  WebSprechenPorts({required this.repo, required this.content, required this.attemptId});

  final ExamRepository repo;
  final SprechenContent content;
  final String attemptId;

  /// Aussprache snippets by label (base64 WAV), sent with the hand-in.
  final Map<String, String> snippets = {};
  final Map<String, Future<AudioTrack?>> _cache = {};
  AudioTrack? _current;

  @override
  Future<bool> ensureMic() => WebMic.ensure();

  @override
  Future<Map<String, dynamic>> start(String topic) async {
    try {
      final r = await repo.invoke('web-partner', {'attempt_id': attemptId, 'action': 'start', 'topic': topic});
      _prefetch();
      return Map<String, dynamic>.from((r['transcript'] as Map?) ?? const {});
    } on SubmitException catch (e) {
      if (e.quotaExceeded) throw QuotaExceeded(e.limit, resetsAt: e.resetsAt);
      rethrow;
    }
  }

  /// Loads the fixed lines and files in the background (two at a time).
  void _prefetch() {
    final ids = <(String, String?)>[
      for (final k in ['begruessung', 'vorstellung_partner', 'aufwaermen']) ('line:$k', k),
      ('asset:${content.partner.introAudio}', null),
      for (final k in ['teil1_start', 'danke_vortrag', 'nicht_verstanden']) ('line:$k', k),
      ('asset:${content.partner.presentationAudio}', null),
      for (final k in ['partner_vortrag', 'frage_an_partner', 'danke_teil1', 'teil2_start']) ('line:$k', k),
      ('asset:${content.questionAudio}', null),
      for (final k in ['noch_30', 'zum_schluss', 'ende']) ('line:$k', k),
    ];
    var next = 0;
    Future<void> worker() async {
      while (next < ids.length) {
        final (id, _) = ids[next++];
        try {
          await _source(id);
        } catch (_) {}
      }
    }

    unawaited(worker());
    unawaited(worker());
  }

  String get _tts => '${repo.functionsBase}/web-tts';

  /// The audio for an id (`line:KEY`, `asset:FILE`), loaded once:
  /// the file if it exists, otherwise voiced by web-tts.
  Future<AudioTrack?> _source(String id) => _cache.putIfAbsent(id, () async {
        final isLine = id.startsWith('line:');
        final name = id.substring(isLine ? 5 : 6);
        final url = isLine ? content.lineUrl(content.lines[name]!) : content.mediaUrl(name);
        AudioTrack? t;
        if (url != null) {
          try {
            t = await loadWebAudio(url);
          } catch (_) {}
        }
        t ??= await loadPostedAudio(
            _tts, repo.authHeaders, jsonEncode({'attempt_id': attemptId, if (isLine) 'line': name else 'asset': name}));
        return t;
      }).catchError((Object e) {
        _cache.remove(id); // try again next time
        throw e;
      });

  /// Bumped by [stopPlayback]: a track that finishes loading afterwards is
  /// not played.
  int _playGen = 0;
  String? _currentId;

  @override
  Future<void> play(Utterance u) async {
    final gen = _playGen;
    AudioTrack? t;
    String? id;
    if (u.stage != null) {
      t = await loadPostedAudio(_tts, repo.authHeaders, jsonEncode({'attempt_id': attemptId, 'stage': u.stage}));
    } else {
      id = u.key != null ? 'line:${u.key}' : 'asset:${u.asset}';
      t = await _source(id);
    }
    if (t == null) throw StateError('no audio');
    final cached = id != null;
    if (gen != _playGen) {
      if (!cached) t.dispose();
      return; // stopped while loading
    }
    _current = t;
    _currentId = id;
    try {
      await t.play();
    } on AudioBlocked {
      throw const PlaybackBlocked();
    } finally {
      if (_current == t) _current = null;
      // Cached tracks are kept for a repeat ("nicht verstanden" can come twice).
      if (!cached) t.dispose();
    }
  }

  @override
  void stopPlayback() {
    _playGen++;
    _current?.dispose();
    // A stopped cached track cannot be played again: load it anew next time.
    if (_currentId != null) _cache.remove(_currentId);
    _current = null;
    _currentId = null;
  }

  @override
  Future<bool> startRecording() => WebMic.start();

  @override
  Future<Recording?> stopRecording() async {
    final r = await _gepRec?.stop().toDart;
    if (r == null) return null;
    return Recording(sec: r.sec.toDartDouble, pauses: r.pauses.toDartInt);
  }

  @override
  Future<void> snippet(String label, double start, double len) async {
    final b64 = (await _gepRec?.snippet(start.toJS, len.toJS).toDart)?.toDart ?? '';
    if (b64.length > 1000) snippets[label] = b64;
  }

  @override
  Future<String> transcribe(String stage, {required bool finalTry}) async {
    final rec = _gepRec;
    if (rec == null) throw StateError('no recorder');
    final r = await rec
        .upload('${repo.functionsBase}/web-transcribe'.toJS, repo.authHeaders.jsify()!,
            {'attempt_id': attemptId, 'stage': stage, if (finalTry) 'final': '1'}.jsify()!)
        .toDart;
    final status = r.status.toDartInt;
    if (status != 200) throw StateError('transcribe $status');
    final body = jsonDecode(r.text.toDart) as Map;
    return (body['text'] as String?) ?? '';
  }

  @override
  void discardRecording() => _gepRec?.discard();

  @override
  Future<PartnerReply> partner(String stage, {bool fallback = false}) async {
    final r = await repo.invoke('web-partner', {'attempt_id': attemptId, 'stage': stage, if (fallback) 'fallback': true});
    return PartnerReply(r['say'] as String? ?? '', endsWithQuestion: r['endsWithQuestion'] == true, fallback: r['fallback'] == true);
  }

  @override
  Future<void> submit() async {
    try {
      await repo.invoke('web-submit', {
        'attempt_id': attemptId,
        'snippets': [for (final e in snippets.entries) {'label': e.key, 'wav': e.value}],
      });
    } on SubmitException catch (e) {
      if (!e.alreadySubmitted) rethrow;
    }
    snippets.clear();
  }

  void dispose() {
    stopPlayback();
    for (final f in _cache.values) {
      unawaited(f.then((t) => t?.dispose(), onError: (Object _) {}));
    }
    _cache.clear();
    WebMic.release();
  }
}
