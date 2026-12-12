import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:web/web.dart' as web;

/// Funnel measurement in our own database (public.web_events through the
/// web_track RPC). No personal data: the server adds the user's id, never an
/// e-mail or IP. A failed call is ignored: measuring never blocks the app.
void track(SupabaseClient client, String event, [Map<String, Object> props = const {}]) {
  unawaited(client.rpc<dynamic>('web_track', params: {'p_event': event, 'p_props': props}).then(
        (_) {},
        onError: (Object _) {},
      ));
}

/// Once per browser session: where the visit came from (the marketing site,
/// another site or none). Only our own site's page path is kept.
void trackAppOpen(SupabaseClient client) {
  const key = 'gep_app_open';
  try {
    if (web.window.sessionStorage.getItem(key) != null) return;
    web.window.sessionStorage.setItem(key, '1');
  } catch (_) {
    return;
  }
  final ref = web.document.referrer;
  var source = 'direct';
  String? page;
  if (ref.isNotEmpty) {
    final u = Uri.tryParse(ref);
    if (u != null && u.host == web.window.location.hostname && !u.path.startsWith('/app')) {
      source = 'site';
      page = u.path;
    } else if (u != null && u.host != web.window.location.hostname) {
      source = 'other';
    }
  }
  track(client, 'app_open', {'source': source, 'page': ?page});
}

/// The app page the user is on (for paywall views: provider, level, exam, module).
String currentAppPath() {
  final p = web.window.location.pathname;
  return p.startsWith('/app/') ? p.substring(4) : p;
}
