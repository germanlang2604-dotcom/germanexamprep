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

/// The solved example (item 0) of a Teil, shown as in the printed exam
/// (Goethe C1). [key] is its solution; [text] the statement or sentence;
/// [options] the choices of a gap.
class Example {
  const Example({required this.id, required this.key, this.text = '', this.options = const []});
  static Example? fromJson(Object? j) {
    if (j is! Map) return null;
    return Example(
      id: '${j['id'] ?? '0'}',
      key: '${j['key'] ?? ''}',
      text: (j['statement'] ?? j['text'] ?? '') as String,
      options: [for (final o in (j['options'] as List? ?? const [])) Choice.fromJson(o as Map)],
    );
  }

  final String id;
  final String key;
  final String text;
  final List<Choice> options;

  String get keyText => options.firstWhere((o) => o.key == key, orElse: () => Choice(key, '')).text;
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
        recommendedMinutes = (j['recommendedMinutes'] as num?)?.toInt() ?? 0,
        situation = j['situation'] as String? ?? '',
        task = j['task'] as String? ?? '',
        overline = j['overline'] as String? ?? '',
        example = Example.fromJson(j['example']);

  factory LesenPart.fromJson(Map j) => switch (j['kind']) {
        'match_persons' => PersonsPart(j),
        'gap_sentences' => GapPart(j),
        'mc_article' => McPart(j),
        'match_headings_opinions' => OpinionsPart(j),
        'match_sections' => SectionsPart(j),
        'gap_options' => GapOptionsPart(j),
        final k => throw FormatException('unknown Teil kind $k'),
      };

  final int teil;
  final int recommendedMinutes;
  final String situation;
  final String task;

  /// Line above the title ("NATUR UND TECHNIK"); empty when there is none.
  final String overline;

  /// The solved example (Goethe C1), or null.
  final Example? example;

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
        items = [for (final i in j['items'] as List) Statement(i['id'], i['statement'])];
  final List<Person> persons;
  final List<Statement> items;
  final String title;

  /// Goethe C1 Teil 4: the key for "nobody says this" ("0"), or null.
  final String? nobodyKey;
  @override
  List<String> get itemIds => [for (final i in items) i.id];
}

class GapPart extends LesenPart {
  GapPart(super.j)
      : title = j['title'] as String? ?? '',
        lead = j['lead'] as String? ?? '',
        paragraphs = [
          for (final p in j['paragraphs'] as List) [for (final s in p as List) Segment.fromJson(s)],
        ],
        sentences = [for (final s in j['sentences'] as List) Choice.fromJson(s)],
        ids = [for (final i in j['items'] as List) i['id'] as String];
  final String title;
  final String lead;
  final List<List<Segment>> paragraphs;
  final List<Choice> sentences;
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
        mediaBase = j['mediaBase'] as String? ?? '',
        mediaPath = j['mediaPath'] as String? ?? '',
        parts = [for (final p in j['parts'] as List) LesenPart.fromJson(p as Map)];

  final int durationMinutes;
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
  if (p.uniqueKeys == null) return null;
  for (final id in p.itemIds) {
    if (id != except && answers[id] == key) return id;
  }
  return null;
}
