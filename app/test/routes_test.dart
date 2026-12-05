import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/routes.dart';

void main() {
  test('web-routes.txt lists exactly the routes of the app', () {
    final listed = File('web-routes.txt')
        .readAsLinesSync()
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty && !l.startsWith('#'))
        .toSet();
    expect(listed, Routes.all.toSet());
  });

  String? go(String loc, {bool signedIn = false, bool confirmed = false, bool recovery = false}) =>
      authRedirect(location: loc, signedIn: signedIn, emailConfirmed: confirmed, inPasswordRecovery: recovery);

  group('authRedirect', () {
    test('panel needs a session', () => expect(go('/'), '/login'));
    test('unverified account never reaches the panel',
        () => expect(go('/', signedIn: true), '/verify'));
    test('verified account reaches the panel',
        () => expect(go('/', signedIn: true, confirmed: true), isNull));
    test('reset link session goes to the new-password form',
        () => expect(go('/', signedIn: true, confirmed: true, recovery: true), '/reset/update'));
    for (final p in ['/login', '/signup', '/reset', '/verify']) {
      test('$p is open when signed out', () => expect(go(p), isNull));
      test('$p sends a verified user to the panel',
          () => expect(go(p, signedIn: true, confirmed: true), '/'));
    }
    test('verify stays for a signed-in unverified user',
        () => expect(go('/verify', signedIn: true), isNull));
    test('confirm and reset/update handle themselves', () {
      expect(go('/auth/confirm'), isNull);
      expect(go('/reset/update'), isNull);
      expect(go('/auth/confirm', signedIn: true, confirmed: true), isNull);
    });
  });
}
