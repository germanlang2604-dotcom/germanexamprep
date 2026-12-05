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

enum HoerenPhase { idle, loading, missing, reading, signal, playing, blocked, pause, check, done }

class _Stopped implements Exception {
  const _Stopped();
}

/// The official Hören flow, Teil by Teil, without going back:
///
/// 1. the Teil's recordings are downloaded completely;
/// 2. reading time (Teil 1: before every text);
/// 3. a short signal (skipped silently when the file is missing);
/// 4. the recording plays once or twice, with a pause in between
///    ("Sie hören den Text noch einmal.");
/// 5. after the last recording of the module: check time, then [onDone].
///
/// [onTeilStart] runs before each Teil (the page saves the progress there,
/// so a reload starts again at the beginning of that Teil). Answers can be
/// changed at any time within the current Teil.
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

  /// < 1 only in test builds (shorter reading, pause and check times).
  final double timeScale;

  /// Testers may continue without recordings that are not uploaded yet.
  final bool canSkipMissing;

  HoerenPhase phase = HoerenPhase.idle;
  int teil = 1;

  /// Teil 1: index of the text being read or played (0–4).
  int textIndex = 0;

  /// Current playback (1 or 2) of [plays].
  int play = 0;
  int plays = 1;
  int secondsLeft = 0;
  double volume = 1.0;
  List<String> missingFiles = const [];

  AudioTrack? _current;
  AudioTrack? _signal;
  bool _signalLoaded = false;
  final List<AudioTrack> _tracks = [];
  bool _stopped = false;
  Completer<void>? _wait;
  Timer? _timer;
  Timer? _ticker;

  HoerenPart get part => content.parts[teil - 1];
  bool get isLastTeil => teil == content.parts.length;
  Duration get position => _current?.position ?? Duration.zero;
  Duration get duration => _current?.duration ?? Duration.zero;

  /// Log of what happened, for tests: "T1 read 15", "T2 play 2/2", …
  final List<String> log = [];

  void setVolume(double v) {
    volume = v.clamp(0.0, 1.0);
    _current?.volume = volume;
    _signal?.volume = volume;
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
    textIndex = 0;
    play = 0;
    plays = part.plays;
    await onTeilStart(t);
    _check();
    _set(HoerenPhase.loading);
    log.add('T$t load');
    _disposeTracks();
    final files = part.audioFiles;
    final loaded = await Future.wait([for (final f in files) load(content.mediaUrl(f))]);
    _check();
    for (final tr in loaded) {
      if (tr != null) _tracks.add(tr);
    }
    if (!_signalLoaded) {
      _signalLoaded = true;
      final url = content.signalUrl;
      _signal = url == null ? null : await load(url);
      _check();
    }
    missingFiles = [for (var i = 0; i < files.length; i++) if (loaded[i] == null) files[i]];
    if (missingFiles.isNotEmpty) {
      _set(HoerenPhase.missing);
      log.add('T$t missing ${missingFiles.join(',')}');
      // Testers continue with [skipMissing]; everyone else can [retry].
      final w = _wait = Completer<void>();
      await w.future;
      _check();
      if (missingFiles.isNotEmpty && _retrying) {
        _retrying = false;
        return _runTeil(t);
      }
    }
    for (var i = 0; i < files.length; i++) {
      textIndex = i;
      play = 0;
      final label = files.length > 1 ? 'T$t text ${i + 1}' : 'T$t';
      await _countdown(HoerenPhase.reading, part.readSec, '$label read');
      await _playSignal();
      for (var n = 1; n <= part.plays; n++) {
        if (n > 1) await _countdown(HoerenPhase.pause, part.betweenSec, '$label pause');
        play = n;
        log.add('$label play $n/${part.plays}');
        await _playTrack(loaded[i]);
      }
    }
  }

  bool _retrying = false;

  /// Loads the missing recordings of the Teil again.
  void retry() {
    if (phase != HoerenPhase.missing) return;
    _retrying = true;
    _wait?.complete();
  }

  /// Testers only: goes on without the missing recordings (no playback).
  void skipMissing() {
    if (phase != HoerenPhase.missing || !canSkipMissing) return;
    _wait?.complete();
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

  Future<void> _playSignal() async {
    final s = _signal;
    if (s == null) return;
    s.volume = volume;
    await _playWithTap(s, HoerenPhase.signal);
  }

  Future<void> _playTrack(AudioTrack? tr) async {
    _current = tr;
    if (tr == null) {
      _set(HoerenPhase.playing);
      return; // skipped (tester, recording missing)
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

  void _disposeTracks() {
    for (final t in _tracks) {
      t.dispose();
    }
    _tracks.clear();
    _current = null;
  }

  @override
  void dispose() {
    _stopped = true;
    _timer?.cancel();
    _ticker?.cancel();
    final w = _wait;
    if (w != null && !w.isCompleted) w.complete();
    _disposeTracks();
    _signal?.dispose();
    super.dispose();
  }

  @override
  void notifyListeners() {
    if (!_stopped) super.notifyListeners();
  }
}
