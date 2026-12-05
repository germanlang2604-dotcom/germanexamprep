import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/exam_session.dart';
import '../exams/lesen_content.dart';
import '../theme.dart';
import '../widgets/marked_text.dart';

/// Breakpoint for text left / questions right.
const twoColumnWidth = 1024.0;

/// Builds the body of the current Teil: two scrolling columns on wide
/// screens, one column below [twoColumnWidth].
class LesenTeilView extends StatelessWidget {
  const LesenTeilView({super.key, required this.session, required this.wide});
  final ExamSession session;
  final bool wide;

  @override
  Widget build(BuildContext context) {
    final p = session.part;
    final header = TeilHeader(part: p);
    final (Widget text, Widget questions) = switch (p) {
      final PersonsPart x => (_PersonsText(x, session), _PersonsQuestions(x, session)),
      final GapPart x => (_GapText(x, session), _GapQuestions(x, session)),
      final McPart x => (_McText(x, session), _McQuestions(x, session)),
      final OpinionsPart x => (_OpinionsText(x, session), _OpinionsQuestions(x, session)),
      final SectionsPart x => (_SectionsToc(x, session), _SectionsBody(x, session)),
    };
    if (p is SectionsPart || !wide) {
      // Teil 5 is one column on every screen: contents on top, § below.
      return SingleChildScrollView(
        key: PageStorageKey('teil-${p.teil}-single'),
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 40),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 860),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [header, const SizedBox(height: 20), text, const SizedBox(height: 28), questions],
            ),
          ),
        ),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(padding: const EdgeInsets.fromLTRB(28, 20, 28, 8), child: header),
        Expanded(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                flex: 11,
                child: SingleChildScrollView(
                  key: PageStorageKey('teil-${p.teil}-text'),
                  padding: const EdgeInsets.fromLTRB(28, 12, 24, 40),
                  child: text,
                ),
              ),
              const VerticalDivider(width: 1, color: C.line),
              Expanded(
                flex: 9,
                child: SingleChildScrollView(
                  key: PageStorageKey('teil-${p.teil}-questions'),
                  padding: const EdgeInsets.fromLTRB(24, 12, 28, 40),
                  child: questions,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class TeilHeader extends StatelessWidget {
  const TeilHeader({super.key, required this.part});
  final LesenPart part;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Teil ${part.teil}', style: headline(26)),
          const SizedBox(height: 8),
          Text('${part.situation} ${part.task}', style: const TextStyle(fontSize: 16, height: 1.5, color: C.ink)),
          const SizedBox(height: 4),
          Text('Aufgaben ${part.range} · about ${part.recommendedMinutes} min',
              style: const TextStyle(fontSize: 13.5, color: C.muted)),
        ],
      );
}

// ------------------------------------------------------------ shared controls

/// Optional picture from the media server; nothing is shown if it is missing.
class MediaImage extends StatelessWidget {
  const MediaImage(this.url, {super.key, this.height = 220, this.circle = false, this.alt = ''});
  final String? url;
  final double height;
  final bool circle;
  final String alt;

  @override
  Widget build(BuildContext context) {
    if (url == null) return const SizedBox.shrink();
    final img = Image.network(
      url!,
      height: height,
      width: circle ? height : null,
      fit: BoxFit.cover,
      semanticLabel: alt.isEmpty ? null : alt,
      excludeFromSemantics: alt.isEmpty,
      webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
      errorBuilder: (_, _, _) => const SizedBox.shrink(),
      frameBuilder: (context, child, frame, sync) => frame == null && !sync ? const SizedBox.shrink() : child,
    );
    return circle ? ClipOval(child: img) : ClipRRect(borderRadius: BorderRadius.circular(12), child: img);
  }
}

class ItemNumber extends StatelessWidget {
  const ItemNumber(this.id, {super.key, this.answered = false});
  final String id;
  final bool answered;

  @override
  Widget build(BuildContext context) => Container(
        width: 30,
        height: 30,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: answered ? C.ink : Colors.transparent,
          shape: BoxShape.circle,
          border: Border.all(color: C.ink, width: 1.5),
        ),
        child: Text(id, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: answered ? C.paper2 : C.ink)),
      );
}

/// A selectable answer: a letter and (optionally) its text.
class OptionButton extends StatelessWidget {
  const OptionButton({
    super.key,
    required this.letter,
    required this.label,
    required this.selected,
    required this.onTap,
    required this.semanticsLabel,
    this.expand = false,
  });

  final String letter;
  final String label;
  final bool selected;
  final VoidCallback onTap;
  final String semanticsLabel;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final child = Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: selected ? C.ink : C.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: selected ? C.ink : C.line, width: 1.5),
      ),
      child: Row(
        mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(letter, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: selected ? C.paper2 : C.amber)),
          if (label.isNotEmpty) ...[
            const SizedBox(width: 10),
            Flexible(
              child: Text(label, style: TextStyle(fontSize: 15, height: 1.4, color: selected ? C.paper2 : C.ink)),
            ),
          ],
        ],
      ),
    );
    return Semantics(
      button: true,
      selected: selected,
      label: semanticsLabel,
      excludeSemantics: true,
      onTap: onTap,
      child: MouseRegion(cursor: SystemMouseCursors.click, child: GestureDetector(onTap: onTap, child: child)),
    );
  }
}

/// A drop-down answer for once-only Teile: keys already used elsewhere in the
/// Teil are shown faded and cannot be chosen.
class SelectBox extends StatelessWidget {
  const SelectBox({
    super.key,
    required this.session,
    required this.part,
    required this.itemId,
    required this.choices,
    required this.semanticsPrefix,
  });

  final ExamSession session;
  final LesenPart part;
  final String itemId;
  final List<Choice> choices;
  final String semanticsPrefix;

  @override
  Widget build(BuildContext context) {
    final value = session.answers[itemId];
    final label = value ?? 'Choose';
    return Semantics(
      button: true,
      label: '$semanticsPrefix: ${value ?? 'no answer'}',
      excludeSemantics: true,
      onTap: () => openChoices(context, session: session, part: part, itemId: itemId, choices: choices),
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: Builder(
          builder: (ctx) => GestureDetector(
            onTap: () => openChoices(ctx, session: session, part: part, itemId: itemId, choices: choices),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: value == null ? C.white : C.ink,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: value == null ? C.line : C.ink, width: 1.5),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(label,
                      style: TextStyle(
                          fontWeight: FontWeight.w800, fontSize: 15, color: value == null ? C.muted : C.paper2)),
                  const SizedBox(width: 6),
                  Icon(Icons.expand_more_rounded, size: 18, color: value == null ? C.muted : C.paper2),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

Future<void> openChoices(
  BuildContext context, {
  required ExamSession session,
  required LesenPart part,
  required String itemId,
  required List<Choice> choices,
  Offset? at,
}) async {
  final box = context.findRenderObject() as RenderBox?;
  final overlay = Overlay.of(context).context.findRenderObject() as RenderBox;
  final origin = at ?? (box == null ? Offset.zero : box.localToGlobal(Offset(0, box.size.height), ancestor: overlay));
  final picked = await showMenu<String>(
    context: context,
    position: RelativeRect.fromLTRB(origin.dx, origin.dy, overlay.size.width - origin.dx, 0),
    constraints: const BoxConstraints(maxWidth: 420),
    color: C.white,
    items: [
      for (final c in choices)
        () {
          final usedBy = session.usedBy(part, c.key, except: itemId);
          return PopupMenuItem<String>(
            value: c.key,
            enabled: usedBy == null,
            child: Semantics(
              label: '${c.key}${usedBy != null ? ', used in $usedBy' : ''}',
              excludeSemantics: true,
              child: Opacity(
                opacity: usedBy == null ? 1 : .45,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(width: 22, child: Text(c.key, style: const TextStyle(fontWeight: FontWeight.w800, color: C.amber))),
                    Expanded(child: Text(c.text, maxLines: 2, overflow: TextOverflow.ellipsis)),
                    if (usedBy != null) Text('  → $usedBy', style: const TextStyle(fontSize: 12, color: C.muted)),
                  ],
                ),
              ),
            ),
          );
        }(),
      if (session.answers[itemId] != null)
        const PopupMenuItem<String>(value: '', child: Text('Clear answer', style: TextStyle(color: C.red))),
    ],
  );
  if (picked == null) return;
  session.setAnswer(itemId, picked.isEmpty ? null : picked);
}

Widget _questionRow({required String id, required bool answered, required Widget child}) => Padding(
      padding: const EdgeInsets.only(bottom: 18),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [ItemNumber(id, answered: answered), const SizedBox(width: 12), Expanded(child: child)],
      ),
    );

/// Reading text with the session's highlights for [block].
Widget _marked(ExamSession s, String block, List<Seg> segs, {TextStyle? style, String? label}) => MarkedText(
      key: ValueKey('mt-$block'),
      segments: segs,
      marks: s.marks[block] ?? const [],
      highlighter: s.highlighter,
      onMark: (a, b) => s.addMark(block, a, b),
      style: style,
      semanticsLabel: label,
    );

Widget _title(String text) => Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(text, style: headline(24)));

// ------------------------------------------------------------ Teil 1

class _PersonsText extends StatelessWidget {
  const _PersonsText(this.p, this.s);
  final PersonsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final person in p.persons)
            Container(
              margin: const EdgeInsets.only(bottom: 18),
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(color: C.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: C.line)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Stack(
                        alignment: Alignment.center,
                        children: [
                          CircleAvatar(
                            radius: 22,
                            backgroundColor: C.paper2,
                            child: Text(person.name.characters.first,
                                style: const TextStyle(fontWeight: FontWeight.w700, color: C.ink2)),
                          ),
                          MediaImage(s.content.mediaUrl(person.image), height: 44, circle: true),
                        ],
                      ),
                      const SizedBox(width: 12),
                      Text('${person.key}  ', style: const TextStyle(fontWeight: FontWeight.w800, color: C.amber, fontSize: 16)),
                      Text(person.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    ],
                  ),
                  const SizedBox(height: 10),
                  _marked(s, 't1-${person.key}', [Seg(person.text)]),
                ],
              ),
            ),
        ],
      );
}

class _PersonsQuestions extends StatelessWidget {
  const _PersonsQuestions(this.p, this.s);
  final PersonsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final item in p.items)
            _questionRow(
              id: item.id,
              answered: s.answers[item.id] != null,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.text, style: const TextStyle(fontSize: 15.5, height: 1.45, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final person in p.persons)
                        OptionButton(
                          letter: person.key,
                          label: person.name,
                          selected: s.answers[item.id] == person.key,
                          semanticsLabel: 'Aufgabe ${item.id}: ${person.key}',
                          onTap: () => s.setAnswer(item.id, s.answers[item.id] == person.key ? null : person.key),
                        ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      );
}

// ------------------------------------------------------------ Teil 2

class _GapText extends StatefulWidget {
  const _GapText(this.p, this.s);
  final GapPart p;
  final ExamSession s;

  @override
  State<_GapText> createState() => _GapTextState();
}

class _GapTextState extends State<_GapText> {
  final _recognizers = <TapGestureRecognizer>[];

  void _clear() {
    for (final r in _recognizers) {
      r.dispose();
    }
    _recognizers.clear();
  }

  @override
  void dispose() {
    _clear();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _clear();
    final p = widget.p, s = widget.s;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _title(p.title),
        if (p.lead.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Text(p.lead, style: const TextStyle(fontSize: 17, fontStyle: FontStyle.italic, color: C.ink2)),
          ),
        Padding(padding: const EdgeInsets.only(bottom: 14), child: MediaImage(s.content.mediaUrl(p.image))),
        for (final (i, para) in p.paragraphs.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: _marked(s, 't2-p$i', [
              for (final seg in para)
                if (seg.gap == null)
                  Seg(seg.text ?? '')
                else
                  () {
                    final r = TapGestureRecognizer();
                    _recognizers.add(r);
                    final id = seg.gap!;
                    r.onTapDown = (d) => openChoices(context,
                        session: s, part: p, itemId: id, choices: p.sentences, at: d.globalPosition);
                    // Fixed width ("?" or one letter) so highlights keep their place.
                    return Seg(
                      ' ⟨$id: ${s.answers[id] ?? '?'}⟩ ',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        color: s.answers[id] == null ? C.amber : C.ink,
                        backgroundColor: C.amber.withValues(alpha: .14),
                      ),
                      recognizer: r,
                    );
                  }(),
            ]),
          ),
      ],
    );
  }
}

class _GapQuestions extends StatelessWidget {
  const _GapQuestions(this.p, this.s);
  final GapPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final id in p.ids)
            _questionRow(
              id: id,
              answered: s.answers[id] != null,
              child: Row(
                children: [
                  Text('Lücke $id', style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w500)),
                  const SizedBox(width: 12),
                  SelectBox(session: s, part: p, itemId: id, choices: p.sentences, semanticsPrefix: 'Lücke $id'),
                ],
              ),
            ),
          const SizedBox(height: 8),
          const Text('Sätze', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
          const SizedBox(height: 8),
          for (final c in p.sentences) _UsableChoice(choice: c, usedBy: s.usedBy(p, c.key)),
        ],
      );
}

/// A sentence/heading in a once-only list: faded once used, with its item.
class _UsableChoice extends StatelessWidget {
  const _UsableChoice({required this.choice, required this.usedBy, this.usedLabel});
  final Choice choice;
  final String? usedBy;
  final String? usedLabel;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: usedBy == null ? 1 : .45,
        child: Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(width: 24, child: Text(choice.key, style: const TextStyle(fontWeight: FontWeight.w800, color: C.amber, fontSize: 15))),
              Expanded(child: Text(choice.text, style: const TextStyle(fontSize: 15, height: 1.45))),
              if (usedBy != null)
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: Text('→ ${usedLabel ?? usedBy}', style: const TextStyle(fontSize: 13, color: C.ink2, fontWeight: FontWeight.w700)),
                ),
            ],
          ),
        ),
      );
}

// ------------------------------------------------------------ Teil 3

class _McText extends StatelessWidget {
  const _McText(this.p, this.s);
  final McPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _title(p.title),
          if (p.lead.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: _marked(s, 't3-lead', [Seg(p.lead)],
                  style: readingText.copyWith(fontStyle: FontStyle.italic, color: C.ink2)),
            ),
          Padding(padding: const EdgeInsets.only(bottom: 14), child: MediaImage(s.content.mediaUrl(p.image))),
          for (final (i, para) in p.paragraphs.indexed)
            Padding(padding: const EdgeInsets.only(bottom: 14), child: _marked(s, 't3-p$i', [Seg(para)])),
        ],
      );
}

class _McQuestions extends StatelessWidget {
  const _McQuestions(this.p, this.s);
  final McPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final item in p.items)
            _questionRow(
              id: item.id,
              answered: s.answers[item.id] != null,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(item.stem, style: const TextStyle(fontSize: 15.5, height: 1.45, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 8),
                  for (final o in item.options)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: OptionButton(
                        letter: o.key,
                        label: o.text,
                        expand: true,
                        selected: s.answers[item.id] == o.key,
                        semanticsLabel: 'Aufgabe ${item.id}: ${o.key}',
                        onTap: () => s.setAnswer(item.id, s.answers[item.id] == o.key ? null : o.key),
                      ),
                    ),
                ],
              ),
            ),
        ],
      );
}

// ------------------------------------------------------------ Teil 4

class _OpinionsText extends StatelessWidget {
  const _OpinionsText(this.p, this.s);
  final OpinionsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final o in p.opinions)
            Opacity(
              opacity: s.usedBy(p, o.key) == null ? 1 : .6,
              child: Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(color: C.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: C.line)),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(o.key, style: const TextStyle(fontWeight: FontWeight.w800, color: C.amber, fontSize: 17)),
                        const Spacer(),
                        if (s.usedBy(p, o.key) != null)
                          Text('→ ${s.usedBy(p, o.key)}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: C.ink2)),
                      ],
                    ),
                    const SizedBox(height: 6),
                    _marked(s, 't4-${o.key}', [Seg(o.text)]),
                    const SizedBox(height: 6),
                    Text(o.signature, style: const TextStyle(fontSize: 14, fontStyle: FontStyle.italic, color: C.ink2)),
                  ],
                ),
              ),
            ),
        ],
      );
}

class _OpinionsQuestions extends StatelessWidget {
  const _OpinionsQuestions(this.p, this.s);
  final OpinionsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) {
    final choices = [for (final o in p.opinions) Choice(o.key, '${o.text.split('. ').first}. (${o.signature})')];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final item in p.items)
          _questionRow(
            id: item.id,
            answered: s.answers[item.id] != null,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: Text(item.text, style: const TextStyle(fontSize: 15.5, height: 1.45, fontWeight: FontWeight.w500))),
                const SizedBox(width: 12),
                SelectBox(session: s, part: p, itemId: item.id, choices: choices, semanticsPrefix: 'Aufgabe ${item.id}'),
              ],
            ),
          ),
      ],
    );
  }
}

// ------------------------------------------------------------ Teil 5

class _SectionsToc extends StatelessWidget {
  const _SectionsToc(this.p, this.s);
  final SectionsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: C.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: C.line)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(p.documentTitle, style: headline(20)),
            const SizedBox(height: 12),
            const Text('Inhaltsverzeichnis', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(height: 8),
            for (final h in p.headings)
              _UsableChoice(
                choice: h,
                usedBy: s.usedBy(p, h.key),
                usedLabel: s.usedBy(p, h.key) == null ? null : '§ ${s.usedBy(p, h.key)}',
              ),
          ],
        ),
      );
}

class _SectionsBody extends StatelessWidget {
  const _SectionsBody(this.p, this.s);
  final SectionsPart p;
  final ExamSession s;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final item in p.items)
            Padding(
              padding: const EdgeInsets.only(bottom: 22),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      ItemNumber(item.id, answered: s.answers[item.id] != null),
                      const SizedBox(width: 10),
                      Text(item.section, style: headline(20)),
                      const SizedBox(width: 12),
                      SelectBox(session: s, part: p, itemId: item.id, choices: p.headings, semanticsPrefix: item.section),
                    ],
                  ),
                  const SizedBox(height: 8),
                  _marked(s, 't5-${item.id}', [Seg(item.text)]),
                ],
              ),
            ),
        ],
      );
}
