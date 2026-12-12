import 'package:material_ui/material_ui.dart';

/// The orange "NEW" badge of the mobile app (home format card, telc B2/C1 levels).
class NewBadge extends StatelessWidget {
  const NewBadge({super.key});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [Color(0xFFE8622C), Color(0xFFC0392B)]),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: Colors.white.withValues(alpha: 0.55), width: 1.2),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 8, offset: const Offset(0, 3))],
        ),
        child: const Text(
          'NEW',
          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, letterSpacing: 1.2, height: 1.1, color: Colors.white),
        ),
      );
}
