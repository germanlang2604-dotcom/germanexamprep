/// Error passed back by Supabase in the URL of a failed email link
/// (`#error=access_denied&error_code=otp_expired&error_description=...`).
/// Read once at startup, before the router rewrites the URL.
String? readAuthErrorFromUrl(Uri uri) {
  final params = <String, String>{...uri.queryParameters};
  if (uri.fragment.contains('=')) {
    try {
      params.addAll(Uri.splitQueryString(uri.fragment));
    } catch (_) {}
  }
  final code = params['error_code'];
  if (code == null && params['error'] == null) return null;
  if (code == 'otp_expired') {
    return 'This link has expired or was already used. Please request a new one.';
  }
  return params['error_description']?.replaceAll('+', ' ') ??
      'The link could not be used. Please try again.';
}
