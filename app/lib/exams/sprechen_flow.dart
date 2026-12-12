// The Sprechen exam as a state machine, independent of the UI and the
// browser (the page passes [SprechenPorts]; tests pass fakes).
//
// Order (B2 web): preparation (15 min; topic, microphone test, notes) →
// intro (not scored) → Teil 1 Vortrag (4 min, "noch 30 Sekunden" at 3:30,
// stopping before 2:00 needs a confirmation) → partner and Prüferin each ask
// one question → partner's presentation → the user's feedback and question
// → partner answers → Teil 2: question, discussion (at least 4, at most 6
// user turns, or 4:15 since the question) → summary → end → submit.
//
// Push-to-talk: [pressMic] starts and stops a turn; a turn stops by itself
// at its maximum. The microphone is off while the partner or the Prüferin
// speaks; their speaking time does not count against the user's time.
// A reload keeps finished turns; the interrupted stage starts again from
// its beginning (with the question that leads to it).
import 'dart:async';

import 'package:flutter/foundation.dart';

import 'sprechen_content.dart';

enum SprechenPhase {
  /// Preparation (15 minutes).
  prep,

  /// Taking the speaking session (quota) and loading.
  starting,

  /// Opened by a reload: one tap continues (browsers need it for audio).
  resume,

  /// The Prüferin or the partner speaks.
  speaking,

  /// The partner listens to the user's last turn and thinks.
  thinking,

  /// The partner's prepared presentation plays.
  listening,

  /// The user's turn: waiting for "Sprechen".
  userTurn,
  recording,

  /// The recording is being transcribed.
  processing,

  /// The browser wants a tap before it plays audio.
  blocked,
  submitting,
  done,

  /// Speaking sessions of today used up.
  quota,

  /// No microphone (not allowed or not available).
  noMic,
  error,
}

/// What is said: a Prüferin line, a pre-voiced file of the exam, or the
/// stored AI turn of a stage.
class Utterance {
  const Utterance.line(this.key, this.text) : who = 'PR', asset = null, stage = null;
  const Utterance.asset(this.asset, this.text, {this.who = 'P'}) : key = null, stage = null;
  const Utterance.stage(this.stage, this.text, {required this.who}) : key = null, asset = null;
  final String who;
  final String? key;
  final String? asset;
  final String? stage;
  final String text;
}

class Recording {
  const Recording({required this.sec, required this.pauses});
  final double sec;
  final int pauses;
}

class PartnerReply {
  const PartnerReply(this.say, {this.endsWithQuestion = false, this.fallback = false});
  final String say;
  final bool endsWithQuestion;
  final bool fallback;
}

/// The speaking sessions of today are used up.
class QuotaExceeded implements Exception {
  const QuotaExceeded(this.limit, {this.resetsAt});
  final int? limit;
  final DateTime? resetsAt;
}

/// "Your quota renews tomorrow at 00:00" in the user's local time (the
/// quota starts again at midnight UTC+1, as in the mobile app).
String quotaRenewText(DateTime? resetsAt) {
  if (resetsAt == null) return 'Your quota renews tomorrow.';
  final t = resetsAt.toLocal();
  final now = DateTime.now();
  final hm = '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
  final sameDay = t.year == now.year && t.month == now.month && t.day == now.day;
  return 'Your quota renews ${sameDay ? 'today' : 'tomorrow'} at $hm (your local time).';
}

/// The browser refused to play without a tap.
class PlaybackBlocked implements Exception {
  const PlaybackBlocked();
}

abstract class SprechenPorts {
  Future<bool> ensureMic();

  /// Takes the speaking session; returns the stored transcript (with turns
  /// when the session was started before). Throws [QuotaExceeded].
  Future<Map<String, dynamic>> start(String topic);

  /// Plays and waits for the end. Throws [PlaybackBlocked], or anything else
  /// when there is no audio (the text is then shown as a subtitle).
  Future<void> play(Utterance u);
  void stopPlayback();

  Future<bool> startRecording();
  Future<Recording?> stopRecording();

  /// Cuts an Aussprache snippet from the last recording (kept in memory).
  Future<void> snippet(String label, double start, double len);

  /// Uploads the last recording; returns the text ('' when nothing was
  /// understood). Throws on network or server errors.
  Future<String> transcribe(String stage, {required bool finalTry});
  void discardRecording();

  /// The AI turn of a stage. Throws on errors.
  Future<PartnerReply> partner(String stage, {bool fallback = false});
  Future<void> submit();
}

class SprechenFlow extends ChangeNotifier {
  SprechenFlow({
    required this.content,
    required this.ports,
    required Map<String, dynamic> transcript,
    required this.prepEndsAt,
    DateTime Function()? now,
    this.timeScale = 1.0,
  }) : _now = now ?? DateTime.now,
       turns = {
         for (final e in ((transcript['turns'] as Map?) ?? const {}).entries)
           e.key as String: Map<String, dynamic>.from(e.value as Map),
       },
       topic = transcript['topic'] as String?,
       quoteKey = transcript['quote'] as String?,
       started = transcript['started_at'] != null {
    phase = started ? SprechenPhase.resume : SprechenPhase.prep;
    if (!started) _prepTicker = Timer.periodic(const Duration(milliseconds: 250), (_) => _prepTick());
  }

  final SprechenContent content;
  final SprechenPorts ports;
  final DateTime prepEndsAt;
  final DateTime Function() _now;
  final double timeScale;

  /// Turns stored on the server, by stage.
  final Map<String, Map<String, dynamic>> turns;
  String? topic;

  /// telc C1: the quote of the discussion (chosen by the server at the start).
  String? quoteKey;
  bool started;
  SprechenPhase phase = SprechenPhase.prep;

  /// Who speaks now ('PR' or 'P') and the subtitle (shown when the audio
  /// failed).
  String? speaker;
  String? subtitle;

  /// The user stage waiting for / being recorded, with its maximum.
  String? stage;
  int maxSec = 0;
  DateTime? recordingSince;
  bool noch30Said = false;

  /// "Bitte wiederholen": the current stage is a second try.
  bool secondTry = false;
  String? errorText;
  int? quotaLimit;
  DateTime? quotaResetsAt;

  /// Teil 2: when the question was read, and the user turns so far.
  DateTime? teil2Start;
  int teil2Turns = 0;

  /// Whether the partner's last turn ended with a question to the user.
  bool partnerAsked = false;
  double _bestT2Snippet = 0;

  Timer? _prepTicker;
  Timer? _turnTicker;
  Completer<Recording?>? _recorded;
  Completer<void>? _unblocked;
  bool _disposed = false;

  // ------------------------------------------------------------ navigation
  // As in the mobile app (goethe_sprechen_teil*_page.dart): "Teil 2 ›" ends
  // Teil 1 at once and "Fertig ›" ends the last Teil at once, without a
  // question; playback stops and a recording in progress is discarded.

  /// 1 in Teil 1 (with the introduction), 2 in Teil 2.
  int section = 1;
  int _skipTo = 0;
  Completer<void> _cut = Completer<void>();

  /// Whether "Teil 2 ›" / "Fertig ›" can be used now.
  bool get canSkip =>
      started &&
      _skipTo <= section &&
      const {
        SprechenPhase.speaking,
        SprechenPhase.thinking,
        SprechenPhase.listening,
        SprechenPhase.userTurn,
        SprechenPhase.recording,
        SprechenPhase.processing,
        SprechenPhase.blocked,
      }.contains(phase);

  /// "Teil 2 ›" in Teil 1, "Fertig ›" in Teil 2.
  Future<void> skipSection() async {
    if (!canSkip) return;
    _skipTo = section + 1;
    _turnTicker?.cancel();
    ports.stopPlayback();
    if (phase == SprechenPhase.recording) {
      try {
        await ports.stopRecording();
      } catch (_) {}
      ports.discardRecording();
    }
    recordingSince = null;
    stage = null;
    final r = _recorded;
    if (r != null && !r.isCompleted) r.complete(null);
    unblock();
    if (!_cut.isCompleted) _cut.complete();
    _notify();
  }

  /// Waits for [f], but not past a skip.
  Future<T> _orSkip<T>(Future<T> f) async {
    final r = await Future.any<Object?>([f.then<Object?>((v) => _Value(v)), _cut.future.then<Object?>((_) => null)]);
    _check();
    return (r as _Value).v as T;
  }

  // ------------------------------------------------------------ preparation

  Duration get prepLeft {
    final d = prepEndsAt.difference(_now());
    return d.isNegative ? Duration.zero : d;
  }

  void chooseTopic(String key) {
    if (phase != SprechenPhase.prep) return;
    topic = key;
    _notify();
  }

  void _prepTick() {
    if (phase != SprechenPhase.prep) return;
    if (prepLeft == Duration.zero) {
      unawaited(ready(timeUp: true));
    } else {
      _notify();
    }
  }

  /// "Bereit" (or the preparation time is over): takes the speaking session
  /// and starts the exam. Call from a tap when possible (audio unlock).
  Future<void> ready({bool timeUp = false}) async {
    if (phase != SprechenPhase.prep && phase != SprechenPhase.noMic && phase != SprechenPhase.quota) return;
    topic ??= timeUp ? content.topics.first.key : null;
    if (topic == null) return;
    _prepTicker?.cancel();
    phase = SprechenPhase.starting;
    _notify();
    if (!await ports.ensureMic()) {
      phase = SprechenPhase.noMic;
      _notify();
      return;
    }
    try {
      final t = await ports.start(topic!);
      topic = t['topic'] as String? ?? topic;
      quoteKey = t['quote'] as String? ?? quoteKey;
      for (final e in ((t['turns'] as Map?) ?? const {}).entries) {
        turns[e.key as String] = Map<String, dynamic>.from(e.value as Map);
      }
      started = true;
    } on QuotaExceeded catch (e) {
      quotaLimit = e.limit;
      quotaResetsAt = e.resetsAt;
      phase = SprechenPhase.quota;
      _notify();
      return;
    } catch (_) {
      errorText = 'The exam could not be started. Please check your internet connection.';
      phase = SprechenPhase.error;
      _notify();
      return;
    }
    await run();
  }

  /// After a reload: one tap continues where the exam stopped.
  Future<void> resume() async {
    if (phase != SprechenPhase.resume && phase != SprechenPhase.noMic) return;
    phase = SprechenPhase.starting;
    _notify();
    if (!await ports.ensureMic()) {
      phase = SprechenPhase.noMic;
      _notify();
      return;
    }
    await run();
  }

  // ------------------------------------------------------------ the exam

  bool _has(String stage) => turns.containsKey(stage);

  int get _t2Count {
    var n = 0;
    while (_has('t2_a${n + 1}')) {
      n++;
    }
    return n;
  }

  bool get _closeNow {
    final n = teil2Turns;
    if (n >= content.maxTurns) return true;
    final since = teil2Start == null ? Duration.zero : _now().difference(teil2Start!);
    return n >= content.minTurns && since >= _scaled(content.maxSec);
  }

  Duration _scaled(num sec) => Duration(milliseconds: (sec * 1000 * timeScale).round());

  /// Runs the exam from the first unfinished stage to the end.
  Future<void> run() async {
    if (content.c1) return _runTelcC1();
    if (content.telc) return _runTelc();
    try {
      final p = content.partner;
      // Teil 1 (with the introduction); after a reload in Teil 2 it is over.
      section = 1;
      if (!_has('t2_a1') && _skipTo < 2) {
        try {
          await _teil1(p);
        } on _Skip {
          _afterSkip();
        }
      }
      section = 2;
      _notify();
      if (_skipTo < 3) {
        try {
          await _teil2();
        } on _Skip {
          _afterSkip();
        }
      }
      await _submit();
    } on _Stopped {
      // disposed
    }
  }

  // ------------------------------------------------------------ telc B2
  // Kennenlernen → Teil 1 Über Erfahrungen sprechen (A tells, P asks two
  // questions; P tells its own story, A asks two questions) → Teil 2
  // Diskussion (P starts) → Teil 3 Gemeinsam etwas planen (A starts) → end.
  // Sections: 1 Kennenlernen + Teil 1, 2 Diskussion, 3 Planen.

  Future<void> _runTelc() async {
    try {
      final steps = <int, Future<void> Function()>{1: _telcTeil1, 2: _telcTeil2, 3: _telcTeil3};
      for (final n in [1, 2, 3]) {
        section = n;
        _notify();
        if (_skipTo > n || _telcDone(n)) continue;
        try {
          await steps[n]!();
        } on _Skip {
          _afterSkip();
        }
      }
      if (_skipTo < 4) await _lines(['end']);
      await _submit();
    } on _Stopped {
      // disposed
    }
  }

  /// After a reload: a section whose next section has begun is over.
  bool _telcDone(int n) => switch (n) {
        1 => _has('d_p1') || _has('d_a1'),
        2 => _has('pl_a1'),
        _ => false,
      };

  Future<void> _telcTeil1() async {
    final p = content.partner;
    if (!_has('k_a')) {
      await _lines(['start']);
      await _userTurn('k_a', 60);
    }
    if (!_has('k_a2')) {
      await _ai('k_p', 'P');
      await _userTurn('k_a2', 45);
    }
    if (!_has('e_a_talk')) {
      await _lines(['t1A']);
      await _userTurn('e_a_talk', content.talkSec + 30);
    }
    if (!_has('e_a_ans1')) {
      if (!_has('e_p_q1')) await _lines(['t1Questions']);
      await _ai('e_p_q1', 'P');
      await _userTurn('e_a_ans1', content.questionSec);
    }
    if (!_has('e_a_ans2')) {
      await _ai('e_p_q2', 'P');
      await _userTurn('e_a_ans2', content.questionSec);
    }
    if (!_has('e_a_q1')) {
      await _lines(['t1B']);
      await _say(Utterance.asset(p.presentationAudio, 'Erfahrungen: ${p.topic.title}'), listening: true);
      await _lines(['t1AQuestions']);
      await _userTurn('e_a_q1', 45);
    }
    if (!_has('e_a_q2')) {
      await _ai('e_p_ans1', 'P');
      await _userTurn('e_a_q2', 45);
    }
    if (!_has('e_p_ans2')) await _ai('e_p_ans2', 'P');
  }

  Future<void> _telcTeil2() async {
    if (!_has('d_a1')) {
      if (!_has('d_p1')) await _lines(['t2']);
      await _ai('d_p1', 'P');
      await _userTurn('d_a1', content.turnSec);
    }
    for (var n = 2; n <= 4; n++) {
      if (_has('d_a$n')) continue;
      await _ai('d_p$n', 'P');
      await _userTurn('d_a$n', content.turnSec);
    }
    if (!_has('d_p5')) await _ai('d_p5', 'P');
  }

  Future<void> _telcTeil3() async {
    if (!_has('pl_a1')) {
      await _lines(['t3']);
      await _userTurn('pl_a1', content.turnSec);
    }
    for (var n = 2; n <= 4; n++) {
      if (_has('pl_a$n')) continue;
      await _ai('pl_p${n - 1}', 'P');
      await _userTurn('pl_a$n', content.turnSec);
    }
    if (!_has('pl_p4')) await _ai('pl_p4', 'P');
  }

  // ------------------------------------------------------------ telc C1
  // Teil 1A A presents (ca. 3 minutes), P sums up and asks, A answers (twice);
  // P presents its own topic, Teil 1B A sums it up and asks, P answers
  // (twice) → Teil 2 discussion of the quote (P starts) → end.
  // Sections: 1 Teil 1A + 1B, 2 Diskussion.

  Future<void> _runTelcC1() async {
    try {
      final steps = <int, Future<void> Function()>{1: _c1Teil1, 2: _c1Teil2};
      for (final n in [1, 2]) {
        section = n;
        _notify();
        if (_skipTo > n || (n == 1 && (_has('z_p1') || _has('z_a1')))) continue;
        try {
          await steps[n]!();
        } on _Skip {
          _afterSkip();
        }
      }
      if (_skipTo < 3) await _lines(['end']);
      await _submit();
    } on _Stopped {
      // disposed
    }
  }

  Future<void> _c1Teil1() async {
    final p = content.partner;
    if (!_has('c_a_talk')) {
      await _lines(['start']);
      await _userTurn('c_a_talk', content.talkSec + 30);
    }
    if (!_has('c_a_ans1')) {
      if (!_has('c_p_sum')) await _lines(['t1B_partner']);
      await _ai('c_p_sum', 'P');
      await _userTurn('c_a_ans1', content.questionSec);
    }
    if (!_has('c_a_ans2')) {
      await _ai('c_p_q2', 'P');
      await _userTurn('c_a_ans2', content.questionSec);
    }
    if (!_has('c_a_sum')) {
      await _lines(['t1A_partner']);
      await _say(Utterance.asset(p.presentationAudio, 'Präsentation: ${p.topic.title}'), listening: true);
      await _lines(['t1B_candidate']);
      await _userTurn('c_a_sum', content.summarySec + 30);
    }
    if (!_has('c_a_q2')) {
      await _ai('c_p_ans1', 'P');
      await _userTurn('c_a_q2', 45);
    }
    if (!_has('c_p_ans2')) await _ai('c_p_ans2', 'P');
  }

  Future<void> _c1Teil2() async {
    if (!_has('z_a1')) {
      if (!_has('z_p1')) await _lines(['t2']);
      await _ai('z_p1', 'P');
      await _userTurn('z_a1', content.turnSec + 15);
    }
    for (var n = 2; n <= 4; n++) {
      if (_has('z_a$n')) continue;
      await _ai('z_p$n', 'P');
      await _userTurn('z_a$n', content.turnSec + 15);
    }
    if (!_has('z_p5')) await _ai('z_p5', 'P');
  }

  void _afterSkip() {
    _cut = Completer<void>();
    speaker = null;
    subtitle = null;
    stage = null;
    final last = content.c1 ? 2 : 3;
    log.add('skip to ${content.telc ? (_skipTo <= last ? 'Teil $_skipTo' : 'end') : _skipTo == 2 ? 'Teil 2' : 'end'}');
  }

  /// For tests: "skip to Teil 2", "skip to end".
  final List<String> log = [];

  Future<void> _teil1(SprechenPartner p) async {
    if (!_has('intro_a')) {
      await _lines(['begruessung', 'vorstellung_partner', 'aufwaermen']);
      await _userTurn('intro_a', 45);
    }
    if (!_has('t1_vortrag')) {
      await _say(Utterance.asset(p.introAudio, p.intro));
      await _lines(['teil1_start']);
      await _userTurn('t1_vortrag', content.talkSec);
    }
    if (!_has('t1_p_frage_a')) {
      if (!_has('t1_p_frage')) await _lines(['danke_vortrag']);
      await _ai('t1_p_frage', 'P');
      await _userTurn('t1_p_frage_a', content.questionSec);
    }
    if (!_has('t1_pr_frage_a')) {
      await _ai('t1_pr_frage', 'PR');
      await _userTurn('t1_pr_frage_a', content.questionSec);
    }
    if (!_has('t1_a_frage')) {
      await _lines(['partner_vortrag']);
      await _say(Utterance.asset(p.presentationAudio, 'Vortrag: ${p.topic.title}'), listening: true);
      await _lines(['frage_an_partner']);
      await _userTurn('t1_a_frage', content.questionSec);
    }
    if (!_has('t1_p_antwort')) {
      await _ai('t1_p_antwort', 'P');
      await _lines(['danke_teil1']);
    }
  }

  Future<void> _teil2() async {
    teil2Turns = _t2Count;
    if (teil2Turns == 0) {
      await _lines(['teil2_start']);
      await _say(Utterance.asset(content.questionAudio, '${content.question} Was meinen Sie?', who: 'PR'));
      teil2Start = _now();
      await _userTurn('t2_a1', content.turnSec);
      teil2Turns = 1;
    } else {
      // After a reload: Teil 2 began about when its first turn was recorded.
      final first = turns['t2_a1']!;
      final at = DateTime.tryParse('${first['at']}') ?? _now();
      teil2Start = at.subtract(Duration(seconds: ((first['sec'] as num?) ?? 0).round() + 10));
    }
    if (!_has('t2_schluss_a')) {
      while (!_closeNow) {
        final n = teil2Turns;
        await _ai('t2_p$n', 'P');
        await _userTurn('t2_a${n + 1}', content.turnSec);
        teil2Turns = n + 1;
      }
      await _lines(['zum_schluss']);
      await _userTurn('t2_schluss_a', content.closeSec);
    }
    if (!_has('t2_schluss_p')) await _ai('t2_schluss_p', 'P');
    await _lines(['ende']);
  }

  Future<void> _submit() async {
    phase = SprechenPhase.submitting;
    speaker = null;
    subtitle = null;
    _notify();
    for (var i = 0; ; i++) {
      try {
        await ports.submit();
        phase = SprechenPhase.done;
        _notify();
        return;
      } catch (_) {
        if (i >= 4) {
          errorText = 'Submission failed. Please check your internet connection.';
          phase = SprechenPhase.error;
          _notify();
          return;
        }
        await _wait(const Duration(seconds: 3), scaled: false);
      }
    }
  }

  Future<void> _lines(List<String> keys) async {
    for (final k in keys) {
      final l = content.lines[k];
      if (l != null) await _say(Utterance.line(k, l.text));
    }
  }

  /// Plays one utterance; on a blocked browser waits for a tap; without
  /// audio shows the text for about as long as reading it takes.
  Future<void> _say(Utterance u, {bool listening = false}) async {
    _check();
    speaker = u.who;
    subtitle = null;
    phase = listening ? SprechenPhase.listening : SprechenPhase.speaking;
    _notify();
    for (;;) {
      try {
        await _orSkip(ports.play(u));
        break;
      } on _Skip {
        rethrow;
      } on _Stopped {
        rethrow;
      } on PlaybackBlocked {
        _check();
        phase = SprechenPhase.blocked;
        _unblocked = Completer<void>();
        _notify();
        await _unblocked!.future;
        phase = listening ? SprechenPhase.listening : SprechenPhase.speaking;
        _notify();
      } catch (_) {
        _check();
        subtitle = u.text;
        _notify();
        final words = u.text.split(RegExp(r'\s+')).length;
        // Reading time is real time (not scaled in test builds).
        await _orSkip(_wait(Duration(milliseconds: (1500 + words * 400).clamp(2000, 60000)), scaled: false));
        break;
      }
    }
    _check();
  }

  /// The tap that lets the browser play audio again.
  void unblock() {
    final c = _unblocked;
    if (c != null && !c.isCompleted) c.complete();
  }

  Future<void> _ai(String stage, String who) async {
    _check();
    phase = SprechenPhase.thinking;
    speaker = who;
    subtitle = null;
    _notify();
    PartnerReply reply;
    try {
      reply = await _orSkip(ports.partner(stage).timeout(const Duration(seconds: 10)));
    } on _Skip {
      rethrow;
    } on _Stopped {
      rethrow;
    } catch (_) {
      _check();
      try {
        reply = await _orSkip(ports.partner(stage, fallback: true).timeout(const Duration(seconds: 8)));
      } on _Skip {
        rethrow;
      } on _Stopped {
        rethrow;
      } catch (_) {
        reply = PartnerReply(
          stage == 't2_schluss_p'
              ? 'Ich bleibe bei meiner Meinung.'
              : 'Können Sie das bitte noch etwas genauer erklären?',
          endsWithQuestion: stage != 't2_schluss_p',
          fallback: true,
        );
      }
    }
    _check();
    turns[stage] = {'who': who, 'text': reply.say};
    partnerAsked = who == 'P' && reply.endsWithQuestion;
    await _say(Utterance.stage(stage, reply.say, who: who));
  }

  /// One user turn: waits for "Sprechen", records until "Stopp" or the
  /// maximum, transcribes. Nothing understood: the Prüferin asks once to
  /// repeat; the second time the empty turn is kept.
  Future<void> _userTurn(String stageId, int max) async {
    for (var attempt = 1; ; attempt++) {
      _check();
      stage = stageId;
      maxSec = max;
      secondTry = attempt > 1;
      speaker = null;
      subtitle = null;
      noch30Said = false;
      phase = SprechenPhase.userTurn;
      _recorded = Completer<Recording?>();
      _notify();
      final rec = await _recorded!.future;
      _check();
      phase = SprechenPhase.processing;
      _notify();
      if (rec != null) await _snippets(stageId, rec);
      String text;
      try {
        text = await _orSkip(_retry(() => ports.transcribe(stageId, finalTry: attempt >= 2)));
      } on _Skip {
        ports.discardRecording();
        rethrow;
      } on _Stopped {
        rethrow;
      } catch (_) {
        text = '';
      }
      ports.discardRecording();
      _check();
      if (text.trim().isNotEmpty || attempt >= 2) {
        turns[stageId] = {'who': 'A', 'text': text, 'sec': rec?.sec ?? 0};
        partnerAsked = false;
        stage = null;
        return;
      }
      await _lines(['nicht_verstanden']);
    }
  }

  Future<T> _retry<T>(Future<T> Function() f) async {
    for (var i = 0; ; i++) {
      try {
        return await f();
      } catch (_) {
        if (i >= 2) rethrow;
        await _wait(Duration(seconds: 2 * (i + 1)), scaled: false);
        _check();
      }
    }
  }

  Future<void> _snippets(String stageId, Recording rec) async {
    try {
      if (stageId == 't1_vortrag' || stageId == 'e_a_talk') {
        await ports.snippet('Vortrag Anfang', 0, 20);
        if (rec.sec > 45) await ports.snippet('Vortrag Mitte', rec.sec / 2 - 10, 20);
      } else if ((stageId.startsWith('t2_a') || stageId.startsWith('d_a')) && rec.sec > _bestT2Snippet && _bestT2Snippet < 20) {
        _bestT2Snippet = rec.sec;
        await ports.snippet('Diskussion', 0, 20);
      }
    } catch (_) {}
  }

  /// Seconds recorded so far in this turn.
  double get recordedSec =>
      recordingSince == null ? 0 : _now().difference(recordingSince!).inMilliseconds / 1000 / timeScale;

  /// Vortrag: stopping before 2:00 needs a confirmation.
  bool get stopNeedsConfirm => stage == 't1_vortrag' && phase == SprechenPhase.recording && recordedSec < 120;

  /// "Sprechen" / "Stopp".
  Future<void> pressMic() async {
    if (phase == SprechenPhase.userTurn) {
      if (!await ports.startRecording()) {
        phase = SprechenPhase.noMic;
        _notify();
        return;
      }
      recordingSince = _now();
      phase = SprechenPhase.recording;
      _turnTicker?.cancel();
      _turnTicker = Timer.periodic(const Duration(milliseconds: 200), (_) => _turnTick());
      _notify();
    } else if (phase == SprechenPhase.recording) {
      await _stopTurn();
    }
  }

  void _turnTick() {
    if (phase != SprechenPhase.recording) return;
    final s = recordedSec;
    if (stage == 't1_vortrag' && !noch30Said && s >= content.talkSec - 30) {
      noch30Said = true;
      final l = content.lines['noch_30'];
      // Played while recording (echo cancellation keeps it out of the recording).
      if (l != null) unawaited(ports.play(Utterance.line('noch_30', l.text)).catchError((Object _) {}));
    }
    if (s >= maxSec) {
      unawaited(_stopTurn());
    } else {
      _notify();
    }
  }

  Future<void> _stopTurn() async {
    if (phase != SprechenPhase.recording) return;
    _turnTicker?.cancel();
    phase = SprechenPhase.processing;
    _notify();
    final rec = await ports.stopRecording();
    recordingSince = null;
    final c = _recorded;
    if (c != null && !c.isCompleted) c.complete(rec);
  }

  /// After the microphone was not available: try again.
  Future<void> retryMic() async {
    if (phase != SprechenPhase.noMic) return;
    if (!started) {
      phase = SprechenPhase.prep;
      _prepTicker?.cancel();
      _prepTicker = Timer.periodic(const Duration(milliseconds: 250), (_) => _prepTick());
      await ready();
    } else if (stage != null && _recorded != null && !_recorded!.isCompleted) {
      if (await ports.ensureMic()) {
        phase = SprechenPhase.userTurn;
        _notify();
      }
    } else {
      phase = SprechenPhase.resume;
      await resume();
    }
  }

  Future<void> _wait(Duration d, {bool scaled = true}) =>
      Future<void>.delayed(scaled ? Duration(milliseconds: (d.inMilliseconds * timeScale).round()) : d);

  void _check() {
    if (_disposed) throw const _Stopped();
    if (_skipTo > section) throw const _Skip();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _prepTicker?.cancel();
    _turnTicker?.cancel();
    ports.stopPlayback();
    final c = _recorded;
    if (c != null && !c.isCompleted) c.complete(null);
    unblock();
    super.dispose();
  }
}

class _Stopped implements Exception {
  const _Stopped();
}

/// "Teil 2 ›" / "Fertig ›": the current section ends at once.
class _Skip implements Exception {
  const _Skip();
}

class _Value {
  const _Value(this.v);
  final Object? v;
}
