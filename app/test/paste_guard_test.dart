@TestOn('browser')
library;

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/widgets/paste_guard.dart';

TextEditingValue v(String t) => TextEditingValue(text: t, selection: TextSelection.collapsed(offset: t.length));

void main() {
  final pasted = 'Sehr geehrte Damen und Herren, ich schreibe Ihnen wegen Ihrer Anzeige.';

  test('ordinary users: a paste (many characters at once) is refused, typing is not', () {
    var blocked = 0;
    final f = NoPasteFormatter(onBlocked: () => blocked++);
    expect(f.formatEditUpdate(v('Hallo'), v('Hallo!')).text, 'Hallo!');
    expect(f.formatEditUpdate(v('Hallo'), v('Hallo $pasted')).text, 'Hallo');
    expect(blocked, 1);
  });

  test('testers: the same paste goes through', () {
    var blocked = 0;
    var tester = true;
    final f = NoPasteFormatter(onBlocked: () => blocked++, allowed: () => tester);
    expect(f.formatEditUpdate(v(''), v(pasted)).text, pasted);
    expect(blocked, 0);
    tester = false; // the flag is asked on every change
    expect(f.formatEditUpdate(v(''), v(pasted)).text, '');
    expect(blocked, 1);
  });
}
