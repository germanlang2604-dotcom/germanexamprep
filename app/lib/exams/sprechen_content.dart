// Typed view of a Sprechen module's `content`: the two topics, the
// partner's name, voice and topic card, the Teil 2 question with its
// Stichpunkte and pictures, audio file names and the Prüferin's fixed
// lines. The partner's presentation, facts and arguments stay on the server.

class SprechenTopic {
  SprechenTopic(Map j)
      : key = j['key'] as String,
        // telc: "text" and "cues" instead of "title" and "bullets".
        title = (j['title'] ?? j['text']) as String? ?? '',
        input = j['input'] as String? ?? '',
        bullets = [for (final b in ((j['bullets'] ?? j['cues']) as List? ?? const [])) b as String];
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
        presentationAudio = (j['presentationAudio'] ?? j['talkAudio']) as String? ?? 'sprechen_teil1_partner.m4a',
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
  SprechenContent(Map<String, dynamic> j) : this._(j, j['provider'] == 'telc', j['provider'] == 'telc' && j['level'] == 'c1');

  // telc B2: parts are Kennenlernen (0), Teil 1 (1), Diskussion (2), Planen (3);
  // telc C1: Präsentation with the summaries (0), Diskussion (1);
  // Goethe: Teil 1 (0), Teil 2 (1).
  SprechenContent._(Map<String, dynamic> j, bool telc, bool c1)
      : this.__(j, telc, c1, telc && !c1 ? 1 : 0, telc && !c1 ? 2 : 1);

  SprechenContent.__(Map<String, dynamic> j, this.telc, this.c1, int t1, int t2)
      : prepSec = (j['prepSec'] as num?)?.toInt() ?? 900,
        prueferMale = (j['pruefer'] as Map?)?['voice'] == 'cedar',
        sheet = _part(j, t1)['sheet'] as String? ?? '',
        summarySec = (_part(j, t1)['summarySec'] as num?)?.toInt() ?? 120,
        summaryRubric = _part(j, t1)['summaryRubric'] as String? ?? '',
        quotes = [
          for (final q in (_part(j, t2)['quotes'] as List? ?? const [])) (key: (q as Map)['key'] as String, text: q['text'] as String? ?? ''),
        ],
        discussionTasks = [for (final t in (_part(j, t2)['tasks'] as List? ?? const [])) t as String],
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        commonPath = j['commonPath'] as String? ?? '',
        lines = {
          for (final e in ((j['pruefer'] as Map?)?['lines'] as Map? ?? const {}).entries)
            e.key as String: PrueferLine(e.key as String, e.value as Map),
        },
        topics = [for (final t in (_part(j, t1)['topics'] as List? ?? const [])) SprechenTopic(t as Map)],
        partner = SprechenPartner(_part(j, t1)['partner'] as Map? ?? const {}),
        talkSec = (_part(j, t1)['talkSec'] as num?)?.toInt() ?? 240,
        questionSec = (_part(j, t1)['questionSec'] as num?)?.toInt() ?? 60,
        question = (telc ? _part(j, t2)['headline'] : _part(j, t2)['question']) as String? ?? '',
        stichpunkte = [for (final s in (_part(j, t2)['stichpunkte'] as List? ?? const [])) s as String],
        questionAudio = _part(j, t2)['questionAudio'] as String? ?? 'sprechen_teil2_frage.m4a',
        turnSec = (_part(j, t2)['turnSec'] as num?)?.toInt() ?? 60,
        closeSec = (_part(j, t2)['closeSec'] as num?)?.toInt() ?? 45,
        minTurns = (_part(j, t2)['minTurns'] as num?)?.toInt() ?? 4,
        maxTurns = (_part(j, t2)['maxTurns'] as num?)?.toInt() ?? 6,
        maxSec = (_part(j, t2)['maxSec'] as num?)?.toInt() ?? 255,
        teil2Situation = (_part(j, t2)['situation'] ?? (telc ? _part(j, t2)['rubric'] : null)) as String? ?? '',
        teil2Input = telc
            ? {
                'headline': '${_part(j, t2)['headline'] ?? ''}',
                'subheadline': '${_part(j, t2)['subheadline'] ?? ''}',
                'text': '${_part(j, t2)['text'] ?? ''}',
              }
            : {for (final e in ((_part(j, t2)['input'] as Map?) ?? const {}).entries) '${e.key}': '${e.value ?? ''}'},
        agree = _part(j, t2)['agree'] == true,
        kennenlernen = telc && !c1 ? _part(j, 0)['rubric'] as String? ?? '' : '',
        teil1Rubric = telc ? _part(j, t1)['rubric'] as String? ?? '' : '',
        planningTitle = telc && !c1 ? _part(j, 3)['title'] as String? ?? '' : '',
        planningTask = telc && !c1 ? _part(j, 3)['task'] as String? ?? '' : '';

  /// telc Deutsch C1: Teil 1A Präsentation (the candidate's sheet, two
  /// topics), Teil 1B summaries both ways, Teil 2 discussion of a quote
  /// (chosen by the server at the start; the partner starts).
  final bool c1;

  /// The examiner speaks with a male voice ("Prüfer" instead of "Prüferin").
  final bool prueferMale;
  final String sheet;
  final int summarySec;
  final String summaryRubric;
  final List<({String key, String text})> quotes;
  final List<String> discussionTasks;

  /// The quote of this exam ([key] from the transcript), or the first one.
  ({String key, String text})? quote(String? key) =>
      quotes.isEmpty ? null : quotes.firstWhere((q) => q.key == key, orElse: () => quotes.first);

  /// telc Deutsch B2: Kennenlernen, Teil 1 Über Erfahrungen sprechen, Teil 2
  /// Diskussion (the partner starts), Teil 3 Gemeinsam etwas planen.
  final bool telc;
  final String kennenlernen;
  final String teil1Rubric;
  final String planningTitle;
  final String planningTask;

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
