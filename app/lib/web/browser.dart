import 'package:web/web.dart' as web;

import '../config.dart';

/// Leaves the app for a page of the marketing site.
void goToSite([String path = AppConfig.siteHome]) =>
    web.window.location.assign(path);

/// Opens a site page in a new tab (Terms, Privacy).
void openInNewTab(String path) => web.window.open(path, '_blank', 'noopener');

/// Absolute URL of an app route, for Supabase redirect links. Uses the
/// current origin so local builds redirect to localhost.
String appUrl(String route) {
  final origin = web.window.location.origin;
  final r = route.startsWith('/') ? route.substring(1) : route;
  return '$origin${AppConfig.basePath}$r';
}

/// Removes the "Loading…" placeholder of web/index.html once Flutter runs.
void removeBootMessage() => web.document.getElementById('boot')?.remove();
