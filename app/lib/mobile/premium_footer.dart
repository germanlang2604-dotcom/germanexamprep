// Copied from the mobile app (almanca-sinav-app lib/widgets/premium_footer.dart).
// Web changes: material_ui, Noto Serif, withValues; texts name web access.
import 'package:material_ui/material_ui.dart';

import '../theme.dart' show serif;

/// Sinav listesi sayfalarinin altinda duran "Go Premium" paneli.
///
/// Liste 10 sinava cikinca sayfa kaydirmali hale geldi ve panel, kartlarin
/// hemen altina yapisik duruyordu: ayni gradyan, ayni yukseklik, arada bosluk
/// yok — kaydirirken kartlarla panel arka arkaya gelip tek bir yigin gibi
/// gorunuyordu. Panel artik kendi bej yuzeyinde duruyor; ustundeki gecis
/// serisi kartlarin panelin arkasina girerken sert bir cizgiyle kesilmesini
/// onler. Kartin kendisi (radius, gradyan, golge) liste kartlariyla ayni
/// tasarim dilini kullanir, yalnizca daha alcak ve daha yumusak golgelidir ki
/// kart yigininin devami gibi okunmasin.
///
/// telc / DTZ / Goethe B1 / Goethe A2 liste sayfalarinin DORDU de bunu
/// kullanir; tek fark [colors] ile gelen modul vurgu rengidir.
class PremiumFooter extends StatelessWidget {
  /// Modulun vurgu gradyani (telc seviye renkleri, DTZ mavisi, Goethe amberi).
  final List<Color> colors;

  /// Premium kullanicida baslik "Manage Subscription" olur.
  final bool isPremium;

  final VoidCallback onTap;

  const PremiumFooter({
    super.key,
    required this.colors,
    required this.isPremium,
    required this.onTap,
  });

  /// Panelin oturdugu yuzey — sayfa arka planiyla ayni bej aile.
  static const Color _surface = Color(0xFFE3DCCE);

  @override
  Widget build(BuildContext context) {
    final accent = colors.last;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Kartlar panelin arkasina kayarken yumusak sonlansin.
        const IgnorePointer(
          child: SizedBox(
            width: double.infinity,
            height: 28,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0x00E3DCCE), _surface],
                ),
              ),
            ),
          ),
        ),
        Container(
          width: double.infinity,
          decoration: const BoxDecoration(
            color: _surface,
            border: Border(
              top: BorderSide(color: Color(0x141A1610), width: 1),
            ),
          ),
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 16),
          child: Semantics(
            button: true,
            label: isPremium ? 'Web Access Active' : 'Get Web Access',
            excludeSemantics: true,
            onTap: onTap,
            child: GestureDetector(
            onTap: onTap,
            child: Container(
              height: 72,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: colors,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: accent.withValues(alpha: 0.26),
                    blurRadius: 18,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Row(
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.22),
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.35),
                        width: 1.5,
                      ),
                    ),
                    child: const Center(
                      child: Icon(
                        Icons.star_rounded,
                        size: 20,
                        color: Colors.white,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          isPremium ? 'Web Access Active' : 'Get Web Access',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: serif,
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                            letterSpacing: -0.5,
                            height: 1.1,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          isPremium
                              ? 'All telc and Goethe B2/C1 exams are open'
                              : 'Unlock all telc and Goethe B2/C1 exams',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: Colors.white.withValues(alpha: 0.82),
                            letterSpacing: 0.2,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Icon(
                    Icons.chevron_right_rounded,
                    size: 26,
                    color: Colors.white.withValues(alpha: 0.9),
                  ),
                ],
              ),
            ),
          ),
          ),
        ),
      ],
    );
  }
}
