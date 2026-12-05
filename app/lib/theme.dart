import 'package:material_ui/material_ui.dart';

/// Colour tokens copied from the site's src/styles/global.css.
class C {
  const C._();
  static const paper = Color(0xFFE7E0D2);
  static const paper2 = Color(0xFFEFEAE0);
  static const sheet = Color(0xFFF6F3ED);
  static const white = Color(0xFFFFFDF9);
  static const ink = Color(0xFF1E1810);
  static const ink2 = Color(0xFF5A4E3E);
  static const muted = Color(0xFF85775F);
  static const rule = Color.fromRGBO(120, 95, 55, .13);
  static const line = Color.fromRGBO(90, 70, 40, .16);
  static const amber = Color(0xFFA8620F);
  static const red = Color(0xFFB3302A);
  static const pass = Color(0xFF2D7A52);
  static const goethe = Color(0xFF25593F);
  static const goetheGradient = LinearGradient(
    begin: Alignment(-0.94, -0.34),
    end: Alignment(0.94, 0.34),
    colors: [Color(0xFF2C6A4E), Color(0xFF17402D)],
  );
}

const serif = 'Noto Serif';
const sans = 'Roboto';

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    fontFamily: sans,
    colorScheme: ColorScheme.fromSeed(
      seedColor: C.amber,
      surface: C.sheet,
      primary: C.ink,
      onPrimary: C.paper2,
      error: C.red,
    ),
    scaffoldBackgroundColor: C.paper,
  );
  OutlineInputBorder border(Color c, [double w = 1]) => OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide(color: c, width: w),
      );
  return base.copyWith(
    textTheme: base.textTheme.apply(bodyColor: C.ink, displayColor: C.ink),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: C.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      labelStyle: const TextStyle(color: C.ink2),
      floatingLabelStyle: const TextStyle(color: C.amber),
      border: border(C.line),
      enabledBorder: border(C.line),
      focusedBorder: border(C.amber, 2),
      errorBorder: border(C.red),
      focusedErrorBorder: border(C.red, 2),
      errorStyle: const TextStyle(color: C.red, fontSize: 13),
    ),
    textSelectionTheme: const TextSelectionThemeData(
      cursorColor: C.ink,
      selectionColor: Color(0x33A8620F),
    ),
    checkboxTheme: CheckboxThemeData(
      side: const BorderSide(color: C.ink2, width: 1.5),
      fillColor: WidgetStateProperty.resolveWith(
        (s) => s.contains(WidgetState.selected) ? C.ink : Colors.transparent,
      ),
      checkColor: const WidgetStatePropertyAll(C.paper2),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: C.ink,
        textStyle: const TextStyle(
          fontFamily: sans,
          fontWeight: FontWeight.w500,
          fontSize: 15,
          decoration: TextDecoration.underline,
        ),
      ),
    ),
  );
}

/// `h1, h2` on the site: Noto Serif 800, tight tracking.
TextStyle headline(double size) => TextStyle(
      fontFamily: serif,
      fontWeight: FontWeight.w800,
      fontSize: size,
      height: 1.08,
      letterSpacing: -.02 * size,
      color: C.ink,
    );

const bodyText = TextStyle(fontSize: 16, height: 1.6, color: C.ink2);

/// `.eyebrow` on the site.
const eyebrowText = TextStyle(
  fontSize: 12,
  fontWeight: FontWeight.w500,
  letterSpacing: 12 * .28,
  color: C.muted,
);

/// Exam reading texts: a little larger and airier than body text.
const readingText = TextStyle(fontFamily: sans, fontSize: 16.5, height: 1.7, color: C.ink);
