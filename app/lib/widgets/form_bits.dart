import 'package:flutter/gestures.dart';
import 'package:material_ui/material_ui.dart';

import '../config.dart';
import '../theme.dart';

/// Title block at the top of a card.
class CardHeader extends StatelessWidget {
  const CardHeader({super.key, required this.title, this.subtitle});
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(header: true, child: Text(title, style: headline(32))),
          if (subtitle != null) ...[
            const SizedBox(height: 12),
            Text(subtitle!, style: bodyText),
          ],
          const SizedBox(height: 28),
        ],
      );
}

/// `.btn-ink` / `.btn-line` on the site.
class PillButton extends StatelessWidget {
  const PillButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
    this.outlined = false,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final bool outlined;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final fg = outlined ? C.ink : C.paper2;
    final child = busy
        ? SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2.2, color: fg),
          )
        : Text(label);
    final style = ButtonStyle(
      minimumSize: WidgetStatePropertyAll(Size(expand ? double.infinity : 0, 52)),
      padding: const WidgetStatePropertyAll(
        EdgeInsets.symmetric(horizontal: 24, vertical: 15),
      ),
      shape: const WidgetStatePropertyAll(StadiumBorder()),
      textStyle: const WidgetStatePropertyAll(TextStyle(
        fontFamily: sans,
        fontWeight: FontWeight.w700,
        fontSize: 15,
        letterSpacing: .3,
      )),
      foregroundColor: WidgetStatePropertyAll(fg),
      backgroundColor: WidgetStateProperty.resolveWith((s) {
        if (outlined) {
          return s.contains(WidgetState.hovered)
              ? C.ink.withValues(alpha: .06)
              : Colors.transparent;
        }
        return s.contains(WidgetState.disabled) && !busy
            ? C.ink.withValues(alpha: .45)
            : C.ink;
      }),
      side: WidgetStatePropertyAll(
        outlined ? const BorderSide(color: C.ink, width: 1.5) : BorderSide.none,
      ),
      elevation: const WidgetStatePropertyAll(0),
    );
    return TextButton(
      onPressed: busy ? () {} : onPressed,
      style: style,
      child: child,
    );
  }
}

enum BannerKind { error, info, success }

/// Message box above or inside a form.
class FormBanner extends StatelessWidget {
  const FormBanner(this.message, {super.key, this.kind = BannerKind.error, this.action});
  final String message;
  final BannerKind kind;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final color = switch (kind) {
      BannerKind.error => C.red,
      BannerKind.info => C.amber,
      BannerKind.success => C.pass,
    };
    final icon = switch (kind) {
      BannerKind.error => Icons.error_outline_rounded,
      BannerKind.info => Icons.info_outline_rounded,
      BannerKind.success => Icons.check_circle_outline_rounded,
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          color: color.withValues(alpha: .08),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: color.withValues(alpha: .35)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icon, color: color, size: 20),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    message,
                    style: const TextStyle(fontSize: 14.5, height: 1.45, color: C.ink),
                  ),
                ),
              ],
            ),
            if (action != null) ...[
              const SizedBox(height: 10),
              Padding(padding: const EdgeInsets.only(left: 30), child: action),
            ],
          ],
        ),
      ),
    );
  }
}

class EmailField extends StatelessWidget {
  const EmailField({super.key, required this.controller, this.autofocus = false});
  final TextEditingController controller;
  final bool autofocus;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: controller,
        autofocus: autofocus,
        keyboardType: TextInputType.emailAddress,
        autofillHints: const [AutofillHints.email],
        textInputAction: TextInputAction.next,
        decoration: const InputDecoration(labelText: 'Email'),
        validator: validateEmail,
      );
}

class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    this.label = 'Password',
    this.validator,
    this.isNew = false,
    this.onSubmitted,
    this.helper,
  });

  final TextEditingController controller;
  final String label;
  final FormFieldValidator<String>? validator;
  final bool isNew;
  final ValueChanged<String>? onSubmitted;
  final String? helper;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _obscure = true;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: widget.controller,
        obscureText: _obscure,
        autofillHints: [
          widget.isNew ? AutofillHints.newPassword : AutofillHints.password,
        ],
        textInputAction:
            widget.onSubmitted == null ? TextInputAction.next : TextInputAction.done,
        onFieldSubmitted: widget.onSubmitted,
        validator: widget.validator,
        decoration: InputDecoration(
          labelText: widget.label,
          helperText: widget.helper,
          helperStyle: const TextStyle(color: C.muted, fontSize: 13),
          suffixIcon: IconButton(
            tooltip: _obscure ? 'Show password' : 'Hide password',
            icon: Icon(
              _obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined,
              color: C.ink2,
            ),
            onPressed: () => setState(() => _obscure = !_obscure),
          ),
        ),
      );
}

final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');

String? validateEmail(String? value) {
  final v = value?.trim() ?? '';
  if (v.isEmpty) return 'Enter your email address.';
  if (!_emailPattern.hasMatch(v)) return 'Enter a valid email address.';
  return null;
}

String? validateNewPassword(String? value) {
  final v = value ?? '';
  if (v.isEmpty) return 'Choose a password.';
  if (v.length < AppConfig.minPasswordLength) {
    return 'Use at least ${AppConfig.minPasswordLength} characters.';
  }
  return null;
}

/// A line of text with one tappable link, e.g. "No account yet? Sign up".
class LinkLine extends StatelessWidget {
  const LinkLine({super.key, required this.text, required this.link, required this.onTap});
  final String text;
  final String link;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Text.rich(
        TextSpan(
          style: const TextStyle(fontSize: 15, color: C.ink2),
          children: [
            TextSpan(text: '$text '),
            TextSpan(
              text: link,
              style: const TextStyle(
                color: C.ink,
                fontWeight: FontWeight.w700,
                decoration: TextDecoration.underline,
                decorationColor: C.amber,
              ),
              mouseCursor: SystemMouseCursors.click,
              recognizer: TapGestureRecognizer()..onTap = onTap,
            ),
          ],
        ),
      );
}
