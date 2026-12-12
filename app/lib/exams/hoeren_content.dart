// Typed view of a Hören module's `content` (web_exam_modules.content).
// It holds tasks, speakers and one audio file name per Teil only; no
// answers, transcripts or evidence. Reading times, signals and the second
// playback are inside the recordings.

import 'lesen_content.dart' show Choice;

/// One task: richtig/falsch ('rf'), a/b/c ('mc') or who-says-what ('who').
class HoerenItem {
  /// [partKind]: the Teil's kind, for items that carry no kind of their own
  /// (telc: every item of a Teil is the same kind).
  HoerenItem(Map j, {String partKind = ''})
      : id = j['id'] as String,
        kind = j['kind'] as String? ?? kindOfPart(partKind),
        text = (j['statement'] ?? j['stem'] ?? j['speaker'] ?? j['cue'] ?? '') as String,
        section = (j['section'] as num?)?.toInt(),
        options = [for (final o in (j['options'] as List? ?? const [])) Choice.fromJson(o as Map)];
  /// telc Teile: listen_rf -> 'rf', listen_mc -> 'mc'.
  static String kindOfPart(String partKind) => switch (partKind) {
        'listen_rf' => 'rf',
        'listen_mc' => 'mc',
        // telc C1: speakers to statements a–j; notes in the slide gaps.
        'listen_match' => 'match',
        'listen_notes' => 'notes',
        _ => partKind,
      };

  final String id;
  final String kind;
  final String text;

  /// Goethe C1 Teil 3: the Abschnitt the task belongs to.
  final int? section;
  final List<Choice> options;
}

/// Teil 1: one short text with its two tasks.
class HoerenText {
  HoerenText(Map j)
      : id = j['id'] as String,
        items = [for (final i in j['items'] as List) HoerenItem(i as Map)];
  final String id;
  final List<HoerenItem> items;
}

/// Teil 3: a speaker (moderator or guest).
class HoerenSpeaker {
  HoerenSpeaker(Map j)
      : key = j['key'] as String,
        name = j['name'] as String? ?? '',
        role = j['role'] as String? ?? '';
  final String key;
  final String name;
  final String role;

  /// Answer option text: "Frau Wiese (Musikerin)", or the name alone ("Moderator").
  String get optionLabel => role.isEmpty ? name : '$name ($role)';
}

/// telc C1 Hören Teil 3: one slide of the hand-out; a line is text or a gap.
class HoerenSlide {
  const HoerenSlide({required this.title, required this.lines});
  final String title;
  final List<({String? text, String? gap})> lines;
}

class HoerenPart {
  HoerenPart(Map j)
      : teil = (j['teil'] as num).toInt(),
        kind = j['kind'] as String,
        situation = j['situation'] as String? ?? '',
        // telc sources call the task line "rubric".
        task = (j['task'] ?? j['rubric']) as String? ?? '',
        plays = (j['plays'] as num?)?.toInt() ?? 1,
        audio = j['audio'] as String? ?? 'horen_teil${(j['teil'] as num).toInt()}.m4a',
        texts = [for (final t in (j['texts'] as List? ?? const [])) HoerenText(t as Map)],
        speakers = [for (final s in (j['speakers'] as List? ?? const [])) HoerenSpeaker(s as Map)],
        readingNote = j['readingNote'] as String? ?? '',
        statements = [for (final s in (j['statements'] as List? ?? const [])) Choice.fromJson(s as Map)],
        slides = [
          for (final s in (j['slides'] as List? ?? const []))
            HoerenSlide(
              title: (s as Map)['title'] as String? ?? '',
              lines: [for (final l in s['lines'] as List) (text: (l as Map)['text'] as String?, gap: l['gap'] as String?)],
            ),
        ],
        ownItems = [for (final i in (j['items'] as List? ?? const [])) HoerenItem(i as Map, partKind: j['kind'] as String? ?? '')];

  final int teil;
  final String kind;
  final String situation;
  final String task;
  /// How often the recording plays the text (1 or 2); for the instructions
  /// only, the repeat is inside the file.
  final int plays;

  /// The Teil's recording (narrator, reading times, signals, texts).
  final String audio;
  final List<HoerenText> texts;
  final List<HoerenSpeaker> speakers;
  final List<HoerenItem> ownItems;

  /// telc: "Lesen Sie jetzt die Aufgaben …" (the reading time is in the recording).
  final String readingNote;

  /// telc C1 Teil 1: the statements a–j (each for one speaker at most).
  final List<Choice> statements;

  /// telc C1 Teil 3: the hand-out slides with the gaps for the notes.
  final List<HoerenSlide> slides;

  List<HoerenItem> get items => texts.isEmpty ? ownItems : [for (final t in texts) ...t.items];
  List<String> get itemIds => [for (final i in items) i.id];

  /// Situation sentence (if any) followed by the fixed task sentence.
  String get instructions => [situation, task].where((s) => s.isNotEmpty).join(' ');

  /// Range shown in headers: "Aufgaben 1–10".
  String get range => items.isEmpty ? '' : '${items.first.id}–${items.last.id}';
}

class HoerenContent {
  HoerenContent(Map<String, dynamic> j)
      : exam = (j['exam'] as num?)?.toInt() ?? 0,
        itemCount = (j['itemCount'] as num?)?.toInt() ?? 30,
        durationMinutes = (j['durationMinutes'] as num?)?.toInt() ?? 40,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        commonPath = j['commonPath'] as String? ?? '',
        parts = [for (final p in j['parts'] as List) HoerenPart(p as Map)];

  final int exam;
  final int itemCount;
  /// Module time, as in the mobile app (40 minutes); the app hands in when it is over.
  final int durationMinutes;
  final String mediaBase;
  final String mediaPath;
  final String commonPath;
  final List<HoerenPart> parts;

  String mediaUrl(String file) => '$mediaBase$mediaPath$file';

  HoerenPart partOf(String itemId) => parts.firstWhere((p) => p.itemIds.contains(itemId));
}
