import 'package:flutter_web_plugins/url_strategy.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';
import 'router.dart';
import 'services/auth_controller.dart';
import 'services/link_errors.dart';
import 'theme.dart';
import 'web/browser.dart';
import 'web/paddle.dart';
import 'widgets/app_scope.dart';
import 'widgets/shell.dart';

Future<void> main() async {
  usePathUrlStrategy();
  // Paddle.js: payment links (?_ptxn=…) open their checkout on any page.
  paddleInit();
  WidgetsFlutterBinding.ensureInitialized();

  if (!AppConfig.isConfigured) {
    runApp(const _Message('This build has no Supabase configuration.'));
    removeBootMessage();
    return;
  }

  // Read before Supabase and the router rewrite the URL.
  final linkError = readAuthErrorFromUrl(Uri.base);

  try {
    await Supabase.initialize(
      url: AppConfig.supabaseUrl,
      publishableKey: AppConfig.supabaseKey,
      authOptions: const FlutterAuthClientOptions(
        authFlowType: AuthFlowType.pkce,
      ),
    );
  } catch (_) {
    runApp(const _Message(
      "We can't start the app right now. Please reload the page.",
    ));
    removeBootMessage();
    return;
  }

  final auth = AuthController(
    Supabase.instance.client,
    initialLinkError: linkError,
  );
  runApp(WebApp(auth: auth));
  removeBootMessage();
}

class WebApp extends StatefulWidget {
  const WebApp({super.key, required this.auth});
  final AuthController auth;

  @override
  State<WebApp> createState() => _WebAppState();
}

class _WebAppState extends State<WebApp> {
  late final router = buildRouter(widget.auth);

  @override
  Widget build(BuildContext context) => AppScope(
        auth: widget.auth,
        child: MaterialApp.router(
          title: 'Exam Simulator · germanexamprep.org',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(),
          routerConfig: router,
        ),
      );
}

class _Message extends StatelessWidget {
  const _Message(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        home: Shell(
          child: CenteredCard(
            child: Text(text, style: bodyText, textAlign: TextAlign.center),
          ),
        ),
      );
}
