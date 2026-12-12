// Copied from the mobile app (almanca-sinav-app lib/screens/goethe_level_page.dart;
// telc's level_page.dart is the same screen). Web changes: one page for both
// formats, A1–B1 open the app-store dialog, B2/C1 go to web routes
// (locked "COMING SOON" cards stay tappable and open a coming-soon page),
// back goes to /app/, Noto Serif for Georgia. Desktop (≥ 900 px): the five
// cards stand side by side as tall cards, still rising like stairs.
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../mobile/app_dialogs.dart';
import '../mobile/layout.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/gate.dart';
import '../widgets/new_badge.dart';

enum LevelState { available, locked }

class GoetheLevelItem {
  final String code;
  final String name;
  final List<Color> colors;
  final LevelState state;

  /// Kilitli kartta gösterilecek etiket ('COMING\nSOON' / 'VERY\nSOON').
  final String lockLabel;

  /// A "NEW" badge on the card (telc B2 and C1 since their launch).
  final bool isNew;

  const GoetheLevelItem({
    required this.code,
    required this.name,
    required this.colors,
    required this.state,
    this.lockLabel = 'COMING\nSOON',
    this.isNew = false,
  });
}

List<GoetheLevelItem> _levelsFor(String format) => [
  const GoetheLevelItem(
    code: 'A1',
    name: 'BEGINNER',
    colors: [Color(0xFF2B8F8D), Color(0xFF1B6A68), Color(0xFF104A48)],
    state: LevelState.available,
  ),
  const GoetheLevelItem(
    code: 'A2',
    name: 'ELEMENTARY',
    colors: [Color(0xFF1C7371), Color(0xFF10514F), Color(0xFF083836)],
    state: LevelState.available,
  ),
  const GoetheLevelItem(
    code: 'B1',
    name: 'INTERMEDIATE',
    colors: [Color(0xFFD68A22), Color(0xFFA86712), Color(0xFF7A4808)],
    state: LevelState.available,
  ),
  GoetheLevelItem(
    code: 'B2',
    name: 'UPPER INTERMEDIATE',
    colors: const [Color(0xFFB85D1E), Color(0xFF8C420F), Color(0xFF632B06)],
    state: LevelState.available,
    isNew: format == 'telc',
  ),
  GoetheLevelItem(
    code: 'C1',
    name: 'ADVANCED',
    colors: const [Color(0xFFA33B2E), Color(0xFF7A251B), Color(0xFF57160F)],
    state: LevelState.available,
    isNew: format == 'telc',
  ),
];

/// /app/goethe and /app/telc: the level choice, as in the mobile app.
class LevelsPage extends StatelessWidget {
  const LevelsPage({super.key, required this.format});

  /// 'goethe' or 'telc'.
  final String format;

  @override
  Widget build(BuildContext context) => MobileGate(child: _Levels(format: format));
}

class _Levels extends StatefulWidget {
  const _Levels({required this.format});
  final String format;

  @override
  State<_Levels> createState() => _GoetheLevelPageState();
}

class _GoetheLevelPageState extends State<_Levels>
    with TickerProviderStateMixin {
  late final List<AnimationController> _controllers;
  late final List<Animation<double>> _offsetAnims;
  late final List<Animation<double>> _opacityAnims;
  late final List<GoetheLevelItem> _levels = _levelsFor(widget.format);
  String get _name => widget.format == 'goethe' ? 'Goethe' : 'telc';

  @override
  void initState() {
    super.initState();
    _controllers = List.generate(
      _levels.length,
      (i) => AnimationController(
        vsync: this,
        duration: const Duration(milliseconds: 480),
      ),
    );

    _offsetAnims = _controllers
        .map((c) => Tween<double>(begin: 24, end: 0).animate(
              CurvedAnimation(parent: c, curve: Curves.easeOut),
            ))
        .toList();

    _opacityAnims = _controllers
        .map((c) => Tween<double>(begin: 0, end: 1).animate(
              CurvedAnimation(parent: c, curve: Curves.easeOut),
            ))
        .toList();

    const delays = [60, 160, 260, 360, 460];
    for (int i = 0; i < _levels.length; i++) {
      Future.delayed(Duration(milliseconds: delays[i]), () {
        if (mounted) _controllers[i].forward();
      });
    }
  }

  @override
  void dispose() {
    for (final c in _controllers) {
      c.dispose();
    }
    super.dispose();
  }

  /// A1–B1 are in the mobile app; B2 and C1 open their web pages.
  VoidCallback _onTapFor(String code) {
    switch (code) {
      case 'A1':
      case 'A2':
      case 'B1':
        return () => showAppStoreDialog(context, what: '$_name $code');
      default:
        return () => context.go(Routes.level(widget.format, code.toLowerCase()));
    }
  }

  Widget _animated(int i, Widget child) => AnimatedBuilder(
        animation: _offsetAnims[i],
        builder: (_, c) => Opacity(
          opacity: _opacityAnims[i].value,
          child: Transform.translate(offset: Offset(0, _offsetAnims[i].value), child: c),
        ),
        child: child,
      );

  /// Desktop: five tall cards in a row, rising from left to right.
  Widget _desktopRow() => Padding(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 40),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            for (int i = 0; i < _levels.length; i++) ...[
              if (i > 0) const SizedBox(width: 20),
              Expanded(
                child: _animated(
                  i,
                  _LevelCard(level: _levels[i], height: 240.0 + 40 * i, tall: true, onTap: _onTapFor(_levels[i].code)),
                ),
              ),
            ],
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final wide = isDesktop(context);
    return Scaffold(
      backgroundColor: const Color(0xFFDDD7C8),
      body: Stack(
        children: [
          const _LinedBackground(),
          SafeArea(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Align(
                  alignment: Alignment.topCenter,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: wide ? 1200 : 600),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                      child: _TopBar(title: '$_name Levels', large: wide),
                    ),
                  ),
                ),
                SizedBox(height: wide ? 48 : 36),
                if (wide)
                  Expanded(
                    child: SingleChildScrollView(
                      child: Center(
                        child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 1200), child: _desktopRow()),
                      ),
                    ),
                  )
                else
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 560),
                      child: LayoutBuilder(
                      builder: (context, constraints) {
                        final fullW = constraints.maxWidth;
                        final widths = [
                          fullW * 0.65,
                          fullW * 0.74,
                          fullW * 0.83,
                          fullW * 0.91,
                          fullW * 1.00,
                        ];
                        return SingleChildScrollView(
                          physics: const BouncingScrollPhysics(),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: List.generate(_levels.length, (i) {
                              return Padding(
                                padding: EdgeInsets.only(
                                  bottom: i < _levels.length - 1 ? 42.0 : 60.0,
                                ),
                                child: AnimatedBuilder(
                                  animation: _offsetAnims[i],
                                  builder: (_, child) => Opacity(
                                    opacity: _opacityAnims[i].value,
                                    child: Transform.translate(
                                      offset: Offset(0, _offsetAnims[i].value),
                                      child: child,
                                    ),
                                  ),
                                  child: _LevelCard(
                                    level: _levels[i],
                                    width: widths[i],
                                    // A1, A2 ve B1 aktif. B2/C1 kilitli
                                    // kalır; _LevelCard kilitli kartta onTap'ı
                                    // zaten yok sayar.
                                    onTap: _onTapFor(_levels[i].code),
                                  ),
                                ),
                              );
                            }),
                          ),
                        );
                      },
                    ),
                    ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LinedBackground extends StatelessWidget {
  const _LinedBackground();

  @override
  Widget build(BuildContext context) {
    return Positioned.fill(
      child: CustomPaint(painter: _LinedPainter()),
    );
  }
}

class _LinedPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = const Color(0xFF2C2416).withValues(alpha: 0.055)
      ..strokeWidth = 1;
    double y = 32;
    while (y < size.height) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
      y += 32;
    }
  }

  @override
  bool shouldRepaint(_LinedPainter old) => false;
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.title, this.large = false});
  final String title;
  final bool large;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        GestureDetector(
          onTap: () => context.go(Routes.home),
          child: Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: const Color(0xFF1A1610).withValues(alpha: 0.09),
              shape: BoxShape.circle,
            ),
            child: const Center(
              child: Icon(
                Icons.arrow_back_rounded,
                color: Color(0xFF1A1610),
                size: 22,
              ),
            ),
          ),
        ),
        const SizedBox(width: 16),
        Text(
          title,
          style: TextStyle(
            fontFamily: serif,
            fontSize: large ? 40 : 28,
            fontWeight: FontWeight.w800,
            color: const Color(0xFF1A1610),
            letterSpacing: -0.5,
          ),
        ),
      ],
    );
  }
}

class _LevelCard extends StatefulWidget {
  final GoetheLevelItem level;
  final double? width;
  final double height;
  final bool tall;
  final VoidCallback? onTap;

  const _LevelCard({required this.level, this.width, this.height = 88, this.tall = false, this.onTap});

  @override
  State<_LevelCard> createState() => _LevelCardState();
}

class _LevelCardState extends State<_LevelCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _shimmerCtrl;
  late final Animation<double> _shimmerAnim;
  bool _pressed = false;

  @override
  void initState() {
    super.initState();
    _shimmerCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 520),
    );
    _shimmerAnim = Tween<double>(begin: -1.6, end: 2.6).animate(
      CurvedAnimation(parent: _shimmerCtrl, curve: Curves.easeInOut),
    );
  }

  @override
  void dispose() {
    _shimmerCtrl.dispose();
    super.dispose();
  }

  /// Desktop card: level code on top, name below, arrow or label at the
  /// bottom.
  Widget _tallContent(bool isLocked) => Padding(
        padding: const EdgeInsets.all(22),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.level.code,
                style: const TextStyle(
                    fontFamily: serif, fontSize: 56, fontWeight: FontWeight.w900, color: Colors.white, letterSpacing: -1)),
            const SizedBox(height: 8),
            Container(width: 40, height: 1.5, color: Colors.white.withValues(alpha: 0.35)),
            const SizedBox(height: 10),
            Text(widget.level.name,
                style: TextStyle(
                    fontSize: 13, fontWeight: FontWeight.w700, letterSpacing: 1.2, color: Colors.white.withValues(alpha: 0.8))),
            const Spacer(),
            Align(
              alignment: Alignment.bottomRight,
              child: isLocked
                  ? Text(widget.level.lockLabel.replaceAll('\n', ' '),
                      style: TextStyle(
                          fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.2, color: Colors.white.withValues(alpha: 0.6)))
                  : Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.22), shape: BoxShape.circle),
                      child: const Center(
                        child: Text('›', style: TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w700)),
                      ),
                    ),
            ),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final isLocked = widget.level.state == LevelState.locked;

    return Semantics(
      button: true,
      label: '${widget.level.code} ${widget.level.name}${isLocked ? ', coming soon' : ''}${widget.level.isNew ? ', new' : ''}',
      excludeSemantics: true,
      onTap: widget.onTap,
      child: GestureDetector(
      onTapDown: isLocked ? null : (_) => setState(() => _pressed = true),
      onTapUp: isLocked
          ? null
          : (_) {
              setState(() => _pressed = false);
              _shimmerCtrl.forward(from: 0);
            },
      onTapCancel: isLocked ? null : () => setState(() => _pressed = false),
      onTap: widget.onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        width: widget.width ?? double.infinity,
        height: widget.height,
        transform: Matrix4.translationValues(0, _pressed ? 2 : 0, 0),
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: widget.level.colors,
          ),
          borderRadius: BorderRadius.circular(20),
          boxShadow: [
            BoxShadow(
              color: widget.level.colors.last.withValues(alpha: _pressed ? 0.20 : 0.32),
              offset: Offset(0, _pressed ? 2 : 6),
              blurRadius: _pressed ? 8 : 18,
            ),
            const BoxShadow(
              color: Color(0x33FFFFFF),
              offset: Offset(0, 1),
              blurRadius: 0,
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Stack(
            alignment: Alignment.center,
            children: [
              if (!isLocked)
                AnimatedBuilder(
                  animation: _shimmerAnim,
                  builder: (_, _) => Positioned.fill(
                    child: Align(
                      alignment: Alignment(_shimmerAnim.value, 0),
                      child: FractionallySizedBox(
                        widthFactor: 0.35,
                        child: Container(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [
                                Colors.transparent,
                                Colors.white.withValues(alpha: 0.14),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              if (widget.level.isNew) const Positioned(top: 10, right: 14, child: NewBadge()),
              if (widget.tall) Positioned.fill(child: _tallContent(isLocked)) else
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Expanded(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          Text(
                            widget.level.code,
                            style: const TextStyle(
                              fontFamily: serif,
                              fontSize: 34,
                              fontWeight: FontWeight.w900,
                              color: Colors.white,
                              letterSpacing: -0.5,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Container(
                            width: 1,
                            height: 32,
                            color: Colors.white.withValues(alpha: 0.30),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              widget.level.name,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                letterSpacing: 1.0,
                                color: Colors.white.withValues(alpha: 0.75),
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (isLocked)
                      Text(
                        widget.level.lockLabel,
                        textAlign: TextAlign.right,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.2,
                          height: 1.3,
                          color: Colors.white.withValues(alpha: 0.55),
                        ),
                      )
                    else
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.22),
                          shape: BoxShape.circle,
                        ),
                        child: const Center(
                          child: Text(
                            '›',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 24,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ));
  }
}
