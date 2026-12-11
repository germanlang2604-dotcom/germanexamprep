import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import 'exam_repository.dart';
import 'lesen_content.dart';

enum SaveState { saved, saving, failed }

/// A highlighted range [start, end) inside one text block.
class Mark {
  const Mark(this.start, this.end);
  final int start;
  final int end;
  Map<String, int> toJson() => {'s': start, 'e': end};
}

/// One attempt in progress: answers, autosave, timer and highlights.
///
/// Time runs from the attempt's started_at on the server; the device clock
/// is only used through its offset to the database clock, so closing the
/// tab does not stop it. At zero the attempt is submitted automatically.
class ExamSession extends ChangeNotifier {
  ExamSession({
    required this.repo,
    required this.content,
    required this.attempt,
    required Duration clockOffset,
    this.onTimeUp,
    this.second,
    this.secondIds = const {},
  })  : _offset = clockOffset,
        answers = {
          for (final a in [attempt, ?second])
            for (final e in a.answers.entries)
              if (e.value is String && (e.value as String).isNotEmpty) e.key: e.value as String,
        } {
    _loadMarks();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  final ExamRepository repo;
  final LesenContent content;
  final AttemptRecord attempt;

  /// telc block: the Sprachbausteine attempt, taken in the same 90 minutes;
  /// its items ([secondIds]) are saved and handed in with it.
  final AttemptRecord? second;
  final Set<String> secondIds;

  Map<String, String> _own(Map<String, String> all, {required bool ofSecond}) =>
      {for (final e in all.entries) if (secondIds.contains(e.key) == ofSecond) e.key: e.value};
  final Duration _offset;
  final VoidCallback? onTimeUp;

  final Map<String, String> answers;
  final Map<String, List<Mark>> marks = {};
  int teilIndex = 0;
  bool highlighter = false;
  SaveState saveState = SaveState.saved;
  bool submitting = false;
  bool timeUp = false;

  Timer? _ticker;
  Timer? _debounce;
  Future<void>? _inFlight;
  bool _dirty = false;

  static const saveDelay = Duration(milliseconds: 1500);

  Duration get duration => Duration(minutes: content.durationMinutes);

  DateTime get serverNow => DateTime.now().add(_offset);

  Duration get remaining {
    final left = attempt.startedAt.add(duration).difference(serverNow);
    return left.isNegative ? Duration.zero : left;
  }

  LesenPart get part => content.parts[teilIndex];

  int answeredIn(LesenPart p) => p.itemIds.where((id) => answers[id] != null).length;
  int get answeredCount => content.parts.fold(0, (n, p) => n + answeredIn(p));
  int get unansweredCount => content.itemCount - answeredCount;

  /// Item that already uses [key] in the same Teil (for once-only Teile).
  String? usedBy(LesenPart p, String key, {String? except}) => keyUsedBy(p, answers, key, except: except);

  void goTo(int index) {
    if (index < 0 || index >= content.parts.length || index == teilIndex) return;
    teilIndex = index;
    flush();
    notifyListeners();
  }

  /// Sets or (with null) clears an answer. In once-only Teile a key that
  /// another item uses is refused (the UI shows it as used).
  void setAnswer(String id, String? key) {
    if (submitting || timeUp) return;
    final p = content.partOf(id);
    if (key != null && usedBy(p, key, except: id) != null) return;
    if (key == null) {
      answers.remove(id);
    } else {
      answers[id] = key;
    }
    _dirty = true;
    saveState = SaveState.saving;
    _debounce?.cancel();
    _debounce = Timer(saveDelay, flush);
    notifyListeners();
  }

  /// Saves now if anything changed since the last save.
  Future<void> flush() async {
    _debounce?.cancel();
    if (!_dirty) return _inFlight ?? Future.value();
    if (_inFlight != null) {
      await _inFlight;
      return flush();
    }
    _dirty = false;
    final snapshot = Map<String, String>.from(answers);
    final saves = [
      repo.saveAnswers(attempt.id, _own(snapshot, ofSecond: false)),
      if (second != null) repo.saveAnswers(second!.id, _own(snapshot, ofSecond: true)),
    ];
    _inFlight = Future.wait(saves).then((_) {
      if (!_dirty) saveState = SaveState.saved;
    }).catchError((Object _) {
      _dirty = true;
      saveState = SaveState.failed;
      _debounce = Timer(const Duration(seconds: 5), flush);
    }).whenComplete(() {
      _inFlight = null;
      notifyListeners();
    });
    return _inFlight;
  }

  void toggleHighlighter() {
    highlighter = !highlighter;
    notifyListeners();
  }

  void addMark(String block, int start, int end) {
    if (end <= start) return;
    final list = [...?marks[block], Mark(start, end)]..sort((a, b) => a.start.compareTo(b.start));
    final merged = <Mark>[];
    for (final m in list) {
      if (merged.isNotEmpty && m.start <= merged.last.end) {
        final last = merged.removeLast();
        merged.add(Mark(last.start, m.end > last.end ? m.end : last.end));
      } else {
        merged.add(m);
      }
    }
    marks[block] = merged;
    _saveMarks();
    notifyListeners();
  }

  void clearMarks({String? prefix}) {
    marks.removeWhere((k, _) => prefix == null || k.startsWith(prefix));
    _saveMarks();
    notifyListeners();
  }

  // Highlights belong to this attempt and stay on this device only.
  String get _marksKey => 'gep.marks.${attempt.id}';

  void _loadMarks() {
    try {
      final raw = web.window.localStorage.getItem(_marksKey);
      if (raw == null) return;
      final m = jsonDecode(raw) as Map<String, dynamic>;
      m.forEach((k, v) {
        marks[k] = [for (final r in v as List) Mark(r['s'] as int, r['e'] as int)];
      });
    } catch (_) {}
  }

  void _saveMarks() {
    try {
      web.window.localStorage.setItem(_marksKey, jsonEncode(marks.map((k, v) => MapEntry(k, [for (final m in v) m.toJson()]))));
    } catch (_) {}
  }

  void _tick() {
    if (submitting || timeUp) return;
    if (remaining == Duration.zero) {
      timeUp = true;
      notifyListeners();
      onTimeUp?.call();
    } else {
      notifyListeners();
    }
  }

  /// Submits to web-submit (saves first so the server has the latest answers).
  Future<AttemptRecord> submit() async {
    submitting = true;
    notifyListeners();
    try {
      await flush();
      final all = Map<String, String>.from(answers);
      final res = await repo.submit(attempt.id, second == null ? all : _own(all, ofSecond: false));
      if (second != null) {
        try {
          await repo.submit(second!.id, _own(all, ofSecond: true));
        } on SubmitException catch (e) {
          if (!e.alreadySubmitted) rethrow;
        }
      }
      _ticker?.cancel();
      return res;
    } catch (_) {
      submitting = false;
      notifyListeners();
      rethrow;
    }
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _debounce?.cancel();
    if (_dirty && !submitting) {
      final all = Map<String, String>.from(answers);
      repo.saveAnswers(attempt.id, second == null ? all : _own(all, ofSecond: false));
      if (second != null) repo.saveAnswers(second!.id, _own(all, ofSecond: true));
    }
    super.dispose();
  }
}
