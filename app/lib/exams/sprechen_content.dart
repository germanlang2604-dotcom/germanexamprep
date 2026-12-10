// Typed view of a Sprechen module's `content`: the two topics, the
// partner's name, voice and topic card, the Teil 2 question with its
// Stichpunkte and pictures, audio file names and the Prüferin's fixed
// lines. The partner's presentation, facts and arguments stay on the server.

class SprechenTopic {
  SprechenTopic(Map j)
      : key = j['key'] as String,
        title = j['title'] as String? ?? '',
        input = j['input'] as String? ?? '',
        bullets = [for (final b in (j['bullets'] as List? ?? const [])) b as String];
  final String key;
  final String title;

  /// Goethe C1: a short text about the topic (empty for B2).
  final String input;
  final List<String> bullets;
}

class SprechenPartner {
  SprechenPartner(Map j)
      : name = j['name'] as String? ?? 'Partnerin',
        voice = j['voice'] as String? ?? 'coral',
        female = j['female'] != false,
        intro = j['intro'] as String? ?? '',
        introAudio = j['introAudio'] as String? ?? 'sprechen_partner_intro.m4a',
        presentationAudio = j['presentationAudio'] as String? ?? 'sprechen_teil1_partner.m4a',
        topic = SprechenTopic({'key': 'partner', ...(j['topic'] as Map? ?? const {})});
  final String name;
  final String voice;
  final bool female;
  final String intro;
  final String introAudio;
  final String presentationAudio;
  final SprechenTopic topic;

  /// "Ihre Partnerin" / "Ihr Partner".
  String get ihr => female ? 'Ihre Partnerin' : 'Ihr Partner';
}

class PrueferLine {
  PrueferLine(this.key, Map j)
      : file = j['file'] as String,
        text = j['text'] as String? ?? '',
        shared = j['shared'] == true;
  final String key;
  final String file;
  final String text;

  /// The same for every exam: lives in the common folder.
  final bool shared;
}

class SprechenContent {
  SprechenContent(Map<String, dynamic> j)
      : prepSec = (j['prepSec'] as num?)?.toInt() ?? 900,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        commonPath = j['commonPath'] as String? ?? '',
        lines = {
          for (final e in ((j['pruefer'] as Map?)?['lines'] as Map? ?? const {}).entries)
            e.key as String: PrueferLine(e.key as String, e.value as Map),
        },
        topics = [for (final t in (_part(j, 0)['topics'] as List? ?? const [])) SprechenTopic(t as Map)],
        partner = SprechenPartner(_part(j, 0)['partner'] as Map? ?? const {}),
        talkSec = (_part(j, 0)['talkSec'] as num?)?.toInt() ?? 240,
        questionSec = (_part(j, 0)['questionSec'] as num?)?.toInt() ?? 60,
        question = _part(j, 1)['question'] as String? ?? '',
        stichpunkte = [for (final s in (_part(j, 1)['stichpunkte'] as List? ?? const [])) s as String],
        questionAudio = _part(j, 1)['questionAudio'] as String? ?? 'sprechen_teil2_frage.m4a',
        turnSec = (_part(j, 1)['turnSec'] as num?)?.toInt() ?? 60,
        closeSec = (_part(j, 1)['closeSec'] as num?)?.toInt() ?? 45,
        minTurns = (_part(j, 1)['minTurns'] as num?)?.toInt() ?? 4,
        maxTurns = (_part(j, 1)['maxTurns'] as num?)?.toInt() ?? 6,
        maxSec = (_part(j, 1)['maxSec'] as num?)?.toInt() ?? 255,
        teil2Situation = _part(j, 1)['situation'] as String? ?? '',
        teil2Input = {
          for (final e in ((_part(j, 1)['input'] as Map?) ?? const {}).entries) '${e.key}': '${e.value ?? ''}',
        },
        agree = _part(j, 1)['agree'] == true;

  static Map _part(Map j, int i) {
    final parts = j['parts'] as List? ?? const [];
    return parts.length > i ? parts[i] as Map : const {};
  }

  final int prepSec;
  final String mediaBase;
  final String mediaPath;
  final String commonPath;
  final Map<String, PrueferLine> lines;
  final List<SprechenTopic> topics;
  final SprechenPartner partner;
  final int talkSec;
  final int questionSec;
  final String question;
  final List<String> stichpunkte;
  final String questionAudio;
  final int turnSec;
  final int closeSec;
  final int minTurns;
  final int maxTurns;

  /// Teil 2: after this many seconds (and [minTurns] user turns) the
  /// Prüferin asks for the summary.
  final int maxSec;

  /// Goethe C1 Teil 2: the situation, a short newspaper text (headline,
  /// subheadline, text) and that the two have to agree at the end.
  final String teil2Situation;
  final Map<String, String> teil2Input;
  final bool agree;

  SprechenTopic topic(String key) => topics.firstWhere((t) => t.key == key, orElse: () => topics.first);

  String? mediaUrl(String file) => mediaPath.isEmpty ? null : '$mediaBase$mediaPath$file';
  String? lineUrl(PrueferLine l) =>
      l.shared ? (commonPath.isEmpty ? null : '$mediaBase$commonPath${l.file}') : mediaUrl(l.file);
}

/// Maximum points of the Sprechen parts, from the evaluation (B2 when it
/// has none): B2 Vortrag 32, Fragen 12, Diskussion 40, Aussprache 16;
/// C1 40 / 12 / 32 / 16.
Map<String, int> sprechenMax(Map<String, dynamic>? criteria) {
  final m = criteria?['max'];
  int g(String k, int d) => m is Map && m[k] is num ? (m[k] as num).round() : d;
  return {'vortrag': g('vortrag', 32), 'fragen': g('fragen', 12), 'diskussion': g('diskussion', 40), 'aussprache': g('aussprache', 16)};
}
