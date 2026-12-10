/* bareunfood.com: the few things that need a script.
   Everything still works and stays readable when this file does not run. */
(function () {
  var doc = document;

  // 1. Phone menu: open and close the slide-out panel.
  var btn = doc.querySelector('.menu-btn');
  var nav = doc.getElementById('site-menu');
  var scrim = doc.querySelector('.scrim');
  if (btn && nav) {
    var closeBtn = nav.querySelector('.menu-close');
    var open = function () {
      nav.classList.add('is-open'); if (scrim) scrim.classList.add('is-open');
      doc.body.classList.add('menu-open');
      btn.setAttribute('aria-expanded', 'true');
      var first = nav.querySelector('a'); if (first) first.focus();
    };
    var close = function (back) {
      nav.classList.remove('is-open'); if (scrim) scrim.classList.remove('is-open');
      doc.body.classList.remove('menu-open');
      btn.setAttribute('aria-expanded', 'false');
      if (back) btn.focus();
    };
    btn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', function () { close(true); });
    if (scrim) scrim.addEventListener('click', function () { close(true); });
    doc.addEventListener('keydown', function (e) {
      if (!nav.classList.contains('is-open')) return;
      if (e.key === 'Escape') { close(true); return; }
      if (e.key === 'Tab') {
        // Keep Tab inside the open panel.
        var items = nav.querySelectorAll('a[href], button');
        if (!items.length) return;
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    // Widening the window past the phone layout closes the panel.
    if (window.matchMedia) {
      var wide = window.matchMedia('(min-width: 900px)');
      var onWide = function () { if (wide.matches && nav.classList.contains('is-open')) close(false); };
      if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
    }
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a') && nav.classList.contains('is-open')) close(false);
    });
  }

  // 2. Deadline notices: hide each one once its date has passed (New York time), even before the site is rebuilt.
  var dls = doc.querySelectorAll('[data-until]');
  for (var i = 0; i < dls.length; i++) {
    var until = Date.parse(dls[i].getAttribute('data-until') + 'T00:00:00-05:00');
    if (!isNaN(until) && Date.now() >= until) dls[i].hidden = true;
  }

  // 2b. Days left, counted in New York dates: "22일 남음", "오늘 마감".
  var ny = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  var dues = doc.querySelectorAll('[data-due]');
  for (var k = 0; k < dues.length; k++) {
    var left = Math.round((Date.parse(dues[k].getAttribute('data-due')) - Date.parse(ny)) / 864e5);
    if (left >= 0) dues[k].textContent = left === 0 ? '오늘' : left + '일 남음';
  }

  // 3. Home checklist: tick the boxes once on first view.
  var list = doc.querySelector('.checklist');
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (list && !calm) list.classList.add('play');
})();
