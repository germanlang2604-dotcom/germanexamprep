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
        targetMode = j['targetMode'] as String? ?? 'ca',
        minWords = (j['minWords'] as num?)?.toInt() ?? 0,
        // Safety caps (supabase/functions/_shared/schreiben_limits.js); the
        // fallbacks are the B2 values for content uploaded before them.
        maxWords = (j['maxWords'] as num?)?.toInt() ?? ((j['teil'] as num).toInt() == 1 ? 500 : 350),
        maxChars = (j['maxChars'] as num?)?.toInt() ?? ((j['teil'] as num).toInt() == 1 ? 4000 : 2800),
        suggestedMin = (j['suggestedMin'] as num?)?.toInt() ?? 0,
        recipient = j['recipient'] as String?,
        register = j['register'] as String?,
        title = j['title'] as String? ?? '',
        question = j['question'] as String? ?? '';

  final int teil;
  final String kind;
  final String situation;
  final List<String> points;
  final String hints;
  final int targetWords;

  /// 'min' ("mindestens 150 Wörter", B2 Teil 1) or 'ca' ("ca. 100 Wörter").
  final String targetMode;

  /// Safety cap against abuse (about 3× the target): typing stops there.
  final int maxWords;
  final int maxChars;

  String get targetLabel => targetMode == 'min' ? 'mindestens $targetWords Wörter' : 'ca. $targetWords Wörter';

  /// Whether [text] stays within the safety cap.
  bool fits(String text) => text.length <= maxChars && countWords(text) <= maxWords;

  /// Half of the target: below it, Aufgabenerfüllung is scored 0.
  final int minWords;
  final int suggestedMin;
  final String? recipient;
  final String? register;

  /// Goethe C1 Teil 1: the forum topic ("Für immer ins Ausland?") and its question.
  final String title;
  final String question;

  String get typeLabel => switch (kind) {
        'write_forum' => 'Forumsbeitrag',
        'write_letter_choice' => 'Brief / E-Mail',
        'write_argument_choice' => 'Stellungnahme',
        _ => 'Nachricht',
      };
}

/// telc Deutsch B2: one of two letter tasks (A or B), chosen by the candidate.
class SchreibenTask {
  SchreibenTask(Map j)
      : key = j['key'] as String,
        type = j['type'] as String? ?? '',
        intro = j['intro'] as String? ?? '',
        adTitle = (j['ad'] as Map?)?['title'] as String? ?? '',
        adSlogan = (j['ad'] as Map?)?['slogan'] as String? ?? '',
        adBody = (j['ad'] as Map?)?['body'] as String? ?? '',
        adPrice = (j['ad'] as Map?)?['price'] as String? ?? '',
        adEmail = (j['ad'] as Map?)?['email'] as String? ?? '',
        adWeb = (j['ad'] as Map?)?['web'] as String? ?? '',
        task = j['task'] as String? ?? '',
        pointsRule = j['pointsRule'] as String? ?? '',
        points = [for (final p in (j['points'] as List? ?? const [])) p as String],
        planning = j['planning'] as String? ?? '',
        quotes = const [],
        isThema = false;

  /// telc Deutsch C1: Thema 1 or 2 (a situation, the task and two quotes as first ideas).
  SchreibenTask.thema(Map j)
      : key = j['key'] as String,
        type = j['textType'] as String? ?? '',
        intro = j['situation'] as String? ?? '',
        adTitle = '',
        adSlogan = '',
        adBody = '',
        adPrice = '',
        adEmail = '',
        adWeb = '',
        task = j['task'] as String? ?? '',
        pointsRule = '',
        points = const [],
        planning = '',
        quotes = [for (final q in (j['quotes'] as List? ?? const [])) q as String],
        isThema = true;

  /// telc C1: the two quotes; empty for a B2 letter task.
  final List<String> quotes;

  /// telc C1: a theme ("Thema 1") rather than a letter task ("Aufgabe A").
  final bool isThema;
  final String key;
  final String type;
  final String intro;
  final String adTitle;
  final String adSlogan;
  final String adBody;
  final String adPrice;
  final String adEmail;

  /// The ad's contact line: an e-mail or a web address.
  final String adWeb;
  final String task;
  final String pointsRule;
  final List<String> points;
  final String planning;
}

class SchreibenContent {
  SchreibenContent(Map<String, dynamic> j)
      : durationMinutes = (j['durationMinutes'] as num?)?.toInt() ?? 75,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        choice = j['choice'] == true,
        general = j['general'] as String? ?? '',
        tasks = [
          for (final t in (j['tasks'] as List? ?? const [])) SchreibenTask(t as Map),
          for (final t in (j['themes'] as List? ?? const [])) SchreibenTask.thema(t as Map),
        ],
        parts = [for (final p in j['parts'] as List) SchreibenPart(p as Map)];

  /// telc: the candidate chooses task A or B and writes one text.
  final bool choice;
  final String general;
  final List<SchreibenTask> tasks;

  SchreibenTask? task(String? key) => tasks.where((t) => t.key == key).firstOrNull;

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

/// Texts held back by the daily evaluation limit, taken over into the empty
/// fields of [current] (within the length caps). Null when nothing is taken.
Map<int, String>? mergeHeldTexts(Map<int, String> current, Map<String, String> held, List<SchreibenPart> parts) {
  final out = Map<int, String>.from(current);
  var any = false;
  for (final p in parts) {
    final t = held['${p.teil}'] ?? '';
    if (t.trim().isEmpty || (out[p.teil] ?? '').trim().isNotEmpty) continue;
    out[p.teil] = p.fits(t) ? t : t.substring(0, t.length.clamp(0, p.maxChars));
    any = true;
  }
  return any ? out : null;
}
