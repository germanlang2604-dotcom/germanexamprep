// Typed view of a Schreiben module's `content`: tasks only (the graders'
// expectations stay on the server).

class SchreibenPart {
  SchreibenPart(Map j)
      : teil = (j['teil'] as num).toInt(),
        kind = j['kind'] as String,
        situation = j['situation'] as String? ?? '',
        points = [for (final p in (j['points'] as List? ?? const [])) p as String],
        hints = j['hints'] as String? ?? '',
        targetWords = (j['targetWords'] as num?)?.toInt() ?? 0,
        minWords = (j['minWords'] as num?)?.toInt() ?? 0,
        suggestedMin = (j['suggestedMin'] as num?)?.toInt() ?? 0,
        image = j['image'] as String?,
        recipient = j['recipient'] as String?,
        register = j['register'] as String?;

  final int teil;
  final String kind;
  final String situation;
  final List<String> points;
  final String hints;
  final int targetWords;

  /// Half of the target: below it, Aufgabenerfüllung is scored 0.
  final int minWords;
  final int suggestedMin;
  final String? image;
  final String? recipient;
  final String? register;

  String get typeLabel => kind == 'write_forum' ? 'Forumsbeitrag' : 'Nachricht';
}

class SchreibenContent {
  SchreibenContent(Map<String, dynamic> j)
      : durationMinutes = (j['durationMinutes'] as num?)?.toInt() ?? 75,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        parts = [for (final p in j['parts'] as List) SchreibenPart(p as Map)];

  final int durationMinutes;
  final String mediaBase;
  final String mediaPath;
  final List<SchreibenPart> parts;

  String? mediaUrl(String? file) => file == null || mediaPath.isEmpty ? null : '$mediaBase$mediaPath$file';
}

/// Official word count (same rule as the server): words are separated by
/// white space; numbers and abbreviations are one word each; tokens without
/// a letter or digit ("–", "…") are not words.
int countWords(String text) {
  final t = text.trim();
  if (t.isEmpty) return 0;
  final word = RegExp(r'[\p{L}\p{N}]', unicode: true);
  return t.split(RegExp(r'\s+')).where(word.hasMatch).length;
}
