import 'dart:async';

import 'package:flutter/foundation.dart';

import 'exam_repository.dart';
import 'exam_session.dart' show SaveState;
import 'schreiben_content.dart';

/// One Schreiben attempt: two texts, saved every 10 seconds while they
/// change; 75 minutes from started_at on the server; at zero the texts are
/// submitted automatically.
class SchreibenSession extends ChangeNotifier {
  SchreibenSession({
    required this.repo,
    required this.content,
    required this.attempt,
    required Duration clockOffset,
  })  : _offset = clockOffset,
        texts = {
          for (final p in content.parts) p.teil: (attempt.texts?['${p.teil}'] as String?) ?? '',
        } {
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    _saver = Timer.periodic(saveEvery, (_) => flush());
  }

  final ExamRepository repo;
  final SchreibenContent content;
  final AttemptRecord attempt;
  final Duration _offset;

  final Map<int, String> texts;
  int teilIndex = 0;

  /// telc: the chosen task (B2 "A"/"B", C1 Thema "1"/"2"), null until the candidate chooses.
  late String? choice = content.task(attempt.answers['task'] as String?)?.key;

  /// Chooses the task once (kept in the attempt's answers).
  void choose(String key) {
    if (choice != null || submitting || timeUp) return;
    choice = key;
    repo.saveAnswers(attempt.id, {'task': key}).catchError((Object _) {});
    notifyListeners();
  }
  SaveState saveState = SaveState.saved;
  bool submitting = false;
  bool timeUp = false;

  Timer? _ticker;
  Timer? _saver;
  bool _dirty = false;
  Future<void>? _inFlight;
  bool _closed = false;

  static const saveEvery = Duration(seconds: 10);

  SchreibenPart get part => content.parts[teilIndex];
  Duration get duration => Duration(minutes: content.durationMinutes);
  DateTime get serverNow => DateTime.now().add(_offset);

  Duration get remaining {
    final left = attempt.startedAt.add(duration).difference(serverNow);
    return left.isNegative ? Duration.zero : left;
  }

  int words(int teil) => countWords(texts[teil] ?? '');

  /// Teile under half of their target length (scored 0 for Erfüllung).
  List<SchreibenPart> get tooShort => [for (final p in content.parts) if (words(p.teil) < p.minWords) p];

  void goTo(int index) {
    if (index < 0 || index >= content.parts.length || index == teilIndex) return;
    teilIndex = index;
    notifyListeners();
  }

  void setText(int teil, String value) {
    if (submitting || timeUp || texts[teil] == value) return;
    // The editor stops at the safety cap; never keep more than it allows.
    final part = content.parts.firstWhere((p) => p.teil == teil, orElse: () => content.parts.first);
    if (!part.fits(value) && value.length > (texts[teil] ?? '').length) return;
    texts[teil] = value;
    _dirty = true;
    if (saveState != SaveState.failed) saveState = SaveState.saving;
    notifyListeners();
  }

  Future<void> flush() async {
    if (!_dirty) return _inFlight ?? Future.value();
    if (_inFlight != null) {
      await _inFlight;
      return flush();
    }
    _dirty = false;
    final snapshot = {for (final e in texts.entries) '${e.key}': e.value};
    _inFlight = repo.saveTexts(attempt.id, snapshot).then((_) {
      if (!_dirty) saveState = SaveState.saved;
    }).catchError((Object _) {
      _dirty = true;
      saveState = SaveState.failed;
    }).whenComplete(() {
      _inFlight = null;
      if (!_closed) notifyListeners();
    });
    return _inFlight;
  }

  void _tick() {
    if (submitting || timeUp) return;
    if (remaining == Duration.zero) timeUp = true;
    notifyListeners();
  }

  /// Takes over texts handed in earlier that are still waiting for their
  /// evaluation (daily limit); only into empty fields. True if anything was taken.
  bool restore(Map<String, String> held) {
    final merged = mergeHeldTexts(texts, held, content.parts);
    if (merged == null) return false;
    texts.addAll(merged);
    _dirty = true;
    saveState = SaveState.saving;
    notifyListeners();
    return true;
  }

  /// Saves, then submits; the evaluation runs on the server afterwards.
  Future<AttemptRecord> submit() async {
    submitting = true;
    notifyListeners();
    try {
      await flush();
      final res = await repo.submitSchreiben(attempt.id, {for (final e in texts.entries) '${e.key}': e.value},
          task: content.choice ? (choice ?? content.tasks.firstOrNull?.key) : null);
      _ticker?.cancel();
      _saver?.cancel();
      return res;
    } catch (_) {
      submitting = false;
      notifyListeners();
      rethrow;
    }
  }

  @override
  void dispose() {
    _closed = true;
    _ticker?.cancel();
    _saver?.cancel();
    if (_dirty) unawaited(flush().catchError((Object _) {}));
    super.dispose();
  }
}
