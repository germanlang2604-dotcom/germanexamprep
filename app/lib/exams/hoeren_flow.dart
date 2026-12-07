import 'dart:async';

import 'package:flutter/foundation.dart';

import 'hoeren_content.dart';

/// A loaded recording. [play] completes when it has played to the end, or
/// when the track is disposed (stopped). There is no pause or seeking: the
/// exam does not allow it.
abstract class AudioTrack {
  Duration get duration;
  Duration get position;
  set volume(double v);
  Future<void> play();
  void dispose();
}

/// Thrown by [AudioTrack.play] when the browser wants a tap first.
class AudioBlocked implements Exception {
  const AudioBlocked();
}

/// Loads (fully downloads) a recording; null when it does not exist (yet).
typedef AudioLoader = Future<AudioTrack?> Function(String url);

enum HoerenPhase {
  idle,
  loading,

  /// The Teil's recording is not uploaded (yet): retry, or go on with
  /// "FERTIG / NÄCHSTER TEIL".
  missing,
  playing,
  blocked,

  /// The Teil's recording has played to its end; the next Teil starts only
  /// with "FERTIG / NÄCHSTER TEIL".
  ended,
  done,
}

/// The Hören recordings, as in the mobile app (goethe_horen_page.dart): one
/// recording per Teil, which starts when the Teil is entered and plays once
/// to its end (reading times, signals and the second playback of Teil 2 and
/// 4 are inside the file; no pause, seeking or repeat). Nothing happens when
/// it ends. [next] ("FERTIG / NÄCHSTER TEIL") may be used at any time, also
/// while the recording plays: it stops it and starts the next Teil's. The
/// module ends with [stop] (hand-in or time up).
///
/// [onTeilStart] runs before each Teil's recording (the page saves the Teil
/// reached there, so a reload plays that Teil's recording again from the
/// start).
class HoerenFlow extends ChangeNotifier {
  HoerenFlow({
    required this.content,
    required this.load,
    required this.onTeilStart,
  });

  final HoerenContent content;
  final AudioLoader load;
  final Future<void> Function(int teil) onTeilStart;

  HoerenPhase phase = HoerenPhase.idle;

  /// The Teil whose recording is current (the furthest Teil reached).
  int teil = 1;
  double volume = 1.0;
  List<String> missingFiles = const [];

  AudioTrack? _current;
  bool _closed = false;

  /// Bumped whenever the current recording is replaced or stopped, so a
  /// recording that was interrupted cannot change the phase afterwards.
  int _gen = 0;
  Completer<void>? _wait;
  Timer? _ticker;

  HoerenPart get part => content.parts[teil - 1];
  bool get isLastTeil => teil == content.parts.length;
  Duration get position => _current?.position ?? Duration.zero;
  Duration get duration => _current?.duration ?? Duration.zero;

  /// Log of what happened, for tests: "T1 load", "T1 play", "T1 end", …
  final List<String> log = [];

  void setVolume(double v) {
    volume = v.clamp(0.0, 1.0);
    _current?.volume = volume;
    notifyListeners();
  }

  /// Starts the recording of [fromTeil] (page opened, or after a reload).
  Future<void> start({int fromTeil = 1}) => _enter(fromTeil.clamp(1, content.parts.length));

  /// "FERTIG / NÄCHSTER TEIL": stops the current recording (also while it
  /// plays) and starts the next Teil's. Call from a tap (audio unlock).
  Future<void> next() async {
    if (_closed || phase == HoerenPhase.done || isLastTeil) return;
    await _enter(teil + 1);
  }

  /// Hand-in or time up: the recording stops for good.
  void stop() {
    _gen++;
    _ticker?.cancel();
    _release();
    _disposeTrack();
    log.add('stop');
    _set(HoerenPhase.done);
  }

  Future<void> _enter(int t) async {
    final gen = ++_gen;
    _ticker?.cancel();
    _release();
    _disposeTrack();
    teil = t;
    missingFiles = const [];
    _set(HoerenPhase.loading);
    log.add('T$t load');
    await onTeilStart(t);
    if (gen != _gen || _closed) return;
    final file = part.audio;
    final track = await load(content.mediaUrl(file));
    if (gen != _gen || _closed) {
      track?.dispose();
      return;
    }
    if (track == null) {
      missingFiles = [file];
      log.add('T$t missing $file');
      _set(HoerenPhase.missing);
      return;
    }
    _current = track;
    track.volume = volume;
    log.add('T$t play');
    _ticker = Timer.periodic(const Duration(milliseconds: 250), (_) => notifyListeners());
    while (true) {
      _set(HoerenPhase.playing);
      final blocked = await _play(track);
      if (gen != _gen || _closed) return;
      if (!blocked) break;
      _set(HoerenPhase.blocked);
      log.add('blocked');
      final w = _wait = Completer<void>();
      await w.future;
      if (gen != _gen || _closed) return;
    }
    _ticker?.cancel();
    log.add('T$t end');
    _set(HoerenPhase.ended);
  }

  /// Loads the missing recording of the current Teil again.
  Future<void> retry() async {
    if (phase != HoerenPhase.missing) return;
    await _enter(teil);
  }

  /// After a tap while [HoerenPhase.blocked]: plays the recording.
  void resumeAudio() {
    if (phase != HoerenPhase.blocked) return;
    _release();
  }

  /// Plays [tr] to its end (or until it is stopped). Returns true when the
  /// browser blocked playback; other playback errors count as the end of
  /// the recording, so they cannot stop the exam.
  Future<bool> _play(AudioTrack tr) async {
    try {
      await tr.play();
      return false;
    } on AudioBlocked {
      return true;
    } catch (_) {
      return false;
    }
  }

  void _release() {
    final w = _wait;
    if (w != null && !w.isCompleted) w.complete();
  }

  void _set(HoerenPhase p) {
    phase = p;
    notifyListeners();
  }

  void _disposeTrack() {
    _current?.dispose();
    _current = null;
  }

  @override
  void dispose() {
    _closed = true;
    _gen++;
    _ticker?.cancel();
    _release();
    _disposeTrack();
    super.dispose();
  }

  @override
  void notifyListeners() {
    if (!_closed) super.notifyListeners();
  }
}
