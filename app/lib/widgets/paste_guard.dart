import 'dart:js_interop';

import 'package:flutter/services.dart';
import 'package:web/web.dart' as web;

/// Exam writing rules in the browser, while a Schreiben page is open:
/// - pasting and dropping text are blocked ([onBlocked] is told), unless
///   [allowed] says yes at that moment (testers, for quick tests);
/// - the browser's spell check, autocorrect and autocapitalize are turned
///   off on the hidden text field Flutter types into.
/// Returns a function that removes the listeners.
void Function() installPasteGuard({required void Function() onBlocked, bool Function()? allowed}) {
  final block = ((web.Event e) {
    if (allowed?.call() == true) return;
    e.preventDefault();
    e.stopPropagation();
    onBlocked();
  }).toJS;
  final plain = ((web.Event e) {
    final t = e.target;
    if (t != null && (t.isA<web.HTMLTextAreaElement>() || t.isA<web.HTMLInputElement>())) {
      final el = t as web.Element;
      el.setAttribute('spellcheck', 'false');
      el.setAttribute('autocorrect', 'off');
      el.setAttribute('autocapitalize', 'off');
      el.setAttribute('autocomplete', 'off');
    }
  }).toJS;
  final doc = web.document;
  doc.addEventListener('paste', block, true.toJS);
  doc.addEventListener('drop', block, true.toJS);
  doc.addEventListener('focusin', plain, true.toJS);
  return () {
    doc.removeEventListener('paste', block, true.toJS);
    doc.removeEventListener('drop', block, true.toJS);
    doc.removeEventListener('focusin', plain, true.toJS);
  };
}

/// Second line of defence: a change that inserts more than [maxInsert]
/// characters at once (a paste that got through) is refused. Typing and the
/// umlaut buttons insert one character at a time.
class NoPasteFormatter extends TextInputFormatter {
  NoPasteFormatter({required this.onBlocked, this.maxInsert = 12, this.allowed});
  final void Function() onBlocked;
  final int maxInsert;

  /// Asked on every change: true lets a paste through (testers).
  final bool Function()? allowed;

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    if (allowed?.call() == true) return newValue;
    if (newValue.text.length - oldValue.text.length > maxInsert) {
      onBlocked();
      return oldValue;
    }
    return newValue;
  }
}
