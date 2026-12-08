import 'dart:async';

import 'package:flutter/foundation.dart';

import 'exam_repository.dart';
import 'exam_session.dart' show SaveState;
import 'hoeren_content.dart';

/// Answers of one Hören attempt. As in the mobile app, the tasks of every
/// Teil can be answered at any time; changes are saved together with the
/// Teil reached (whose recording a reload plays again).
class HoerenSession extends ChangeNotifier {
  HoerenSession({required this.repo, required this.content, required this.attempt, Duration clockOffset = Duration.zero})
      : _offset = clockOffset,
        teil = ((attempt.progress['teil'] as num?)?.toInt() ?? 1).clamp(1, content.parts.length),
        answers = {
          for (final e in attempt.answers.entries)
            if (e.value is String && (e.value as String).isNotEmpty) e.key: e.value as String,
        };

  final ExamRepository repo;
  final HoerenContent content;
  final AttemptRecord attempt;
  final Map<String, String> answers;
  final Duration _offset;

  DateTime get serverNow => DateTime.now().add(_offset);

  /// "Restzeit": the module time left (server clock), as in the mobile app.
  Duration get remaining {
    final left = attempt.startedAt.add(Duration(minutes: content.durationMinutes)).difference(serverNow);
    return left.isNegative ? Duration.zero : left;
  }

  /// The Teil being worked on (from the attempt on a reload).
  int teil;
  SaveState saveState = SaveState.saved;
  bool submitting = false;

  Timer? _debounce;
  Future<void>? _inFlight;
  bool _dirty = false;
  bool _closed = false;

  static const saveDelay = Duration(milliseconds: 1500);

  int answeredIn(HoerenPart p) => p.itemIds.where((id) => answers[id] != null).length;
  int get answeredCount => content.parts.fold(0, (n, p) => n + answeredIn(p));

  bool canAnswer(String id) => !submitting;

  void setAnswer(String id, String? key) {
    if (!canAnswer(id)) return;
    if (key == null) {
      answers.remove(id);
    } else {
      answers[id] = key;
    }
    _changed();
  }

  /// A new Teil starts: saved at once, so a reload starts here again.
  Future<void> enterTeil(int t) async {
    teil = t;
    _dirty = true;
    notifyListeners();
    try {
      await flush();
    } catch (_) {}
  }

  void _changed() {
    _dirty = true;
    saveState = SaveState.saving;
    _debounce?.cancel();
    _debounce = Timer(saveDelay, flush);
    notifyListeners();
  }

  Future<void> flush() async {
    _debounce?.cancel();
    if (!_dirty) return _inFlight ?? Future.value();
    if (_inFlight != null) {
      await _inFlight;
      return flush();
    }
    _dirty = false;
    final snapshot = Map<String, String>.from(answers);
    final t = teil;
    _inFlight = repo.saveHoeren(attempt.id, snapshot, t).then((_) {
      if (!_dirty) saveState = SaveState.saved;
    }).catchError((Object _) {
      _dirty = true;
      saveState = SaveState.failed;
      if (!_closed) _debounce = Timer(const Duration(seconds: 5), flush);
    }).whenComplete(() {
      _inFlight = null;
      if (!_closed) notifyListeners();
    });
    return _inFlight;
  }

  Future<AttemptRecord> submit() async {
    submitting = true;
    notifyListeners();
    try {
      await flush();
      return await repo.submit(attempt.id, Map<String, String>.from(answers));
    } catch (_) {
      submitting = false;
      notifyListeners();
      rethrow;
    }
  }

  @override
  void dispose() {
    _closed = true;
    _debounce?.cancel();
    if (_dirty) unawaited(flush().catchError((Object _) {}));
    super.dispose();
  }
}
