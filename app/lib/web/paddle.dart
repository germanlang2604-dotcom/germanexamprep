import 'dart:js_interop';

import '../config.dart';

@JS('gepPaddle.init')
external JSBoolean _init(JSString env, JSString token);

@JS('gepPaddle.open')
external JSPromise<JSString> _open(JSString env, JSString token, JSString priceId, JSString email, JSString userId);

/// Starts Paddle.js (web/paddle_checkout.js); false when it is not loaded.
bool paddleInit() {
  try {
    return _init(AppConfig.paddleEnv.toJS, AppConfig.paddleClientToken.toJS).toDart;
  } catch (_) {
    return false;
  }
}

/// Opens the overlay checkout: 'completed', 'closed' or 'unavailable'.
Future<String> paddleCheckout({required bool monthly, required String email, required String userId}) async {
  try {
    final price = monthly ? AppConfig.paddlePriceMonthly : AppConfig.paddlePriceWeekly;
    final r = await _open(AppConfig.paddleEnv.toJS, AppConfig.paddleClientToken.toJS, price.toJS, email.toJS, userId.toJS).toDart;
    return r.toDart;
  } catch (_) {
    return 'unavailable';
  }
}
