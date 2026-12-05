import 'dart:async';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import '../config.dart';
import '../theme.dart';

@JS('turnstile')
external _Turnstile? get _turnstile;

extension type _Turnstile._(JSObject _) implements JSObject {
  external JSString? render(web.HTMLElement container, JSObject options);
  external void reset(JSString widgetId);
  external void remove(JSString widgetId);
}

/// Lets a form reset the widget after each attempt: a Turnstile token can be
/// used only once.
class TurnstileController extends ChangeNotifier {
  String? _token;
  VoidCallback? _reset;

  String? get token => _token;

  void _setToken(String? t) {
    _token = t;
    notifyListeners();
  }

  /// The token, waiting up to [timeout] if the check is still running
  /// (it usually finishes on its own within a second or two). Null if
  /// there is no token by then.
  Future<String?> obtain({Duration timeout = const Duration(seconds: 8)}) async {
    if (!AppConfig.turnstileEnabled || _token != null) return _token;
    final done = Completer<String?>();
    void check() {
      if (_token != null && !done.isCompleted) done.complete(_token);
    }
    addListener(check);
    try {
      return await done.future.timeout(timeout, onTimeout: () => null);
    } finally {
      removeListener(check);
    }
  }

  /// Call after every request that consumed the token.
  void reset() {
    _token = null;
    _reset?.call();
    notifyListeners();
  }
}

/// Cloudflare Turnstile check. The script is loaded by web/index.html
/// (`?render=explicit`); this widget renders it into a platform view.
class TurnstileBox extends StatefulWidget {
  const TurnstileBox({super.key, required this.controller});
  final TurnstileController controller;

  @override
  State<TurnstileBox> createState() => _TurnstileBoxState();
}

class _TurnstileBoxState extends State<TurnstileBox> {
  web.HTMLElement? _el;
  JSString? _widgetId;
  Timer? _poll;
  String? _problem;

  @override
  void initState() {
    super.initState();
    widget.controller._reset = _resetWidget;
  }

  @override
  void dispose() {
    _poll?.cancel();
    final id = _widgetId;
    if (id != null) {
      try {
        _turnstile?.remove(id);
      } catch (_) {}
    }
    widget.controller._reset = null;
    super.dispose();
  }

  void _resetWidget() {
    final id = _widgetId;
    if (id != null) {
      try {
        _turnstile?.reset(id);
      } catch (_) {}
    }
  }

  void _onCreated(Object element) {
    _el = element as web.HTMLElement;
    var waited = 0;
    // Render once the element is in the page and the script has loaded.
    _poll = Timer.periodic(const Duration(milliseconds: 150), (t) {
      waited += 150;
      final el = _el;
      if (el != null && el.isConnected && _turnstile != null) {
        t.cancel();
        _render(el);
      } else if (waited > 15000) {
        t.cancel();
        if (mounted) {
          setState(() => _problem =
              "The security check didn't load. Disable content blockers for this site and reload the page.");
        }
      }
    });
  }

  void _render(web.HTMLElement el) {
    final c = widget.controller;
    final opts = JSObject()
      ..setProperty('sitekey'.toJS, AppConfig.turnstileSiteKey.toJS)
      ..setProperty('theme'.toJS, 'light'.toJS)
      ..setProperty('size'.toJS, 'flexible'.toJS)
      ..setProperty('appearance'.toJS, 'always'.toJS)
      ..setProperty(
          'callback'.toJS, ((JSString token) => c._setToken(token.toDart)).toJS)
      ..setProperty('expired-callback'.toJS, (() => c._setToken(null)).toJS)
      ..setProperty('error-callback'.toJS, (() {
        c._setToken(null);
      }).toJS);
    try {
      _widgetId = _turnstile!.render(el, opts);
    } catch (_) {
      if (mounted) {
        setState(() => _problem = "The security check couldn't start. Please reload the page.");
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!AppConfig.turnstileEnabled) return const SizedBox.shrink();
    if (_problem != null) {
      return Text(_problem!, style: const TextStyle(color: C.red, fontSize: 13.5));
    }
    return SizedBox(
      height: 65,
      child: Stack(
        children: [
          const Positioned.fill(
            child: Center(
              child: Text(
                'Loading security check…',
                style: TextStyle(color: C.muted, fontSize: 13),
              ),
            ),
          ),
          Positioned.fill(
            child: HtmlElementView.fromTagName(
              tagName: 'div',
              onElementCreated: _onCreated,
            ),
          ),
        ],
      ),
    );
  }
}
