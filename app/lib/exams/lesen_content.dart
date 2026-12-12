// Typed view of a Lesen module's `content` (web_exam_modules.content).
// It holds tasks and texts only; answers arrive after submitting.

class Choice {
  const Choice(this.key, this.text);
  factory Choice.fromJson(Map j) => Choice(j['key'] as String, j['text'] as String);
  final String key;
  final String text;
}

/// A piece of a Teil 2 paragraph: text, or the gap with item [gap].
class Segment {
  const Segment({this.text, this.gap});
  factory Segment.fromJson(Map j) => Segment(text: j['text'] as String?, gap: j['gap'] as String?);
  final String? text;
  final String? gap;
}

class Person {
  const Person({required this.key, required this.name, required this.text, this.role = ''});
  final String key;
  final String name;
  final String text;

  /// Goethe C1 Teil 4: what the person does ("Professorin für …").
  final String role;
}

/// A gap with its own options (Goethe C1 Lesen Teil 1).
class GapItem {
  const GapItem({required this.id, required this.options});
  final String id;
  final List<Choice> options;
}

class Statement {
  const Statement(this.id, this.text);
  final String id;
  final String text;
}

class McItem {
  const McItem({required this.id, required this.stem, required this.options});
  final String id;
  final String stem;
  final List<Choice> options;
}

class Opinion {
  const Opinion({required this.key, required this.text, required this.signature});
  final String key;
  final String text;
  final String signature;
}

class Section {
  const Section({required this.id, required this.section, required this.text});
  final String id;
  final String section;
  final String text;
}

sealed class LesenPart {
  LesenPart(Map j)
      : teil = (j['teil'] as num).toInt(),
        label = j['label'] as String? ?? 'Lesen Teil ${(j['teil'] as num).toInt()}',
        recommendedMinutes = (j['recommendedMinutes'] as num?)?.toInt() ?? 0,
        // telc sources call the situation/task line "rubric".
        situation = (j['situation'] ?? j['rubric']) as String? ?? '',
        task = (j['task'] ?? j['rubricItems']) as String? ?? '',
        overline = j['overline'] as String? ?? '';

  factory LesenPart.fromJson(Map j) => switch (j['kind']) {
        'match_persons' => PersonsPart(j),
        'gap_sentences' => GapPart(j),
        'mc_article' => McPart(j),
        'match_headings_opinions' => OpinionsPart(j),
        'match_sections' => SectionsPart(j),
        'gap_options' => GapOptionsPart(j),
        // telc Deutsch B2 Leseverstehen and Sprachbausteine.
        'match_headings' => SectionsPart({
            ...j,
            'documentTitle': '',
            'items': [
              for (final t in j['texts'] as List)
                {'id': t['id'], 'section': 'Text ${t['id']}', 'text': (t['paragraphs'] as List).join('\n\n')},
            ],
          }),
        'mc_articles' => McPart({
            ...j,
            'paragraphs': [
              for (final a in j['articles'] as List) ...[
                if ((a['title'] as String? ?? '').isNotEmpty) a['title'],
                ...(a['paragraphs'] as List),
              ],
            ],
          }),
        'match_ads' => AdsPart(j),
        'gap_box' => GapPart({...j, 'sentences': j['box']}),
        // telc Deutsch C1 Leseverstehen Teil 2: questions for paragraphs a–e
        // (a paragraph may answer several questions; the questions come first).
        'match_paragraphs' => PersonsPart({
            ...j,
            'persons': [
              for (final para in j['paragraphs'] as List)
                {'key': para['key'], 'name': 'Abschnitt ${(para['key'] as String).toUpperCase()}', 'text': para['text']},
            ],
            'items': [
              for (final i in j['items'] as List)
                {'id': i['id'], 'statement': _question(j['stemPrefix'] as String? ?? '', i['question'] as String)},
            ],
          }),
        // telc Deutsch C1 Leseverstehen Teil 3: richtig / falsch / nicht im Text,
        // and the heading of the text (item 24).
        'judge_text' => JudgePart(j),
        final k => throw FormatException('unknown Teil kind $k'),
      };

  /// "In welchem Abschnitt ..." + "gibt der Autor einen Rat?" -> one question.
  static String _question(String prefix, String q) {
    final p = prefix.replaceAll(RegExp(r'\s*(\.\.\.|…)\s*$'), '').trim();
    return p.isEmpty ? q : '$p $q';
  }

  final int teil;

  /// Header of the Teil: "Lesen Teil 2", "Sprachbausteine Teil 1".
  final String label;
  final int recommendedMinutes;
  final String situation;
  final String task;

  /// Line above the title ("NATUR UND TECHNIK"); empty when there is none.
  final String overline;

  /// Situation and task as one line (C1 sources hold the task in the situation).
  String get instructions => [situation, task].where((t) => t.trim().isNotEmpty).join(' ');

  List<String> get itemIds;

  /// Keys that may be used once only in this Teil (null: no such rule).
  List<String>? get uniqueKeys => null;

  String get range => '${itemIds.first}–${itemIds.last}';
}

class PersonsPart extends LesenPart {
  PersonsPart(super.j)
      : persons = [
          for (final p in j['persons'] as List)
            Person(key: p['key'], name: p['name'], text: p['text'], role: p['role'] as String? ?? ''),
        ],
        title = j['title'] as String? ?? '',
        nobodyKey = j['nobodyKey'] as String?,
        nobodyName = 'niemand',
        questionsFirst = j['kind'] == 'match_paragraphs',
        items = [for (final i in j['items'] as List) Statement(i['id'], i['statement'])];

  /// telc Leseverstehen Teil 3: ads a–l for situations, "x" when none fits,
  /// each ad at most once.
  PersonsPart._ads(super.j)
      : persons = [
          for (final a in j['ads'] as List)
            Person(
              key: a['key'] as String,
              name: a['title'] as String? ?? '',
              text: [a['text'], a['contact']].whereType<String>().where((x) => x.isNotEmpty).join('\n'),
            ),
        ],
        title = '',
        nobodyKey = j['noneKey'] as String? ?? 'x',
        nobodyName = 'keine Anzeige',
        questionsFirst = false,
        items = [for (final s in j['situations'] as List) Statement(s['id'] as String, s['text'] as String)];
  final List<Person> persons;
  final List<Statement> items;
  final String title;

  /// Goethe C1 Teil 4: the key for "nobody says this" ("0"), or null.
  final String? nobodyKey;

  /// What the [nobodyKey] choice is called ("niemand", "keine Anzeige").
  final String nobodyName;

  /// telc C1 Teil 2: the questions are shown before the text.
  final bool questionsFirst;
  @override
  List<String> get itemIds => [for (final i in items) i.id];
}

/// telc Leseverstehen Teil 3 (see PersonsPart._ads).
class AdsPart extends PersonsPart {
  AdsPart(super.j) : super._ads();
  @override
  List<String> get uniqueKeys => [for (final p in persons) p.key];
}

class GapPart extends LesenPart {
  GapPart(super.j)
      : title = j['title'] as String? ?? '',
        lead = j['lead'] as String? ?? '',
        paragraphs = [
          for (final p in j['paragraphs'] as List) [for (final s in p as List) Segment.fromJson(s)],
        ],
        sentences = [for (final s in j['sentences'] as List) Choice.fromJson(s)],
        wordBox = j['kind'] == 'gap_box',
        ids = [for (final i in j['items'] as List) i['id'] as String];
  final String title;
  final String lead;
  final List<List<Segment>> paragraphs;
  final List<Choice> sentences;

  /// telc Sprachbausteine Teil 2: a box of words instead of sentences.
  final bool wordBox;
  final List<String> ids;
  @override
  List<String> get itemIds => ids;
  @override
  List<String> get uniqueKeys => [for (final s in sentences) s.key];
}

class McPart extends LesenPart {
  McPart(super.j)
      : title = j['title'] as String? ?? '',
        lead = j['lead'] as String? ?? '',
        paragraphs = [for (final p in j['paragraphs'] as List) p as String],
        items = [
          for (final i in j['items'] as List)
            McItem(id: i['id'], stem: i['stem'], options: [for (final o in i['options'] as List) Choice.fromJson(o)]),
        ];
  final String title;
  final String lead;
  final List<String> paragraphs;
  final List<McItem> items;
  @override
  List<String> get itemIds => [for (final i in items) i.id];
}

class OpinionsPart extends LesenPart {
  OpinionsPart(super.j)
      : opinions = [
          for (final o in j['opinions'] as List) Opinion(key: o['key'], text: o['text'], signature: o['signature'] ?? ''),
        ],
        items = [for (final i in j['items'] as List) Statement(i['id'], i['heading'])];
  final List<Opinion> opinions;
  final List<Statement> items;
  @override
  List<String> get itemIds => [for (final i in items) i.id];
  @override
  List<String> get uniqueKeys => [for (final o in opinions) o.key];
}

class SectionsPart extends LesenPart {
  SectionsPart(super.j)
      : documentTitle = j['documentTitle'] as String? ?? '',
        headings = [for (final h in j['headings'] as List) Choice.fromJson(h)],
        items = [for (final i in j['items'] as List) Section(id: i['id'], section: i['section'], text: i['text'])];
  final String documentTitle;
  final List<Choice> headings;
  final List<Section> items;
  @override
  List<String> get itemIds => [for (final i in items) i.id];
  @override
  List<String> get uniqueKeys => [for (final h in headings) h.key];
}

/// telc Deutsch C1 Leseverstehen Teil 3: a text of numbered paragraphs with a
/// hidden heading; statements are richtig (+), falsch (-) or nicht im Text
/// (x); then the heading of the text is chosen (a–c, item [macroId]).
class JudgePart extends LesenPart {
  JudgePart(super.j)
      : titlePlaceholder = j['titlePlaceholder'] as String? ?? '',
        itemsHeading = j['itemsHeading'] as String? ?? '',
        paragraphs = [for (final p in j['paragraphs'] as List) (n: (p['n'] as num).toInt(), text: p['text'] as String)],
        options = [for (final o in j['options'] as List) Choice.fromJson(o)],
        items = [for (final i in j['items'] as List) Statement(i['id'] as String, i['statement'] as String)],
        macroId = (j['macro'] as Map)['id'] as String,
        macroRubric = (j['macro'] as Map)['rubric'] as String? ?? '',
        macroOptions = [for (final o in (j['macro'] as Map)['options'] as List) Choice.fromJson(o)];
  final String titlePlaceholder;
  final String itemsHeading;
  final List<({int n, String text})> paragraphs;
  final List<Choice> options;
  final List<Statement> items;
  final String macroId;
  final String macroRubric;
  final List<Choice> macroOptions;
  @override
  List<String> get itemIds => [for (final i in items) i.id, macroId];
}

class GapOptionsPart extends LesenPart {
  GapOptionsPart(super.j)
      : title = j['title'] as String? ?? '',
        lead = j['lead'] as String? ?? '',
        paragraphs = [
          for (final p in j['paragraphs'] as List) [for (final s in p as List) Segment.fromJson(s)],
        ],
        items = [
          for (final i in j['items'] as List)
            GapItem(id: i['id'], options: [for (final o in i['options'] as List) Choice.fromJson(o)]),
        ];
  final String title;
  final String lead;
  final List<List<Segment>> paragraphs;
  final List<GapItem> items;
  @override
  List<String> get itemIds => [for (final i in items) i.id];

  GapItem? item(String id) {
    for (final i in items) {
      if (i.id == id) return i;
    }
    return null;
  }
}

class LesenContent {
  LesenContent(Map j)
      : durationMinutes = (j['durationMinutes'] as num?)?.toInt() ?? 65,
        pauseAfterMinutes = 0,
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        blockModules = [for (final m in ((j['block'] as Map?)?['modules'] as List? ?? const [])) m as String],
        parts = [
          for (final p in j['parts'] as List)
            LesenPart.fromJson(j['provider'] == 'telc' ? {...p as Map, 'label': '${_telcName(j['module'])} Teil ${p['teil']}'} : p as Map),
        ];

  /// telc Deutsch B2: Leseverstehen (Teile 1–3) and Sprachbausteine (Teile
  /// 1–2) as one 90-minute block with five tabs; the Sprachbausteine Teile
  /// are numbered 4 and 5 inside the block.
  LesenContent.block(Map lesen, Map sprachbausteine)
      : durationMinutes = (lesen['block']?['minutes'] as num?)?.toInt() ?? 90,
        pauseAfterMinutes = (lesen['block']?['pauseAfterMinutes'] as num?)?.toInt() ?? 0,
        mediaBase = lesen['mediaBase'] as String? ?? '',
        mediaPath = lesen['mediaPath'] as String? ?? '',
        blockModules = const ['lesen', 'sprachbausteine'],
        parts = [
          for (final p in lesen['parts'] as List)
            LesenPart.fromJson({...p as Map, 'label': 'Leseverstehen Teil ${p['teil']}'}),
          for (final p in sprachbausteine['parts'] as List)
            LesenPart.fromJson({
              ...p as Map,
              'teil': (lesen['parts'] as List).length + (p['teil'] as num).toInt(),
              // telc C1: one Sprachbausteine text without Teile.
              'label': (sprachbausteine['parts'] as List).length == 1 ? 'Sprachbausteine' : 'Sprachbausteine Teil ${p['teil']}',
            }),
        ];

  static String _telcName(Object? module) => module == 'sprachbausteine' ? 'Sprachbausteine' : 'Leseverstehen';

  final int durationMinutes;

  /// telc C1: the pause after the Lesen + Sprachbausteine block (minutes; 0 = none).
  final int pauseAfterMinutes;

  /// Modules taken together in one block (telc: lesen + sprachbausteine).
  final List<String> blockModules;
  final String mediaBase;
  final String mediaPath;
  final List<LesenPart> parts;

  int get itemCount => parts.fold(0, (n, p) => n + p.itemIds.length);

  /// Full URL of an image file, or null when there is none.
  String? mediaUrl(String? file) =>
      file == null || file.isEmpty || mediaBase.isEmpty ? null : '$mediaBase$mediaPath$file';

  LesenPart partOf(String itemId) => parts.firstWhere((p) => p.itemIds.contains(itemId));
}

/// Item in [p] that already uses [key] (once-only Teile), ignoring [except].
String? keyUsedBy(LesenPart p, Map<String, String> answers, String key, {String? except}) {
  // Only keys of the once-only list (telc Teil 3: "x" may be used again).
  if (p.uniqueKeys == null || !p.uniqueKeys!.contains(key)) return null;
  for (final id in p.itemIds) {
    if (id != except && answers[id] == key) return id;
  }
  return null;
}
