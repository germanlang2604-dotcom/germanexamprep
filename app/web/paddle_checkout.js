// Paddle.js (Billing v2) overlay checkout for the web app. The app calls
// gepPaddle.init(env, token) at start (so that Paddle's payment links with
// ?_ptxn= open their checkout) and gepPaddle.open(…) from the plan cards.
// Access is never opened here: Paddle's webhook does that on the server.
(function () {
  var ready = false;
  var waiting = null;
  function finish(result) {
    var w = waiting;
    waiting = null;
    if (w) w(result);
  }
  function init(env, token) {
    if (ready) return true;
    if (!window.Paddle || !token) return false;
    if (env === 'sandbox') window.Paddle.Environment.set('sandbox');
    window.Paddle.Initialize({
      token: token,
      eventCallback: function (e) {
        if (e && e.name === 'checkout.completed') finish('completed');
        else if (e && e.name === 'checkout.closed') finish('closed');
      },
    });
    ready = true;
    return true;
  }
  function open(env, token, priceId, email, userId) {
    return new Promise(function (resolve) {
      if (!init(env, token)) return resolve('unavailable');
      finish('closed');
      waiting = resolve;
      window.Paddle.Checkout.open({
        items: [{ priceId: priceId, quantity: 1 }],
        customer: email ? { email: email } : undefined,
        customData: { user_id: userId },
        settings: { displayMode: 'overlay', theme: 'light', locale: 'en', allowLogout: false },
      });
    });
  }
  window.gepPaddle = { init: init, open: open };
})();
