import 'package:material_ui/material_ui.dart';

import '../services/auth_controller.dart';

/// Gives pages the [AuthController] and rebuilds them when it changes.
class AppScope extends InheritedNotifier<AuthController> {
  const AppScope({super.key, required AuthController auth, required super.child})
      : super(notifier: auth);

  static AuthController of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Same as [of] without subscribing to changes (for callbacks).
  static AuthController read(BuildContext context) =>
      context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
