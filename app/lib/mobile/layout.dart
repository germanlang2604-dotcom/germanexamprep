import 'package:material_ui/material_ui.dart';

/// Width from which pages use the desktop layout. Below it the pages are the
/// mobile app's layout, unchanged.
const double desktopBreakpoint = 900;

bool isDesktop(BuildContext context) => MediaQuery.sizeOf(context).width >= desktopBreakpoint;

/// Desktop text scale for exam pages: the mobile reading text (13.5 px)
/// becomes about 17.5 px.
const desktopTextScale = 1.3;
