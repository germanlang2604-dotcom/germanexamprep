import 'dart:js_interop';

@JS('Intl.DateTimeFormat')
extension type _DateTimeFormat._(JSObject _) implements JSObject {
  external factory _DateTimeFormat();
  external _Resolved resolvedOptions();
}

extension type _Resolved._(JSObject _) implements JSObject {
  external JSString? get timeZone;
}

/// Time zones in Europe that do not pay in euros on the web (Turkey, Russia,
/// Belarus): they keep US dollars.
const _notEuro = {
  'Europe/Istanbul', 'Europe/Moscow', 'Europe/Minsk', 'Europe/Kaliningrad', 'Europe/Samara', 'Europe/Saratov',
  'Europe/Ulyanovsk', 'Europe/Volgograd', 'Europe/Kirov', 'Europe/Astrakhan', 'Europe/Simferopol',
};

/// True when the browser's time zone is in Europe (except the zones above):
/// the web plans are shown and sold in euros (same amounts as in dollars).
/// Mirrors /cur.js on the site.
final bool euroPrices = () {
  try {
    final tz = _DateTimeFormat().resolvedOptions().timeZone?.toDart ?? '';
    return tz.startsWith('Europe/') && !_notEuro.contains(tz);
  } catch (_) {
    return false;
  }
}();

/// '€10' or '\$10'.
String money(num amount) => '${euroPrices ? '€' : '\$'}$amount';
