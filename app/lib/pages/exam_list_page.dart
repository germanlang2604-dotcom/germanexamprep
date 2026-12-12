// Based on the mobile app's lib/screens/goethe_exam_list_page.dart: top bar
// with back button, "Exam 1 … Exam 5" gradient cards, PremiumFooter at the
// bottom. Web changes: exams, locks and progress come from web_catalog();
// RevenueCat paywall → web access sheet (opened at once for users without
// web access, as the mobile paywall); no cache/speaking-limit chips. As in
// the mobile app a card shows only "Access Granted" / "Premium Only" (no
// progress, no scores) and always starts the exam from Lesen: unfinished
// answers are thrown away (exams/exam_run.dart). Desktop (≥ 900 px): wider
// and taller cards with larger type, the same colours and footer.
import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../exams/catalog.dart';
import '../exams/exam_run.dart';
import '../mobile/app_dialogs.dart';
import '../mobile/checkout.dart';
import '../mobile/goethe_widgets.dart';
import '../mobile/layout.dart';
import '../mobile/premium_footer.dart';
import '../router.dart';
import '../theme.dart' show serif;
import '../widgets/app_scope.dart';
import '../widgets/gate.dart';

/// Number of exams planned per level (cards beyond the uploaded ones show
/// "Coming Soon").
const _plannedExams = {'goethe-b2': 5, 'goethe-c1': 5, 'telc-b2': 5, 'telc-c1': 5};

class ExamListPage extends StatelessWidget {
  const ExamListPage({super.key, required this.provider, required this.level});
  final String provider;
  final String level;

  @override
  Widget build(BuildContext context) => MobileGate(child: _ExamList(provider: provider, level: level));
}

/// What a card shows and does for one exam.
class ExamCardState {
  ExamCardState(this.exam, this.modules);
  final int exam;

  /// Catalog rows of this exam, in module order.
  final List<CatalogEntry> modules;

  bool get comingSoon => modules.isEmpty;
  bool get locked => modules.isNotEmpty && modules.every((m) => m.locked);
  /// The first module: an exam always starts here.
  CatalogEntry get first => modules.first;

  String get subtitle {
    if (comingSoon) return 'Coming Soon';
    if (locked) return 'Premium Only';
    return 'Access Granted';
  }
}

List<ExamCardState> examCards(String provider, String level, List<CatalogEntry> catalog) {
  final mine = catalog.where((e) => e.provider == provider && e.level == level).toList();
  final planned = _plannedExams['$provider-$level'] ?? 0;
  final numbers = {for (var n = 1; n <= planned; n++) n, ...mine.map((e) => e.examNumber)}.toList()..sort();
  return [
    for (final n in numbers)
      ExamCardState(
        n,
        mine.where((e) => e.examNumber == n).toList()
          ..sort((a, b) => moduleOrder.indexOf(a.module).compareTo(moduleOrder.indexOf(b.module))),
      ),
  ];
}

class _ExamList extends StatefulWidget {
  const _ExamList({required this.provider, required this.level});
  final String provider;
  final String level;

  @override
  State<_ExamList> createState() => _ExamListState();
}

class _ExamListState extends State<_ExamList> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  final List<Animation<double>> _anims = [];
  late Future<List<CatalogEntry>> _catalog;
  bool _starting = false;

  static const List<Color> _goetheColors = [Color(0xFFA86712), Color(0xFF7A4808)];

  @override
  void initState() {
    super.initState();
    final auth = AppScope.read(context);
    // Back on the list: an exam that was left is over.
    if (auth.run != null) unawaited(endRun(auth));
    _catalog = auth.loadCatalog();
    // As in the mobile app: without access the paywall opens at once.
    _catalog.then((c) {
      final mine = c.where((e) => e.provider == widget.provider && e.level == widget.level);
      if (mounted && mine.any((e) => e.locked)) unawaited(showWebAccessSheet(context));
    }, onError: (Object _) {});
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 700));
    for (int i = 0; i < 12; i++) {
      final start = (i * 0.06).clamp(0.0, 0.55);
      final end = (start + 0.45).clamp(0.0, 1.0);
      _anims.add(CurvedAnimation(parent: _ctrl, curve: Interval(start, end, curve: Curves.easeOut)));
    }
    _ctrl.forward();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Widget _slide(Animation<double> anim, Widget child) => FadeTransition(
        opacity: anim,
        child: AnimatedBuilder(
          animation: anim,
          builder: (_, c) => Transform.translate(offset: Offset(0, 18 * (1 - anim.value)), child: c),
          child: child,
        ),
      );

  void _open(ExamCardState card) {
    if (card.comingSoon) return;
    if (card.locked) {
      showWebAccessSheet(context);
      return;
    }
    _start(card.first.ref);
  }

  Future<void> _start(ExamRef ref) async {
    if (_starting) return;
    _starting = true;
    final auth = AppScope.read(context);
    try {
      await startRun(auth, ref);
      if (mounted) context.go(Routes.examIntro(ref));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('The exam could not be loaded. Please check your internet connection.')));
      }
    } finally {
      _starting = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = '${widget.provider == 'goethe' ? 'Goethe' : 'telc'} ${widget.level.toUpperCase()} Exams';
    final wide = isDesktop(context);
    return Scaffold(
      body: Stack(
        children: [
          const _PageBackground(),
          SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(maxWidth: wide ? 1000 : 600),
                child: FutureBuilder<List<CatalogEntry>>(
                  future: _catalog,
                  builder: (context, snap) {
                    final cards = snap.hasData ? examCards(widget.provider, widget.level, snap.data!) : <ExamCardState>[];
                    final premium = snap.hasData && cards.isNotEmpty && cards.where((c) => !c.comingSoon).every((c) => !c.locked);
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                          child: _slide(_anims[0], _TopBar(title: title, large: wide, back: () => context.go(widget.provider == 'goethe' ? Routes.goethe : Routes.telc))),
                        ),
                        SizedBox(height: wide ? 44 : 36),
                        Expanded(
                          child: snap.connectionState != ConnectionState.done
                              ? const Center(child: CircularProgressIndicator(color: Color(0xFFA86712)))
                              : snap.hasError
                                  ? const Center(
                                      child: Padding(
                                        padding: EdgeInsets.all(24),
                                        child: Text('Exams could not be loaded. Please check your internet connection.',
                                            textAlign: TextAlign.center, style: TextStyle(color: GoetheColors.inkSoft)),
                                      ),
                                    )
                                  : SingleChildScrollView(
                                      physics: const BouncingScrollPhysics(),
                                      padding: const EdgeInsets.symmetric(horizontal: 20),
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.stretch,
                                        children: [
                                          for (int i = 0; i < cards.length; i++) ...[
                                            _slide(
                                              _anims[(i + 1).clamp(0, _anims.length - 1)],
                                              _GoetheExamCard(card: cards[i], colors: _goetheColors, large: wide, onTap: () => _open(cards[i])),
                                            ),
                                            if (i < cards.length - 1) const SizedBox(height: 18),
                                          ],
                                          const SizedBox(height: 40),
                                        ],
                                      ),
                                    ),
                        ),
                        PremiumFooter(
                          colors: _goetheColors,
                          isPremium: premium,
                          onTap: () => premium ? openManageSubscription(context) : showWebAccessSheet(context),
                        ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _GoetheExamCard extends StatefulWidget {
  const _GoetheExamCard({required this.card, required this.colors, required this.onTap, this.large = false});
  final bool large;
  final ExamCardState card;
  final List<Color> colors;
  final VoidCallback onTap;

  @override
  State<_GoetheExamCard> createState() => _GoetheExamCardState();
}

class _GoetheExamCardState extends State<_GoetheExamCard> with SingleTickerProviderStateMixin {
  late final AnimationController _press;
  late final Animation<double> _lift;

  @override
  void initState() {
    super.initState();
    _press = AnimationController(vsync: this, duration: const Duration(milliseconds: 150));
    _lift = Tween<double>(begin: 0, end: -3).animate(CurvedAnimation(parent: _press, curve: Curves.easeOut));
  }

  @override
  void dispose() {
    _press.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final card = widget.card;
    final grey = card.locked || card.comingSoon;
    return Semantics(
      button: !card.comingSoon,
      label: 'Exam ${card.exam}: ${card.subtitle.replaceAll('\n', ', ')}',
      excludeSemantics: true,
      onTap: card.comingSoon ? null : widget.onTap,
      child: AnimatedBuilder(
        animation: _lift,
        builder: (_, child) => Transform.translate(offset: Offset(0, _lift.value), child: child),
        child: MouseRegion(
          cursor: card.comingSoon ? SystemMouseCursors.basic : SystemMouseCursors.click,
          child: GestureDetector(
            onTapDown: (_) => _press.forward(),
            onTapUp: (_) {
              _press.reverse();
              widget.onTap();
            },
            onTapCancel: () => _press.reverse(),
            child: Container(
              height: widget.large ? 104 : 86,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: grey ? [const Color(0xFFB0A58E), const Color(0xFF9A8A72)] : widget.colors,
                ),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: grey ? Colors.black.withValues(alpha: 0.1) : widget.colors.last.withValues(alpha: 0.35),
                    blurRadius: 22,
                    offset: const Offset(0, 5),
                  ),
                ],
              ),
              padding: EdgeInsets.symmetric(horizontal: widget.large ? 32 : 20),
              child: Row(
                children: [
                  Text(
                    'Exam ${card.exam}',
                    style: TextStyle(
                        fontFamily: serif, fontSize: widget.large ? 34 : 24, fontWeight: FontWeight.w900, color: Colors.white, letterSpacing: -0.5),
                  ),
                  Container(
                    width: 1.5,
                    height: widget.large ? 48 : 32,
                    margin: EdgeInsets.symmetric(horizontal: widget.large ? 24 : 16),
                    decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.38), borderRadius: BorderRadius.circular(2)),
                  ),
                  Expanded(
                    child: Text(
                      card.subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: widget.large ? 16 : 12,
                          fontWeight: FontWeight.w600,
                          height: 1.35,
                          color: Colors.white.withValues(alpha: 0.85),
                          letterSpacing: 1.0),
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (!card.comingSoon)
                    Container(
                      width: widget.large ? 54 : 38,
                      height: widget.large ? 54 : 38,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.22),
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white.withValues(alpha: 0.35), width: 1.5),
                      ),
                      child: Center(
                        child: Icon(card.locked ? Icons.lock_rounded : Icons.play_arrow_rounded, color: Colors.white, size: widget.large ? 28 : 20),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.title, required this.back, this.large = false});
  final String title;
  final bool large;
  final VoidCallback back;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          Semantics(
            button: true,
            label: 'Back',
            excludeSemantics: true,
            onTap: back,
            child: GestureDetector(
              onTap: back,
              child: Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: const Color(0xFF1A1610).withValues(alpha: 0.09), shape: BoxShape.circle),
                child: const Center(child: Icon(Icons.arrow_back_rounded, color: Color(0xFF1A1610), size: 22)),
              ),
            ),
          ),
          const SizedBox(width: 16),
          Flexible(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                  fontFamily: serif,
                  fontSize: large ? 40 : 28,
                  fontWeight: FontWeight.w800,
                  color: const Color(0xFF1A1610),
                  letterSpacing: -0.5),
            ),
          ),
        ],
      );
}

class _PageBackground extends StatelessWidget {
  const _PageBackground();

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFFE8E2D5), Color(0xFFDDD7C8), Color(0xFFD4CDC0)],
          ),
        ),
      );
}

/// /app/goethe/c1, /app/telc/b2, /app/telc/c1: same frame, "Coming soon".
class ComingSoonLevelPage extends StatelessWidget {
  const ComingSoonLevelPage({super.key, required this.provider, required this.level});
  final String provider;
  final String level;

  @override
  Widget build(BuildContext context) {
    final name = provider == 'goethe' ? 'Goethe' : 'telc';
    return MobileGate(
      child: Scaffold(
        body: Stack(
          children: [
            const _PageBackground(),
            SafeArea(
              child: Center(
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: isDesktop(context) ? 1000 : 600),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                        child: _TopBar(
                            large: isDesktop(context),
                            title: '$name ${level.toUpperCase()} Exams',
                            back: () => context.go(provider == 'goethe' ? Routes.goethe : Routes.telc)),
                      ),
                      const Expanded(
                        child: Center(
                          child: Padding(
                            padding: EdgeInsets.all(32),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.hourglass_top_rounded, size: 48, color: GoetheColors.accent),
                                SizedBox(height: 16),
                                Text('Coming Soon',
                                    style: TextStyle(
                                        fontFamily: serif, fontSize: 28, fontWeight: FontWeight.w900, color: GoetheColors.ink)),
                                SizedBox(height: 8),
                                Text('These exams are on their way to the web.',
                                    textAlign: TextAlign.center, style: TextStyle(fontSize: 15, color: GoetheColors.inkSoft)),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
