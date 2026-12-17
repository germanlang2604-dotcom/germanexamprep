// /snow.js: light falling snow for the year-end sale, on the site and in the
// web app. Draws on one canvas that ignores the mouse, so nothing under it
// stops working. Off after the sale ends, for "reduce motion" users and
// while the tab is hidden. To remove: delete the two <script> tags
// (src/layouts/Base.astro, app/web/index.html) and this file.
(function () {
  var END = Date.parse('2027-01-01T00:00:00+03:00');
  if (Date.now() >= END) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function start() {
    var c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000';
    document.body.appendChild(c);
    var ctx = c.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = 0, H = 0, flakes = [];

    function size() {
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = W < 700 ? 22 : 45;
      while (flakes.length < n) flakes.push(make(true));
      flakes.length = n;
    }
    function make(anywhere) {
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -10,
        r: 1 + Math.random() * 2.6,
        vy: 0.35 + Math.random() * 0.8,
        sway: Math.random() * Math.PI * 2,
        a: 0.35 + Math.random() * 0.45,
      };
    }
    size();
    window.addEventListener('resize', size);

    var last = 0;
    function frame(t) {
      if (Date.now() >= END) { c.remove(); return; }
      var dt = last ? Math.min((t - last) / 16.7, 3) : 1;
      last = t;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.sway += 0.01 * dt;
        f.y += f.vy * dt;
        f.x += Math.sin(f.sway) * 0.35 * dt;
        if (f.y > H + 10) flakes[i] = f = make(false);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(170,190,215,' + f.a + ')';
        ctx.fill();
      }
      if (!document.hidden) requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { last = 0; requestAnimationFrame(frame); }
    });
    requestAnimationFrame(frame);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
