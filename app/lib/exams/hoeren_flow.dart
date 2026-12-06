import 'dart:async';

import 'package:flutter/foundation.dart';

import 'hoeren_content.dart';

/// A loaded recording. [play] completes when it has played to the end.
/// There is no pause or seeking: the exam does not allow it.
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
  missing,
  playing,

  /// Tester skipped a missing recording: the Teil's tasks stay open until
  /// [HoerenFlow.continueWithoutAudio].
  skipped,
  blocked,
  check,
  done,
}

class _Stopped implements Exception {
  const _Stopped();
}

/// The Hören flow, Teil by Teil, without going back (as in the mobile app,
/// one recording per Teil):
///
/// 1. the Teil's recording is downloaded completely;
/// 2. it plays once from start to end. Reading times, signals, Teil 1's five
///    texts and the second playback of Teil 2 and 4 are inside the file; the
///    app adds no timing of its own. No pause, seeking or repeat;
/// 3. when it ends, the next Teil starts; after the last one: check time,
///    then [onDone].
///
/// [onTeilStart] runs before each Teil (the page saves the progress there,
/// so a reload plays that Teil's recording again from the start). Answers
/// can be changed at any time within the current Teil.
class HoerenFlow extends ChangeNotifier {
  HoerenFlow({
    required this.content,
    required this.load,
    required this.onTeilStart,
    required this.onDone,
    this.timeScale = 1.0,
    this.canSkipMissing = false,
  });

  final HoerenContent content;
  final AudioLoader load;
  final Future<void> Function(int teil) onTeilStart;
  final Future<void> Function() onDone;

  /// < 1 only in test builds (shorter check time).
  final double timeScale;

  /// Testers may continue without recordings that are not uploaded yet.
  final bool canSkipMissing;

  HoerenPhase phase = HoerenPhase.idle;
  int teil = 1;
  int secondsLeft = 0;
  double volume = 1.0;
  List<String> missingFiles = const [];

  AudioTrack? _current;
  bool _stopped = false;
  Completer<void>? _wait;
  Timer? _timer;
  Timer? _ticker;

  HoerenPart get part => content.parts[teil - 1];
  bool get isLastTeil => teil == content.parts.length;
  Duration get position => _current?.position ?? Duration.zero;
  Duration get duration => _current?.duration ?? Duration.zero;

  /// Log of what happened, for tests: "T1 load", "T1 play", "check 60", …
  final List<String> log = [];

  void setVolume(double v) {
    volume = v.clamp(0.0, 1.0);
    _current?.volume = volume;
    notifyListeners();
  }

  /// Runs the module from the beginning of [fromTeil] to the end.
  Future<void> run({int fromTeil = 1}) async {
    try {
      for (var t = fromTeil; t <= content.parts.length; t++) {
        await _runTeil(t);
      }
      await _countdown(HoerenPhase.check, content.checkSec, 'check');
      _set(HoerenPhase.done);
      log.add('done');
      await onDone();
    } on _Stopped {
      // Page closed.
    }
  }

  Future<void> _runTeil(int t) async {
    teil = t;
    await onTeilStart(t);
    _check();
    _set(HoerenPhase.loading);
    log.add('T$t load');
    _disposeTrack();
    final file = part.audio;
    final track = await load(content.mediaUrl(file));
    _check();
    if (track == null) {
      missingFiles = [file];
      _set(HoerenPhase.missing);
      log.add('T$t missing $file');
      // Testers continue with [skipMissing]; everyone else can [retry].
      final w = _wait = Completer<void>();
      await w.future;
      _check();
      if (_retrying) {
        _retrying = false;
        return _runTeil(t);
      }
    } else {
      missingFiles = const [];
    }
    log.add('T$t play');
    await _playTrack(track);
  }

  bool _retrying = false;

  /// Loads the missing recording of the Teil again.
  void retry() {
    if (phase != HoerenPhase.missing) return;
    _retrying = true;
    _wait?.complete();
  }

  /// Testers only: goes on without the missing recording (no playback).
  void skipMissing() {
    if (phase != HoerenPhase.missing || !canSkipMissing) return;
    _wait?.complete();
  }

  /// Testers, after [skipMissing]: ends the Teil without its recording.
  void continueWithoutAudio() {
    if (phase != HoerenPhase.skipped) return;
    final w = _wait;
    if (w != null && !w.isCompleted) w.complete();
  }

  /// During the check time: submit now instead of waiting.
  void finishNow() {
    if (phase != HoerenPhase.check) return;
    _timer?.cancel();
    final w = _wait;
    if (w != null && !w.isCompleted) w.complete();
  }

  Future<void> _countdown(HoerenPhase p, int seconds, String label) async {
    _check();
    if (seconds <= 0) return;
    secondsLeft = seconds;
    _set(p);
    log.add('$label $seconds');
    final w = _wait = Completer<void>();
    final tick = Duration(microseconds: (1000000 * timeScale).round());
    _timer = Timer.periodic(tick, (t) {
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        t.cancel();
        if (!w.isCompleted) w.complete();
      }
      notifyListeners();
    });
    await w.future;
    _timer?.cancel();
    _check();
  }

  Future<void> _playTrack(AudioTrack? tr) async {
    _current = tr;
    if (tr == null) {
      // Tester, recording missing: no playback; the tasks stay open.
      _set(HoerenPhase.skipped);
      log.add('T$teil skipped');
      final w = _wait = Completer<void>();
      await w.future;
      _check();
      return;
    }
    tr.volume = volume;
    _ticker = Timer.periodic(const Duration(milliseconds: 250), (_) => notifyListeners());
    try {
      await _playWithTap(tr, HoerenPhase.playing);
    } finally {
      _ticker?.cancel();
    }
  }

  /// Plays [tr]; if the browser blocks playback until a tap, waits in
  /// [HoerenPhase.blocked] for [resumeAudio] and tries again.
  Future<void> _playWithTap(AudioTrack tr, HoerenPhase p) async {
    while (true) {
      _set(p);
      final blocked = await _guard(tr.play());
      if (!blocked) return;
      _set(HoerenPhase.blocked);
      log.add('blocked');
      final w = _wait = Completer<void>();
      await w.future;
      _check();
    }
  }

  /// After a tap while [HoerenPhase.blocked]: plays the recording.
  void resumeAudio() {
    if (phase != HoerenPhase.blocked) return;
    _wait?.complete();
  }

  /// Waits for [f] but stops waiting when the page is closed. Returns true
  /// when the browser blocked playback; other playback errors count as the
  /// end of the recording, so they cannot stop the exam.
  Future<bool> _guard(Future<void> f) async {
    final w = _wait = Completer<void>();
    var blocked = false;
    unawaited(f.then((_) {
      if (!w.isCompleted) w.complete();
    }, onError: (Object e) {
      blocked = e is AudioBlocked;
      if (!w.isCompleted) w.complete();
    }));
    await w.future;
    _check();
    return blocked;
  }

  void _set(HoerenPhase p) {
    phase = p;
    notifyListeners();
  }

  void _check() {
    if (_stopped) throw const _Stopped();
  }

  void _disposeTrack() {
    _current?.dispose();
    _current = null;
  }

  @override
  void dispose() {
    _stopped = true;
    _timer?.cancel();
    _ticker?.cancel();
    final w = _wait;
    if (w != null && !w.isCompleted) w.complete();
    _disposeTrack();
    super.dispose();
  }

  @override
  void notifyListeners() {
    if (!_stopped) super.notifyListeners();
  }
}
