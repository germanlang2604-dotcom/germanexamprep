// Copied from the mobile app (almanca-sinav-app lib/widgets/exam_widgets_goethe.dart).
// Web changes: material_ui instead of material, Noto Serif for Georgia,
// withValues for withOpacity, GoetheQuestionBox takes a String id, and the
// option lists can grey out keys already used elsewhere (B2 once-only Teile).
import 'package:material_ui/material_ui.dart';

import '../theme.dart' show serif;

/// Goethe modülünün vurgu renkleri (telc yeşili / DTZ mavisinden ayrı).
class GoetheColors {
  static const Color accent = Color(0xFFA86712);
  static const Color accentDark = Color(0xFF7A4808);
  static const Color accentLight = Color(0xFFD68A22);
  static const List<Color> gradient = [accentLight, accentDark];

  static const Color bg = Color(0xFFDDD7C8);
  static const Color bgLight = Color(0xFFE8E2D5);
  static const Color paper = Color(0xFFF8F4EC);
  static const Color border = Color(0xFFD4CDC0);
  static const Color ink = Color(0xFF1E1810);
  static const Color inkSoft = Color(0xFF5A4E3E);
  static const Color inkFaint = Color(0xFF9A8A72);
  static const Color green = Color(0xFF2D6A4F);
  static const Color red = Color(0xFFC0392B);
}

class GoetheNotebookLinesPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFF2C2416).withValues(alpha: 0.055)
      ..strokeWidth = 1;
    for (double y = 32; y < size.height; y += 32) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Bölüm başlığı + yönerge.
class GoetheSectionHeader extends StatelessWidget {
  final String title;
  final String? subtitle;

  const GoetheSectionHeader({super.key, required this.title, this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontFamily: serif,
            fontSize: 18,
            fontWeight: FontWeight.bold,
            color: GoetheColors.ink,
          ),
        ),
        if (subtitle != null && subtitle!.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            subtitle!,
            style: const TextStyle(
              fontSize: 13,
              color: GoetheColors.inkSoft,
              height: 1.4,
            ),
          ),
        ],
        const SizedBox(height: 12),
        const Divider(color: GoetheColors.border, thickness: 1),
        const SizedBox(height: 8),
      ],
    );
  }
}

/// Okuma metni / ilan / bağlam kartı.
class GoetheInfoCard extends StatelessWidget {
  final String text;
  final String? title;
  final String? source;

  /// Web: picture above the text (hidden while it does not exist).
  final Widget? media;

  /// Web: replaces [text], e.g. highlightable text or a list.
  final Widget? body;

  const GoetheInfoCard({
    super.key,
    this.text = '',
    this.title,
    this.source,
    this.media,
    this.body,
  });

  /// Text style of the card's body, for widgets passed as [body].
  static const textStyle = TextStyle(fontSize: 13.5, color: GoetheColors.ink, height: 1.55);

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      margin: const EdgeInsets.only(bottom: 14),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.65),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: GoetheColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (title != null && title!.isNotEmpty) ...[
            Text(
              title!,
              style: const TextStyle(
                fontFamily: serif,
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: GoetheColors.ink,
              ),
            ),
            const SizedBox(height: 4),
          ],
          if (source != null && source!.isNotEmpty) ...[
            Text(
              source!,
              style: const TextStyle(
                fontSize: 11,
                fontStyle: FontStyle.italic,
                color: GoetheColors.inkFaint,
              ),
            ),
            const SizedBox(height: 8),
          ],
          ?media,
          body ??
              Text(
                text,
                style: const TextStyle(
                  fontSize: 13.5,
                  color: GoetheColors.ink,
                  height: 1.55,
                ),
              ),
        ],
      ),
    );
  }
}

/// Çoktan seçmeli seçenek satırı (a / b / c).
class GoetheOptionTile extends StatelessWidget {
  final String label;
  final String text;
  final bool isSelected;
  final VoidCallback onTap;

  /// Web: accessible name, e.g. "Aufgabe 16: b".
  final String? semanticsLabel;

  const GoetheOptionTile({
    super.key,
    required this.label,
    required this.text,
    required this.isSelected,
    required this.onTap,
    this.semanticsLabel,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: isSelected,
      label: semanticsLabel ?? '$label $text',
      excludeSemantics: true,
      onTap: onTap,
      child: _tile(),
    );
  }

  Widget _tile() {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: isSelected
              ? GoetheColors.accent.withValues(alpha: 0.12)
              : Colors.white.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isSelected ? GoetheColors.accent : GoetheColors.border,
            width: isSelected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color:
                    isSelected ? GoetheColors.accent : GoetheColors.inkFaint,
              ),
              child: Center(
                child: Text(
                  label.toUpperCase(),
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.bold,
                    fontSize: 14,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                text,
                style: TextStyle(
                  fontSize: 15,
                  color:
                      isSelected ? GoetheColors.accentDark : GoetheColors.ink,
                  fontWeight:
                      isSelected ? FontWeight.w600 : FontWeight.normal,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// İki seçenekli buton çifti. richtig/falsch ve ja/nein bunun üzerinden
/// üretilir — böylece iki tip aynı UI'ı paylaşır ama SAKLANAN DEĞERLER
/// birbirine karışmaz.
class _GoethePairButton extends StatelessWidget {
  final String label;
  final bool isSelected;
  final Color color;
  final VoidCallback onTap;

  const _GoethePairButton({
    required this.label,
    required this.isSelected,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
        decoration: BoxDecoration(
          color: isSelected ? color : Colors.white.withValues(alpha: 0.55),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: color, width: 1.5),
        ),
        child: Text(
          label,
          style: TextStyle(
            color: isSelected ? Colors.white : color,
            fontWeight: FontWeight.w600,
            fontSize: 14,
          ),
        ),
      ),
    );
  }
}

/// richtig / falsch seçimi. Provider'a 'r' veya 'f' yazılır; puanlamada
/// SADECE r/f içeren Teil döngüsünde 'richtig'/'falsch'a çevrilir.
class GoetheRFTile extends StatelessWidget {
  final String? value; // 'r' | 'f' | null
  final ValueChanged<String> onChanged;

  /// Web: prefix of each button's accessible name ("Aufgabe 1").
  final String? semanticsPrefix;

  const GoetheRFTile({super.key, required this.value, required this.onChanged, this.semanticsPrefix});

  Widget _button(String label, String v, Color color) {
    final b = _GoethePairButton(label: label, isSelected: value == v, color: color, onTap: () => onChanged(v));
    if (semanticsPrefix == null) return b;
    return Semantics(
      button: true,
      selected: value == v,
      label: '$semanticsPrefix: $label',
      excludeSemantics: true,
      onTap: () => onChanged(v),
      child: b,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _button('richtig', 'r', GoetheColors.green),
        const SizedBox(width: 12),
        _button('falsch', 'f', GoetheColors.red),
      ],
    );
  }
}

class GoetheJaNeinTile extends StatelessWidget {
  final String? value; // 'ja' | 'nein' | null
  final ValueChanged<String> onChanged;

  const GoetheJaNeinTile({
    super.key,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _GoethePairButton(
          label: 'ja',
          isSelected: value == 'ja',
          color: GoetheColors.green,
          onTap: () => onChanged('ja'),
        ),
        const SizedBox(width: 12),
        _GoethePairButton(
          label: 'nein',
          isSelected: value == 'nein',
          color: GoetheColors.red,
          onTap: () => onChanged('nein'),
        ),
      ],
    );
  }
}

/// Zuordnung dropdown — Lesen Teil 3 (a–j + "0") ve Hören Teil 4 (a/b/c).
class GoetheZuordnungDropdown extends StatelessWidget {
  final String? currentValue;
  final List<String> options;
  final ValueChanged<String?> onChanged;

  /// Web: text shown after the letter (e.g. the sentence of a Teil 2 gap).
  final Map<String, String>? labels;

  /// Web: options already used by another item ("→ 12"); shown greyed out
  /// and not selectable (once-only Teile of B2).
  final Map<String, String> usedBy;

  /// Web: accessible name, e.g. "Lücke 10".
  final String? semanticsLabel;

  const GoetheZuordnungDropdown({
    super.key,
    required this.currentValue,
    required this.options,
    required this.onChanged,
    this.labels,
    this.usedBy = const {},
    this.semanticsLabel,
  });

  @override
  Widget build(BuildContext context) {
    final box = Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.7),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: currentValue != null
              ? GoetheColors.accent
              : GoetheColors.border,
          width: currentValue != null ? 1.5 : 1,
        ),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: currentValue,
          isExpanded: true,
          // The box's own label says the value; the visible text is not read twice.
          hint: const ExcludeSemantics(
              child: Text('—', style: TextStyle(color: GoetheColors.inkFaint))),
          items: options
              .map((o) => DropdownMenuItem(
                    value: o,
                    enabled: usedBy[o] == null,
                    child: Semantics(
                      label: usedBy[o] == null ? o : '$o, used in ${usedBy[o]}',
                      excludeSemantics: true,
                      child: Opacity(
                        opacity: usedBy[o] == null ? 1 : 0.45,
                        child: Text(
                          o == '0'
                              ? '0 (keine Anzeige passt)'
                              : labels?[o] == null
                                  ? o.toUpperCase()
                                  : '${o.toUpperCase()}  ${labels![o]}'
                                      '${usedBy[o] == null ? '' : '   → ${usedBy[o]}'}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: GoetheColors.ink,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ))
              .toList(),
          selectedItemBuilder: (context) => options
              .map((o) => ExcludeSemantics(
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        labels == null
                            ? (o == '0' ? '0 (keine Anzeige passt)' : o.toUpperCase())
                            : '${o.toUpperCase()}  ${labels![o] ?? ''}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: GoetheColors.accentDark, fontWeight: FontWeight.w600),
                      ),
                    ),
                  ))
              .toList(),
          onChanged: onChanged,
          style: const TextStyle(fontSize: 15, color: GoetheColors.accentDark),
          dropdownColor: const Color(0xFFF0EBE0),
          borderRadius: BorderRadius.circular(10),
        ),
      ),
    );
    if (semanticsLabel == null) return box;
    return Semantics(
      container: true,
      label: '$semanticsLabel: ${currentValue ?? 'no answer'}',
      child: box,
    );
  }
}

/// Konuşmacı atama satırı — Hören Teil 4 (a/b/c yatay butonlar).
class GoetheSprecherPicker extends StatelessWidget {
  final List<Map<String, String>> sprecher; // label / name
  final String? value;
  final ValueChanged<String> onChanged;

  /// Web: prefix of each option's accessible name ("Aufgabe 1").
  final String? semanticsPrefix;

  const GoetheSprecherPicker({
    super.key,
    required this.sprecher,
    required this.value,
    required this.onChanged,
    this.semanticsPrefix,
  });

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: sprecher.map((s) {
        final label = s['label'] ?? '';
        final name = s['name'] ?? '';
        final sel = value == label;
        return Semantics(
          button: true,
          selected: sel,
          label: '${semanticsPrefix == null ? '' : '$semanticsPrefix: '}$label',
          excludeSemantics: true,
          onTap: () => onChanged(label),
          child: GestureDetector(
          onTap: () => onChanged(label),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            padding:
                const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: sel
                  ? GoetheColors.accent
                  : Colors.white.withValues(alpha: 0.55),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(
                color: sel ? GoetheColors.accent : GoetheColors.border,
                width: sel ? 2 : 1,
              ),
            ),
            child: Text(
              '${label.toUpperCase()} · $name',
              style: TextStyle(
                color: sel ? Colors.white : GoetheColors.ink,
                fontWeight: sel ? FontWeight.bold : FontWeight.w500,
                fontSize: 13,
              ),
            ),
          ),
        ));
      }).toList(),
    );
  }
}

/// Soru gövdesi kutusu (numara + metin + içerik).
class GoetheQuestionBox extends StatelessWidget {
  final String id;
  final String question;
  final Widget child;
  final String? badge;

  const GoetheQuestionBox({
    super.key,
    required this.id,
    required this.question,
    required this.child,
    this.badge,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: GoetheColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (badge != null) ...[
            Text(
              badge!,
              style: const TextStyle(
                fontFamily: serif,
                fontWeight: FontWeight.bold,
                color: GoetheColors.accent,
                fontSize: 13,
              ),
            ),
            const SizedBox(height: 8),
          ],
          Text(
            '$id. $question',
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: GoetheColors.ink,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

/// "Antwort gespeichert" bildirimi (retro Teil'de gösterilmez).
void showGoetheSavedSnack(BuildContext context) {
  ScaffoldMessenger.of(context).clearSnackBars();
  ScaffoldMessenger.of(context).showSnackBar(
    const SnackBar(
      content: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.check_circle, color: Colors.white, size: 18),
          SizedBox(width: 8),
          Flexible(
            child: Text('Antwort gespeichert',
                style: TextStyle(color: Colors.white, fontSize: 13)),
          ),
        ],
      ),
      backgroundColor: GoetheColors.accent,
      duration: Duration(seconds: 1),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(12))),
    ),
  );
}
