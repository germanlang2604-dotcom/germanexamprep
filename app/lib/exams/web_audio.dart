import 'dart:async';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import 'hoeren_flow.dart';

/// Browser recordings for the Hören flow.
///
/// Every recording is downloaded completely before its Teil starts (fetch
/// into a blob; this needs CORS on the media host). If the browser refuses
/// the fetch, a hidden <audio preload="auto"> loads the file instead and the
/// Teil starts once the browser can play it through. A 404 (or a file the
/// browser cannot play) counts as missing.
///
/// All playback uses one shared <audio> element: browsers (Safari on iOS
/// above all) only let an element play after a tap, and [unlockWebAudio]
/// unlocks this one element once for the whole module.
Future<AudioTrack?> loadWebAudio(String url) async {
  try {
    final res = await web.window.fetch(url.toJS).toDart;
    if (res.status == 404 || res.status == 403) return null;
    if (!res.ok) throw StateError('HTTP ${res.status}');
    final blob = await res.blob().toDart;
    final objectUrl = web.URL.createObjectURL(blob);
    final probe = await _probe(objectUrl);
    if (probe == null) {
      web.URL.revokeObjectURL(objectUrl);
      return null;
    }
    return _WebTrack(objectUrl, probe, revoke: true);
  } catch (_) {
    final probe = await _probe(url);
    return probe == null ? null : _WebTrack(url, probe, revoke: false);
  }
}

/// Audio from a POST request (web-tts): null when the server has none for
/// it (404); throws on other errors (the caller shows the text instead).
Future<AudioTrack?> loadPostedAudio(String url, Map<String, String> headers, String jsonBody) async {
  final h = web.Headers();
  headers.forEach((k, v) => h.append(k, v));
  h.append('Content-Type', 'application/json');
  final res = await web.window
      .fetch(url.toJS, web.RequestInit(method: 'POST', headers: h, body: jsonBody.toJS))
      .toDart;
  if (res.status == 404) return null;
  if (!res.ok) throw StateError('HTTP ${res.status}');
  final blob = await res.blob().toDart;
  final objectUrl = web.URL.createObjectURL(blob);
  final probe = await _probe(objectUrl);
  if (probe == null) {
    web.URL.revokeObjectURL(objectUrl);
    throw StateError('not playable');
  }
  return _WebTrack(objectUrl, probe, revoke: true);
}

/// Loads [src] into a hidden element until it can play through; returns its
/// duration, or null when it cannot be played.
Future<Duration?> _probe(String src) async {
  final el = web.HTMLAudioElement()
    ..preload = 'auto'
    ..src = src;
  el.load();
  final done = Completer<Duration?>();
  final a = el.onCanPlayThrough.listen((_) {
    if (!done.isCompleted) done.complete(_dur(el.duration));
  });
  final b = el.onError.listen((_) {
    if (!done.isCompleted) done.complete(null);
  });
  try {
    return await done.future;
  } finally {
    await a.cancel();
    await b.cancel();
    el.removeAttribute('src');
    el.load();
  }
}

Duration _dur(double s) => s.isNaN || s.isInfinite ? Duration.zero : Duration(milliseconds: (s * 1000).round());

final web.HTMLAudioElement _player = web.HTMLAudioElement()..preload = 'auto';

// 0.05 s of silence (8 kHz, 8-bit WAV), to unlock the player on a tap.
const _silence = 'data:audio/wav;base64,'
    'UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA'
    'gICAgICAgICAgICA';

/// Call from a tap (start button): lets the shared player play later on.
void unlockWebAudio() {
  try {
    _player.src = _silence;
    _player.play().toDart.then((_) => _player.pause(), onError: (Object _) {});
  } catch (_) {}
}

class _WebTrack implements AudioTrack {
  _WebTrack(this._src, this._duration, {required this.revoke});

  final String _src;
  final Duration? _duration;
  final bool revoke;
  bool _active = false;

  /// Completes [play] early when the track is disposed (stopped).
  Completer<void>? _ended;

  @override
  Duration get duration {
    final d = _active ? _dur(_player.duration) : Duration.zero;
    return d == Duration.zero ? (_duration ?? Duration.zero) : d;
  }

  @override
  Duration get position => _active ? Duration(milliseconds: (_player.currentTime * 1000).round()) : Duration.zero;

  @override
  set volume(double v) => _player.volume = v;

  @override
  Future<void> play() async {
    _active = true;
    _player.src = _src;
    _player.currentTime = 0;
    final ended = _ended = Completer<void>();
    final a = _player.onEnded.listen((_) {
      if (!ended.isCompleted) ended.complete();
    });
    final b = _player.onError.listen((_) {
      if (!ended.isCompleted) ended.complete();
    });
    try {
      try {
        await _player.play().toDart;
      } catch (e) {
        // The browser wants a tap first (autoplay rules).
        throw const AudioBlocked();
      }
      await ended.future;
    } finally {
      await a.cancel();
      await b.cancel();
    }
  }

  @override
  void dispose() {
    if (_active) _player.pause();
    _active = false;
    final e = _ended;
    if (e != null && !e.isCompleted) e.complete();
    if (revoke) web.URL.revokeObjectURL(_src);
  }
}
