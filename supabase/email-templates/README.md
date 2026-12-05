# Auth email templates

Pasted by hand in the Supabase dashboard (Authentication → Emails → Templates).
The links use `{{ .TokenHash }}` and open `/app/auth/confirm/`, where the user
presses a button that calls `verifyOTP`. Unlike the default
`{{ .ConfirmationURL }}` (PKCE), this works when the email is opened in another
browser or on another device, and mail scanners that pre-open links cannot use
the token up.

| Template        | Subject                              | File                  |
|-----------------|--------------------------------------|-----------------------|
| Confirm signup  | Confirm your email · germanexamprep.org | confirm-signup.html |
| Reset Password  | Reset your password · germanexamprep.org | reset-password.html |

The mobile app does not use Supabase Auth, so these project-wide templates
only reach users of the web app.
