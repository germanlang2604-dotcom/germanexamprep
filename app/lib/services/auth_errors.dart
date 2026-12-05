import 'package:supabase_flutter/supabase_flutter.dart';

/// Error code Supabase returns when the account exists but its email
/// address is not verified yet.
const emailNotConfirmed = 'email_not_confirmed';

/// Turns a Supabase Auth error into a sentence a user can act on.
String friendlyAuthError(Object error) {
  if (error is AuthRetryableFetchException) {
    return "We can't reach the server. Check your connection and try again.";
  }
  if (error is AuthWeakPasswordException) {
    return 'This password is too weak. Use at least 8 characters and avoid common passwords.';
  }
  if (error is AuthException) {
    switch (error.code) {
      case 'invalid_credentials':
        return 'Incorrect email or password.';
      case emailNotConfirmed:
        return 'Your email address is not verified yet.';
      case 'user_already_exists':
      case 'email_exists':
        return alreadyRegistered;
      case 'weak_password':
        return 'This password is too weak. Use at least 8 characters and avoid common passwords.';
      case 'same_password':
        return 'Your new password must be different from your current one.';
      case 'otp_expired':
        return 'This link has expired or was already used. Please request a new one.';
      case 'captcha_failed':
        return 'The security check failed. Please complete it again.';
      case 'over_email_send_rate_limit':
        return 'Too many emails were sent. Please wait a few minutes and try again.';
      case 'over_request_rate_limit':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'email_address_invalid':
        return 'Please enter a valid email address.';
      case 'signup_disabled':
        return 'Sign-ups are currently closed.';
      case 'session_not_found':
      case 'session_expired':
      case 'refresh_token_not_found':
        return 'Your session has expired. Please log in again.';
    }
    if (error.statusCode == '429') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (error.message.isNotEmpty) return error.message;
  }
  return 'Something went wrong. Please try again.';
}

const alreadyRegistered =
    'An account with this email already exists. Log in, or reset your password if you forgot it.';

bool isEmailNotConfirmed(Object error) =>
    error is AuthException && error.code == emailNotConfirmed;
