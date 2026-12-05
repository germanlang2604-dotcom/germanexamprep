// Copied from the mobile app (almanca-sinav-app lib/screens/home_page.dart).
// Web changes: routes instead of Navigator pages, no connectivity check or
// analytics, DTZ opens the app-store dialog, a brand / sign-out row on top
// (site rule), Noto Serif for Georgia. Desktop (≥ 900 px): larger title and
// the three format cards side by side as tall cards (same colours, icons and
// badges); the desk background still fills the window.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../mobile/app_dialogs.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/gate.dart';
import '../widgets/shell.dart';

/// /app/: the format choice (telc, DTZ, Goethe), as in the mobile app.
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) => const MobileGate(child: _FormatHome());
}

/// Web: site brand (links to the site) and sign-out above the mobile header.
class _WebTopRow extends StatelessWidget {
  const _WebTopRow();

  @override
  Widget build(BuildContext context) => const Row(
        children: [Flexible(child: Brand()), SizedBox(width: 12), Spacer(), AccountActions()],
      );
}

class _FormatHome extends StatefulWidget {
  const _FormatHome();
  @override
  State<_FormatHome> createState() => _HomePageState();
}

class _HomePageState extends State<_FormatHome> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  late final Animation<double> _fadeHeader;
  late final Animation<double> _fadeTelc;
  late final Animation<double> _fadeDtz;
  late final Animation<double> _fadeGoethe;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    _fadeHeader  = _interval(0.0, 0.5);
    _fadeTelc    = _interval(0.3, 0.65);
    _fadeDtz     = _interval(0.45, 0.8);
    _fadeGoethe  = _interval(0.6, 1.0);
    _ctrl.forward();
  }

  Animation<double> _interval(double begin, double end) =>
      CurvedAnimation(
        parent: _ctrl,
        curve: Interval(begin, end, curve: Curves.easeOut),
      );

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Widget _slideIn(Animation<double> anim, Widget child) {
    return FadeTransition(
      opacity: anim,
      child: AnimatedBuilder(
        animation: anim,
        builder: (_, c) => Transform.translate(
          offset: Offset(-28 * (1 - anim.value), 0),
          child: c,
        ),
        child: child,
      ),
    );
  }

  Widget _telc(bool tall) => _ExamButton(
        tall: tall,
        title: 'Exam Practice',
        subtitle: 'Compatible with telc standards',
        iconData: Icons.history_edu_rounded,
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFC0392B), Color(0xFF922B21), Color(0xFF6E1A14)],
          stops: [0.0, 0.55, 1.0],
        ),
        shadowColor: const Color(0xFFC0392B),
        showArrow: true,
        onTap: () => context.go(Routes.telc),
      );

  Widget _dtz(bool tall) => _ExamButton(
        tall: tall,
        title: 'Exam Practice',
        subtitle: 'Compatible with DTZ standards',
        iconData: Icons.create,
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF1E88E5), Color(0xFF1565C0), Color(0xFF0D47A1)],
          stops: [0.0, 0.55, 1.0],
        ),
        shadowColor: const Color(0xFF1565C0),
        showArrow: true,
        onTap: () => showAppStoreDialog(context, what: 'DTZ'),
      );

  Widget _goethe(bool tall) => _ExamButton(
        tall: tall,
        title: 'Exam Practice',
        subtitle: 'Compatible with Goethe standards',
        iconData: Icons.menu_book_rounded,
        isNew: true,
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF2D6A4F), Color(0xFF1E4D37), Color(0xFF143826)],
          stops: [0.0, 0.55, 1.0],
        ),
        shadowColor: const Color(0xFF2D6A4F),
        showArrow: true,
        onTap: () => context.go(Routes.goethe),
      );

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    return Scaffold(
      body: Stack(
        children: [
          const _DeskBackground(),
          Positioned.fill(
            child: SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  return SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: Center(
                      child: ConstrainedBox(
                      constraints: BoxConstraints(minHeight: constraints.maxHeight, maxWidth: wide ? 1080 : 520),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        mainAxisAlignment: MainAxisAlignment.start,
                        children: [
                          const SizedBox(height: 16),
                          const _WebTopRow(),
                          SizedBox(height: wide ? 72 : 48),
                          FadeTransition(
                            opacity: _fadeHeader,
                            child: AnimatedBuilder(
                              animation: _fadeHeader,
                              builder: (_, c) => Transform.translate(
                                offset: Offset(0, -20 * (1 - _fadeHeader.value)),
                                child: c,
                              ),
                              child: _Header(wide: wide),
                            ),
                          ),
                          const SizedBox(height: 50),
                          FadeTransition(
                            opacity: _fadeHeader,
                            child: const _SectionDivider(),
                          ),
                          SizedBox(height: wide ? 56 : 40),
                          if (wide)
                            IntrinsicHeight(
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Expanded(child: _slideIn(_fadeTelc, _telc(true))),
                                  const SizedBox(width: 28),
                                  Expanded(child: _slideIn(_fadeDtz, _dtz(true))),
                                  const SizedBox(width: 28),
                                  Expanded(child: _slideIn(_fadeGoethe, _goethe(true))),
                                ],
                              ),
                            )
                          else ...[
                            _slideIn(_fadeTelc, _telc(false)),
                            const SizedBox(height: 28),
                            _slideIn(_fadeDtz, _dtz(false)),
                            const SizedBox(height: 28),
                            _slideIn(_fadeGoethe, _goethe(false)),
                          ],
                          SizedBox(height: wide ? 48 : 24),
                          FadeTransition(
                            opacity: _fadeHeader,
                            child: const Padding(
                              padding: EdgeInsets.symmetric(horizontal: 10.0),
                              child: Text(
                                "Disclaimer: This app is an independent preparation tool and is not affiliated with, approved by, or endorsed by telc gGmbH, g.a.s.t. e.V. or Goethe-Institut.",
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 10,
                                  color: Color(0xFF9A8A72),
                                  height: 1.4,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],
                      ),
                    ),
                    ),
                  );
                }
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({this.wide = false});
  final bool wide;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        RichText(
          textAlign: TextAlign.center,
          text: TextSpan(
            style: TextStyle(
              fontFamily: serif,
              fontSize: wide ? 56 : 36,
              fontWeight: FontWeight.w900,
              color: Color(0xFF1E1810),
              height: 1.15,
              letterSpacing: -0.5,
            ),
            children: const [
              TextSpan(text: 'German Exam\n'),
              TextSpan(
                text: 'Simulator',
                style: TextStyle(color: Color(0xFFB83228)),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SectionDivider extends StatelessWidget {
  const _SectionDivider();

  @override
  Widget build(BuildContext context) {
    final line = Container(
      height: 1,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Colors.transparent, Color(0x33000000), Colors.transparent],
        ),
      ),
    );
    return Row(
      children: [
        Expanded(child: line),
        const Padding(
          padding: EdgeInsets.symmetric(horizontal: 10),
          child: Text(
            'CHOOSE YOUR FORMAT',
            style: TextStyle(
              fontSize: 10,
              letterSpacing: 2.5,
              color: Color(0xFF9A8A72),
            ),
          ),
        ),
        Expanded(child: line),
      ],
    );
  }
}

class _ExamButton extends StatefulWidget {
  final String title;
  final String subtitle;
  final IconData iconData;
  final LinearGradient gradient;
  final Color shadowColor;
  final bool showArrow;
  final bool comingSoon;
  final bool isNew;
  final VoidCallback? onTap;

  const _ExamButton({
    required this.title,
    required this.subtitle,
    required this.iconData,
    required this.gradient,
    required this.shadowColor,
    required this.showArrow,
    this.comingSoon = false, // ignore: unused_element_parameter (kept from the mobile card)
    this.isNew = false,
    this.tall = false,
    this.onTap,
  });

  /// Desktop: a tall card (icon on top, larger type) for the three-column row.
  final bool tall;

  @override
  State<_ExamButton> createState() => _ExamButtonState();
}

class _ExamButtonState extends State<_ExamButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pressCtrl;
  late final Animation<double> _liftAnim;

  @override
  void initState() {
    super.initState();
    _pressCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 160),
    );
    _liftAnim = Tween<double>(begin: 0, end: -5).animate(
      CurvedAnimation(parent: _pressCtrl, curve: Curves.easeOut),
    );
  }

  @override
  void dispose() {
    _pressCtrl.dispose();
    super.dispose();
  }

  Widget _arrow(double size) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.18), shape: BoxShape.circle),
        child: Center(
          child: Text('›', style: TextStyle(color: const Color(0xFFC9A84C), fontSize: size * 0.66, height: 1)),
        ),
      );

  /// Desktop card: icon on top, title and subtitle, arrow at the bottom.
  Widget _tallContent() => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 84,
            height: 84,
            decoration: BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
              boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.25), blurRadius: 12, offset: const Offset(0, 3))],
            ),
            child: Center(child: Icon(widget.iconData, color: widget.shadowColor, size: 44)),
          ),
          const Spacer(),
          Text(widget.title,
              style: const TextStyle(
                  fontFamily: serif, fontSize: 30, fontWeight: FontWeight.w700, color: Colors.white, letterSpacing: -0.4)),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: Text(widget.subtitle,
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: Colors.white.withValues(alpha: 0.85))),
              ),
              if (widget.showArrow) _arrow(44),
            ],
          ),
        ],
      );

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        AnimatedBuilder(
          animation: _liftAnim,
          builder: (_, child) => Transform.translate(
            offset: Offset(0, _liftAnim.value),
            child: child,
          ),
          child: GestureDetector(
            onTapDown: (_) {
              if (widget.onTap != null) _pressCtrl.forward();
            },
            onTapUp: (_) {
              _pressCtrl.reverse();
              widget.onTap?.call();
            },
            onTapCancel: () => _pressCtrl.reverse(),
            child: Container(
              height: widget.tall ? 300 : 90,
              decoration: BoxDecoration(
                gradient: widget.gradient,
                borderRadius: BorderRadius.circular(18),
                boxShadow: [
                  BoxShadow(
                    color: widget.shadowColor.withValues(alpha: 0.38),
                    blurRadius: 24,
                    offset: const Offset(0, 8),
                  ),
                  BoxShadow(
                    color: Colors.white.withValues(alpha: 0.12),
                    blurRadius: 0,
                    offset: const Offset(0, 1),
                  ),
                ],
              ),
              padding: widget.tall ? const EdgeInsets.all(28) : const EdgeInsets.symmetric(horizontal: 16),
              child: widget.tall ? _tallContent() : Row(
                children: [
                  Container(
                    width: 55,
                    height: 55,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.25),
                          blurRadius: 10,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Center(
                      child: Icon(
                        widget.iconData, 
                        color: widget.shadowColor, 
                        size: 30
                      ),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          widget.title,
                          style: const TextStyle(
                            fontFamily: serif,
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            color: Colors.white,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          widget.subtitle,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w500,
                            color: Colors.white.withValues(alpha: 0.85),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (widget.showArrow)
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.18),
                        shape: BoxShape.circle,
                      ),
                      child: const Center(
                        child: Text(
                          '›',
                          style: TextStyle(
                            color: Color(0xFFC9A84C),
                            fontSize: 24,
                            height: 1,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
        if (widget.isNew)
          Positioned(
            top: widget.tall ? -10 : -8,
            right: widget.tall ? 20 : 12,
            child: Container(
              padding:
                  const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFE8622C), Color(0xFFC0392B)],
                ),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.55),
                  width: 1.2,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.25),
                    blurRadius: 8,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: const Text(
                'NEW',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 1.2,
                  height: 1.1,
                  color: Colors.white,
                ),
              ),
            ),
          ),
        if (widget.comingSoon)
          Positioned(
            bottom: -14,
            right: 14,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF1A4A35), Color(0xFF0F2E20)],
                ),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.2),
                  width: 1.5,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.25),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: const Text(
                'Coming Soon',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  letterSpacing: 1.0,
                  color: Colors.white,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _DeskBackground extends StatelessWidget {
  const _DeskBackground();

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.of(context).size;
    return SizedBox.expand(
      child: Stack(
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFFE8E2D5), Color(0xFFDDD7C8), Color(0xFFD4CDC0)],
              ),
            ),
          ),
          CustomPaint(size: size, painter: _NotebookLinesPainter()),
          Positioned(
            bottom: -10, left: -18,
            child: Transform.rotate(
              angle: 3 * 3.141592653589793 / 180,
              child: CustomPaint(
                size: const Size(170, 220),
                painter: _BookStackPainter(),
              ),
            ),
          ),
          Positioned(
            bottom: 30, right: -20,
            child: Transform.rotate(
              angle: -5 * 3.141592653589793 / 180,
              child: CustomPaint(
                size: const Size(110, 180),
                painter: _UprightBookPainter(
                  cover: const Color(0xFFC8BFA8),
                  spine: const Color(0xFFB0A58E),
                  label: 'WÖRTERBUCH',
                ),
              ),
            ),
          ),
          Positioned(
            top: -14, left: -22,
            child: Transform.rotate(
              angle: 8 * 3.141592653589793 / 180,
              child: CustomPaint(
                size: const Size(180, 140),
                painter: _OpenNotebookPainter(),
              ),
            ),
          ),
          Positioned(
            top: -10, right: -28,
            child: Transform.rotate(
              angle: -10 * 3.141592653589793 / 180,
              child: CustomPaint(
                size: const Size(170, 130),
                painter: _OpenBookPainter(),
              ),
            ),
          ),
          Positioned(
            top: size.height * 0.38,
            left: -10,
            child: Transform.rotate(
              angle: -6 * 3.141592653589793 / 180,
              child: CustomPaint(
                size: const Size(70, 120),
                painter: _UprightBookPainter(
                  cover: const Color(0xFF8DB8C8),
                  spine: const Color(0xFF6A98A8),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _NotebookLinesPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFF2C2416).withValues(alpha: 0.055)
      ..strokeWidth = 1;
    for (double y = 32; y < size.height; y += 32) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }
  @override bool shouldRepaint(_) => false;
}

class _BookStackPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final books = [
      [36.0, 50.0, 0xFFD4C4A0, 0xFFB8A882],
      [88.0, 42.0, 0xFF3D7A5E, 0xFF2D5E47],
      [132.0, 40.0, 0xFFC4A882, 0xFFA8906A],
      [174.0, 36.0, 0xFF7CB5B0, 0xFF5A9490],
    ];

    for (final b in books) {
      final double top = b[0].toDouble();
      final double h = b[1].toDouble();
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(8, top, size.width - 16, h), const Radius.circular(4)),
        Paint()..color = Color(b[2].toInt()),
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(8, top, 18, h), const Radius.circular(3)),
        Paint()..color = Color(b[3].toInt()),
      );
    }

    canvas.drawOval(
      Rect.fromCenter(center: Offset(size.width / 2, size.height - 8), width: 140, height: 12),
      Paint()..color = Colors.black.withValues(alpha: 0.12),
    );
  }
  @override bool shouldRepaint(_) => false;
}

class _UprightBookPainter extends CustomPainter {
  final Color cover;
  final Color spine;
  final String? label;
  const _UprightBookPainter({required this.cover, required this.spine, this.label});

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawOval(
      Rect.fromCenter(center: Offset(size.width / 2, size.height - 2), width: size.width * 0.9, height: 8),
      Paint()..color = Colors.black.withValues(alpha: 0.10),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(0, 0, size.width, size.height - 4), const Radius.circular(5)),
      Paint()..color = cover,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(0, 0, size.width * 0.15, size.height - 4), const Radius.circular(4)),
      Paint()..color = spine,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(size.width - 6, 4, 5, size.height - 10), const Radius.circular(2)),
      Paint()..color = const Color(0xFFE8E0D0),
    );
  }
  @override bool shouldRepaint(_) => false;
}

class _OpenNotebookPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width; final h = size.height;
    canvas.drawOval(Rect.fromCenter(center: Offset(w/2, h-4), width: w*0.95, height: 10),
        Paint()..color = Colors.black.withValues(alpha: 0.10));
    canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(2, 4, w/2-8, h-8), const Radius.circular(4)),
        Paint()..color = const Color(0xFFF0EBE0));
    canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(w/2+6, 4, w/2-8, h-8), const Radius.circular(4)),
        Paint()..color = const Color(0xFFEDE8DC));
    canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(w/2-8, 2, 16, h-4), const Radius.circular(4)),
        Paint()..color = const Color(0xFFC8BFA8));
    final dp = Paint()..color = const Color(0xFFA09888);
    for (double y = 16; y < h - 4; y += 20) {
      canvas.drawCircle(Offset(w/2, y), 4, dp);
    }
    final lp = Paint()..color = const Color(0xFF64A0DC).withValues(alpha: 0.35)..strokeWidth = 1;
    for (double y = h * 0.22; y < h - 10; y += 14) {
      canvas.drawLine(Offset(10, y), Offset(w/2-12, y), lp);
      canvas.drawLine(Offset(w/2+12, y), Offset(w-10, y), lp);
    }
  }
  @override bool shouldRepaint(_) => false;
}

class _OpenBookPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width; final h = size.height;
    canvas.drawOval(Rect.fromCenter(center: Offset(w/2, h-2), width: w*0.9, height: 8),
        Paint()..color = Colors.black.withValues(alpha: 0.10));
    final leftPath = Path()
      ..moveTo(10, 12) ..quadraticBezierTo(w/2, 4, w/2, h/2)
      ..lineTo(w/2, h-6) ..lineTo(10, h-6) ..close();
    final rightPath = Path()
      ..moveTo(w-10, 12) ..quadraticBezierTo(w/2, 4, w/2, h/2)
      ..lineTo(w/2, h-6) ..lineTo(w-10, h-6) ..close();
    canvas.drawPath(leftPath,  Paint()..color = const Color(0xFFF2EDE2));
    canvas.drawPath(rightPath, Paint()..color = const Color(0xFFEEE9DE));
    canvas.drawLine(Offset(w/2, 6), Offset(w/2, h-6),
        Paint()..color = Colors.black.withValues(alpha: 0.12)..strokeWidth = 2.5);
    final lp = Paint()..color = const Color(0xFF6488C8).withValues(alpha: 0.28)..strokeWidth = 1;
    for (double y = h*0.28; y < h*0.78; y += 13) {
      canvas.drawLine(Offset(18, y), Offset(w/2-8, y), lp);
      canvas.drawLine(Offset(w/2+8, y), Offset(w-18, y), lp);
    }
    final tp = TextPainter(
      text: const TextSpan(text: 'Deutsch A2',
          style: TextStyle(fontSize: 7, fontWeight: FontWeight.bold, color: Color(0x66503218))),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(16, 14));
  }
  @override bool shouldRepaint(_) => false;
}

