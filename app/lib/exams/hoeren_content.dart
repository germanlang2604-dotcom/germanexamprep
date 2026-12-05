// Typed view of a Hören module's `content` (web_exam_modules.content).
// It holds tasks, speakers, audio file names and the official timing only;
// no answers, transcripts or evidence.

import 'lesen_content.dart' show Choice;

/// One task: richtig/falsch ('rf'), a/b/c ('mc') or who-says-what ('who').
class HoerenItem {
  HoerenItem(Map j)
      : id = j['id'] as String,
        kind = j['kind'] as String,
        text = (j['statement'] ?? j['stem'] ?? '') as String,
        options = [for (final o in (j['options'] as List? ?? const [])) Choice.fromJson(o as Map)];
  final String id;
  final String kind;
  final String text;
  final List<Choice> options;
}

/// Teil 1: one short text with its two tasks.
class HoerenText {
  HoerenText(Map j)
      : id = j['id'] as String,
        audio = j['audio'] as String,
        items = [for (final i in j['items'] as List) HoerenItem(i as Map)];
  final String id;
  final String audio;
  final List<HoerenItem> items;
}

/// Teil 3: a speaker (moderator or guest).
class HoerenSpeaker {
  HoerenSpeaker(Map j)
      : key = j['key'] as String,
        name = j['name'] as String? ?? '',
        role = j['role'] as String? ?? '',
        image = j['image'] as String?;
  final String key;
  final String name;
  final String role;
  final String? image;
}

class HoerenPart {
  HoerenPart(Map j)
      : teil = (j['teil'] as num).toInt(),
        kind = j['kind'] as String,
        situation = j['situation'] as String? ?? '',
        task = j['task'] as String? ?? '',
        readSec = (j['readSec'] as num).toInt(),
        plays = (j['plays'] as num).toInt(),
        betweenSec = (j['betweenSec'] as num? ?? 0).toInt(),
        audio = j['audio'] as String?,
        texts = [for (final t in (j['texts'] as List? ?? const [])) HoerenText(t as Map)],
        speakers = [for (final s in (j['speakers'] as List? ?? const [])) HoerenSpeaker(s as Map)],
        ownItems = [for (final i in (j['items'] as List? ?? const [])) HoerenItem(i as Map)];

  final int teil;
  final String kind;
  final String situation;
  final String task;
  final int readSec;
  final int plays;
  final int betweenSec;

  /// One recording for the Teil (Teile 2–4); Teil 1 has one per text.
  final String? audio;
  final List<HoerenText> texts;
  final List<HoerenSpeaker> speakers;
  final List<HoerenItem> ownItems;

  List<HoerenItem> get items => texts.isEmpty ? ownItems : [for (final t in texts) ...t.items];
  List<String> get itemIds => [for (final i in items) i.id];

  /// Recordings in the order they are played: Teil 1 text by text.
  List<String> get audioFiles => texts.isEmpty ? [?audio] : [for (final t in texts) t.audio];

  /// Situation sentence (if any) followed by the fixed task sentence.
  String get instructions => [situation, task].where((s) => s.isNotEmpty).join(' ');

  /// Range shown in headers: "Aufgaben 1–10".
  String get range => items.isEmpty ? '' : '${items.first.id}–${items.last.id}';
}

class HoerenContent {
  HoerenContent(Map<String, dynamic> j)
      : exam = (j['exam'] as num?)?.toInt() ?? 0,
        itemCount = (j['itemCount'] as num?)?.toInt() ?? 30,
        checkSec = (j['checkSec'] as num?)?.toInt() ?? 60,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        commonPath = j['commonPath'] as String? ?? '',
        signal = j['signal'] as String?,
        parts = [for (final p in j['parts'] as List) HoerenPart(p as Map)];

  final int exam;
  final int itemCount;
  final int checkSec;
  final String mediaBase;
  final String mediaPath;
  final String commonPath;
  final String? signal;
  final List<HoerenPart> parts;

  String mediaUrl(String file) => '$mediaBase$mediaPath$file';
  String? get signalUrl => signal == null || commonPath.isEmpty ? null : '$mediaBase$commonPath$signal';

  HoerenPart partOf(String itemId) => parts.firstWhere((p) => p.itemIds.contains(itemId));
}
