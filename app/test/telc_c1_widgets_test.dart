// telc C1 Lesen Teile render without errors and take answers (made-up content).
// The Lesen page uses web libraries: run in a browser,
//   CHROME_EXECUTABLE=<chrome> flutter test --platform chrome test/telc_c1_widgets_test.dart
@TestOn('browser')
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/exams/exam_repository.dart';
import 'package:gep_app/exams/exam_session.dart';
import 'package:gep_app/exams/lesen_content.dart';
import 'package:gep_app/pages/lesen_page.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show AuthClientOptions, SupabaseClient;

import 'telc_c1_test.dart' show c1Lesen, c1Sprachbausteine;

void main() {
  testWidgets('every C1 Teil of the block renders; +/–/x and the heading 24 take answers', (tester) async {
    final content = LesenContent.block(c1Lesen(), c1Sprachbausteine());
    final s = ExamSession(
      repo: ExamRepository(SupabaseClient('https://stub.supabase.test', 'anon', authOptions: const AuthClientOptions(autoRefreshToken: false))),
      content: content,
      attempt: AttemptRecord.fromJson({'id': 'a1', 'status': 'in_progress', 'started_at': DateTime.now().toIso8601String()}),
      clockOffset: Duration.zero,
    );
    final answers = <String, String?>{};
    for (final part in content.parts) {
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: LesenTeil(session: s, part: part, onAnswer: (id, k) => answers[id] = k),
          ),
        ),
      ));
      expect(tester.takeException(), isNull, reason: part.label);
      expect(find.text(part.label), findsOneWidget);
    }
    // Teil 3: the statements' choices and the heading.
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: LesenTeil(session: s, part: content.parts[2], onAnswer: (id, k) => answers[id] = k))),
    ));
    for (final label in ['Aufgabe 13: nicht im Text', 'Aufgabe 24: B']) {
      await tester.ensureVisible(find.bySemanticsLabel(label));
      await tester.tap(find.bySemanticsLabel(label));
    }
    expect(answers['13'], 'x');
    expect(answers['24'], 'b');
    // Teil 2: the questions come before the paragraphs.
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: LesenTeil(session: s, part: content.parts[1], onAnswer: (id, k) {}))),
    ));
    expect(tester.getTopLeft(find.textContaining('gibt der Autor Rat 7?', findRichText: true).first).dy,
        lessThan(tester.getTopLeft(find.textContaining('Absatz a', findRichText: true).first).dy));
    s.dispose();
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 3));
  });
}
