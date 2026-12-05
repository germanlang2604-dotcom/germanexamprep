import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import '../web/browser.dart';

const _maxWidth = 1160.0;
const _navHeight = 64.0;

double gutter(BuildContext context) =>
    (MediaQuery.sizeOf(context).width * .04).clamp(16.0, 40.0);

/// Page frame shared by every screen: the site's nav bar look with the brand
/// on the left, ruled paper behind the content.
class Shell extends StatelessWidget {
  const Shell({super.key, required this.child, this.actions});

  final Widget child;
  final Widget? actions;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: C.paper,
      body: CustomPaint(
        painter: const _RuledPaper(),
        child: Column(
          children: [
            _NavBar(actions: actions),
            Expanded(
              child: SingleChildScrollView(
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: _maxWidth),
                    child: Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: gutter(context),
                        vertical: MediaQuery.sizeOf(context).width < 600 ? 24 : 48,
                      ),
                      child: child,
                    ),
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

class _NavBar extends StatelessWidget {
  const _NavBar({this.actions});
  final Widget? actions;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: _navHeight,
      decoration: const BoxDecoration(
        color: Color.fromRGBO(231, 224, 210, .86),
        border: Border(bottom: BorderSide(color: C.line)),
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: _maxWidth),
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: gutter(context)),
            child: Row(
              children: [
                const Brand(),
                const Spacer(),
                ?actions,
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Site logo and "germanexamprep.org"; goes back to the marketing site.
class Brand extends StatelessWidget {
  const Brand({super.key});

  @override
  Widget build(BuildContext context) {
    final narrow = MediaQuery.sizeOf(context).width < 440;
    return Semantics(
      link: true,
      label: 'germanexamprep.org home',
      excludeSemantics: true,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: GestureDetector(
          onTap: () => goToSite(),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(9),
                child: Image.asset('assets/logo.png', width: 34, height: 34),
              ),
              const SizedBox(width: 10),
              Text.rich(
                TextSpan(
                  children: const [
                    TextSpan(text: 'germanexamprep'),
                    TextSpan(text: '.org', style: TextStyle(color: C.red)),
                  ],
                  style: TextStyle(
                    fontFamily: serif,
                    fontWeight: FontWeight.w800,
                    fontSize: narrow ? 16 : 19,
                    letterSpacing: -.2,
                    color: C.ink,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// `.ruled` on the site: a hairline every 36px.
class _RuledPaper extends CustomPainter {
  const _RuledPaper();

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = C.rule;
    for (double y = 35; y < size.height; y += 36) {
      canvas.drawRect(Rect.fromLTWH(0, y, size.width, 1), paint);
    }
  }

  @override
  bool shouldRepaint(_RuledPaper oldDelegate) => false;
}

/// A sheet of paper in the middle of the page, for forms and messages.
class CenteredCard extends StatelessWidget {
  const CenteredCard({super.key, required this.child, this.maxWidth = 460});
  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    return Center(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: Container(
          padding: EdgeInsets.all((w * .07).clamp(22.0, 36.0)),
          decoration: BoxDecoration(
            color: C.sheet,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: C.line),
            boxShadow: const [
              BoxShadow(
                color: Color.fromRGBO(40, 25, 5, .10),
                blurRadius: 40,
                offset: Offset(0, 18),
                spreadRadius: -12,
              ),
            ],
          ),
          child: child,
        ),
      ),
    );
  }
}

/// `.eyebrow` on the site: a short rule and spaced capitals.
class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.color = C.muted});
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(width: 36, height: 1, color: color.withValues(alpha: .6)),
          const SizedBox(width: 14),
          Text(text.toUpperCase(), style: eyebrowText.copyWith(color: color)),
        ],
      );
}
