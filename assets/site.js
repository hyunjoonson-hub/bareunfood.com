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
      btn.setAttribute('aria-expanded', 'true');
      var first = nav.querySelector('a'); if (first) first.focus();
    };
    var close = function (back) {
      nav.classList.remove('is-open'); if (scrim) scrim.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      if (back) btn.focus();
    };
    btn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', function () { close(true); });
    if (scrim) scrim.addEventListener('click', function () { close(true); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) close(true);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a') && nav.classList.contains('is-open')) close(false);
    });
  }

  // 2. Deadline line: hide it once its date has passed, even before the site is rebuilt.
  var dl = doc.querySelector('.topbar .deadline[data-until]');
  if (dl) {
    var until = Date.parse(dl.getAttribute('data-until') + 'T00:00:00-05:00');
    if (!isNaN(until) && Date.now() >= until) dl.hidden = true;
  }

  // 3. Home checklist: tick the boxes once on first view.
  var list = doc.querySelector('.checklist');
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (list && !calm) list.classList.add('play');
})();
