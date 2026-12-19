// Web plan prices in euros for visitors in Europe (by the browser's time
// zone; Turkey, Russia and Belarus keep US dollars). The pages are built with
// US dollar prices; this swaps "$10" for "€10" in the page text. The checkout
// sells the matching euro product (app/lib/web/currency.dart).
(function () {
  var notEuro = ['Istanbul', 'Moscow', 'Minsk', 'Kaliningrad', 'Samara', 'Saratov', 'Ulyanovsk', 'Volgograd', 'Kirov', 'Astrakhan', 'Simferopol'];
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return; }
  if (tz.indexOf('Europe/') !== 0 || notEuro.indexOf(tz.slice(7)) >= 0) return;
  document.documentElement.setAttribute('data-cur', 'eur');
  function swap() {
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode && n.parentNode.nodeName;
        return p === 'SCRIPT' || p === 'STYLE' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    var n;
    while ((n = w.nextNode())) {
      if (n.nodeValue.indexOf('$') >= 0) n.nodeValue = n.nodeValue.replace(/\$(\d)/g, '€$1');
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', swap); else swap();
})();
