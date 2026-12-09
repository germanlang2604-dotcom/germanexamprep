import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/routes.dart';

/// Bash-style brace expansion for the patterns in web-routes.txt.
List<String> expand(String s) {
  final m = RegExp(r'\{([^{}]*)\}').firstMatch(s);
  if (m == null) return [s];
  final body = m.group(1)!;
  final range = RegExp(r'^(\d+)\.\.(\d+)$').firstMatch(body);
  final options = range != null
      ? [for (var i = int.parse(range.group(1)!); i <= int.parse(range.group(2)!); i++) '$i']
      : body.split(',');
  return [for (final o in options) ...expand(s.replaceRange(m.start, m.end, o))];
}

void main() {
  final lines = File('web-routes.txt')
      .readAsLinesSync()
      .map((l) => l.split('#').first.trim())
      .where((l) => l.isNotEmpty)
      .toList();
  final statics = lines.where((l) => !l.contains('{')).toSet();
  final expanded = lines.where((l) => l.contains('{')).expand(expand).toList();

  test('web-routes.txt lists exactly the fixed routes of the app', () {
    expect(statics, Routes.all.toSet());
  });

  final exams = expanded.where((r) => r.startsWith('/exam/')).toList();
  final levels = expanded.where((r) => !r.startsWith('/exam/')).toList();

  test('exam patterns expand to 2 levels x 5 exams x 4 modules x 3 pages, all valid', () {
    expect(exams.length, 120);
    expect(exams.toSet().length, 120);
    for (final r in exams) {
      expect(Routes.examPattern.hasMatch(r), isTrue, reason: r);
    }
    expect(expanded, contains('/exam/goethe/b2/1/lesen'));
    expect(expanded, contains('/exam/goethe/b2/5/sprechen/result'));
    expect(expanded, contains('/exam/goethe/c1/1/lesen'));
    expect(expanded, contains('/exam/goethe/c1/5/sprechen/result'));
  });

  test('level patterns expand to the format and level pages', () {
    expect(levels.toSet(), {'/telc', '/goethe', '/telc/b2', '/telc/c1', '/goethe/b2', '/goethe/c1'});
    for (final r in levels) {
      expect(Routes.levelPattern.hasMatch(r), isTrue, reason: r);
    }
    expect(Routes.level('goethe', 'b2'), '/goethe/b2');
  });

  test('route builders match the patterns', () {
    const r = ExamRef('goethe', 'b2', 1, 'lesen');
    expect(Routes.exam(r), '/exam/goethe/b2/1/lesen');
    expect(Routes.examIntro(r), '/exam/goethe/b2/1/lesen/intro');
    expect(Routes.examResult(r, attemptId: 'x'), '/exam/goethe/b2/1/lesen/result?attempt=x');
  });

  String? go(String loc, {bool signedIn = false, bool confirmed = false, bool recovery = false, String? full}) =>
      authRedirect(
          location: loc, signedIn: signedIn, emailConfirmed: confirmed, inPasswordRecovery: recovery, fullLocation: full);

  group('authRedirect', () {
    test('panel needs a session', () => expect(go('/'), '/login'));
    test('level pages need a session and come back after login',
        () => expect(go('/goethe/b2'), '/login?from=%2Fgoethe%2Fb2'));
    test('unverified account never reaches the panel', () => expect(go('/', signedIn: true), '/verify'));
    test('verified account reaches the panel', () => expect(go('/', signedIn: true, confirmed: true), isNull));
    test('reset link session goes to the new-password form',
        () => expect(go('/', signedIn: true, confirmed: true, recovery: true), '/reset/update'));
    for (final p in ['/login', '/signup', '/reset', '/verify']) {
      test('$p is open when signed out', () => expect(go(p), isNull));
      test('$p sends a verified user to the panel', () => expect(go(p, signedIn: true, confirmed: true), '/'));
    }
    test('verify stays for a signed-in unverified user', () => expect(go('/verify', signedIn: true), isNull));
    test('confirm and reset/update handle themselves', () {
      expect(go('/auth/confirm'), isNull);
      expect(go('/reset/update'), isNull);
      expect(go('/auth/confirm', signedIn: true, confirmed: true), isNull);
    });
    test('exam pages and pricing need a verified session and come back after login', () {
      expect(go('/exam/goethe/b2/1/lesen', full: '/exam/goethe/b2/1/lesen'), '/login?from=%2Fexam%2Fgoethe%2Fb2%2F1%2Flesen');
      expect(go('/pricing'), '/login?from=%2Fpricing');
      expect(go('/exam/goethe/b2/1/lesen', signedIn: true), '/verify');
      expect(go('/exam/goethe/b2/1/lesen', signedIn: true, confirmed: true), isNull);
      expect(go('/login', signedIn: true, confirmed: true, full: '/login?from=%2Fexam%2Fgoethe%2Fb2%2F1%2Flesen'),
          '/exam/goethe/b2/1/lesen');
    });
    test('login only follows same-app paths', () {
      expect(safeFrom('https://evil.example'), isNull);
      expect(safeFrom('//evil.example'), isNull);
      expect(safeFrom('/exam/goethe/b2/1/lesen'), '/exam/goethe/b2/1/lesen');
    });
  });
}
