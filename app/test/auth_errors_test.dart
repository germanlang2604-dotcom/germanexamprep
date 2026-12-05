import 'package:flutter_test/flutter_test.dart';
import 'package:gep_app/services/auth_errors.dart';
import 'package:gep_app/services/link_errors.dart';
import 'package:gep_app/widgets/form_bits.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  AuthException e(String code, [String status = '400']) =>
      AuthException('raw', code: code, statusCode: status);

  test('auth errors read as sentences', () {
    expect(friendlyAuthError(e('invalid_credentials')), 'Incorrect email or password.');
    expect(friendlyAuthError(e('user_already_exists')), alreadyRegistered);
    expect(friendlyAuthError(e('email_exists')), alreadyRegistered);
    expect(friendlyAuthError(e('captcha_failed')), contains('security check'));
    expect(friendlyAuthError(e('otp_expired')), contains('expired'));
    expect(friendlyAuthError(e('anything', '429')), contains('Too many'));
    expect(friendlyAuthError(AuthRetryableFetchException()), contains("can't reach"));
    expect(isEmailNotConfirmed(e('email_not_confirmed')), isTrue);
    expect(isEmailNotConfirmed(e('invalid_credentials')), isFalse);
  });

  test('link errors in the URL fragment', () {
    expect(readAuthErrorFromUrl(Uri.parse('https://x.org/app/')), isNull);
    expect(readAuthErrorFromUrl(Uri.parse('https://x.org/app/?code=abc')), isNull);
    expect(
      readAuthErrorFromUrl(Uri.parse(
          'https://x.org/app/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid')),
      contains('expired'),
    );
    expect(
      readAuthErrorFromUrl(Uri.parse('https://x.org/app/?error=server_error&error_description=Boom')),
      'Boom',
    );
  });

  test('form validation', () {
    expect(validateEmail(''), isNotNull);
    expect(validateEmail('a@b'), isNotNull);
    expect(validateEmail(' anna@example.de '), isNull);
    expect(validateNewPassword('1234567'), contains('8'));
    expect(validateNewPassword('12345678'), isNull);
  });
}
