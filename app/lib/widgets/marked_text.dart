import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/exam_session.dart';
import '../theme.dart';

/// A run of text with its own style (and optional tap, e.g. a Teil 2 gap).
class Seg {
  const Seg(this.text, {this.style, this.recognizer});
  final String text;
  final TextStyle? style;
  final GestureRecognizer? recognizer;
}

const markColor = Color(0xFFFFE680);
const evidenceColor = Color(0x5534A853);

/// Selectable text that shows the user's highlights (yellow) and, on the
/// result page, evidence sentences (green). With [highlighter] on, a
/// selection becomes a highlight once the user stops selecting.
class MarkedText extends StatefulWidget {
  const MarkedText({
    super.key,
    required this.segments,
    this.marks = const [],
    this.evidence = const [],
    this.highlighter = false,
    this.onMark,
    this.style,
    this.semanticsLabel,
  });

  final List<Seg> segments;
  final List<Mark> marks;
  final List<Mark> evidence;
  final bool highlighter;
  final void Function(int start, int end)? onMark;
  final TextStyle? style;
  final String? semanticsLabel;

  String get plainText => segments.map((s) => s.text).join();

  @override
  State<MarkedText> createState() => _MarkedTextState();
}

class _MarkedTextState extends State<MarkedText> {
  Timer? _pending;
  int _generation = 0;

  @override
  void dispose() {
    _pending?.cancel();
    super.dispose();
  }

  void _onSelection(TextSelection sel, SelectionChangedCause? cause) {
    _pending?.cancel();
    if (!widget.highlighter || widget.onMark == null || sel.isCollapsed) return;
    _pending = Timer(const Duration(milliseconds: 450), () {
      if (!mounted) return;
      widget.onMark!(sel.start < sel.end ? sel.start : sel.end, sel.start < sel.end ? sel.end : sel.start);
      setState(() => _generation++); // drop the selection; the highlight stays
    });
  }

  @override
  Widget build(BuildContext context) {
    return SelectableText.rich(
      TextSpan(style: widget.style ?? readingText, children: buildMarkedSpans(widget.segments, widget.marks, widget.evidence)),
      key: ValueKey(_generation),
      onSelectionChanged: _onSelection,
      semanticsLabel: widget.semanticsLabel,
    );
  }
}

/// Splits [segments] at mark and evidence boundaries and styles each piece.
List<InlineSpan> buildMarkedSpans(List<Seg> segments, List<Mark> marks, List<Mark> evidence) {
  final cuts = <int>{0};
  var pos = 0;
  for (final s in segments) {
    pos += s.text.length;
    cuts.add(pos);
  }
  final total = pos;
  for (final m in [...marks, ...evidence]) {
    cuts..add(m.start.clamp(0, total))..add(m.end.clamp(0, total));
  }
  final points = cuts.toList()..sort();
  bool inside(List<Mark> list, int a, int b) => list.any((m) => m.start <= a && m.end >= b);

  final spans = <InlineSpan>[];
  var segIndex = 0;
  var segStart = 0;
  for (var i = 0; i + 1 < points.length; i++) {
    final a = points[i], b = points[i + 1];
    if (a == b) continue;
    while (segIndex < segments.length && segStart + segments[segIndex].text.length <= a) {
      segStart += segments[segIndex].text.length;
      segIndex++;
    }
    if (segIndex >= segments.length) break;
    final seg = segments[segIndex];
    final text = seg.text.substring(a - segStart, b - segStart);
    var style = seg.style ?? const TextStyle();
    if (inside(evidence, a, b)) {
      style = style.copyWith(backgroundColor: evidenceColor, decoration: TextDecoration.underline, decorationColor: C.pass);
    }
    if (inside(marks, a, b)) style = style.copyWith(backgroundColor: markColor);
    spans.add(TextSpan(text: text, style: style, recognizer: seg.recognizer));
  }
  return spans;
}

/// Where [needle] (or, for text with gaps, each piece of it between "[n]"
/// markers) occurs in [haystack].
List<Mark> findEvidence(String haystack, String? needle) {
  if (needle == null || needle.isEmpty) return const [];
  final pieces = needle.split(RegExp(r'\s*\[\d+\]\s*')).where((p) => p.trim().length > 3);
  final out = <Mark>[];
  for (final p in pieces) {
    final i = haystack.indexOf(p.trim());
    if (i >= 0) out.add(Mark(i, i + p.trim().length));
  }
  return out;
}
