/* Light scroll reveal for bareunfood.com.
   - Does nothing if the visitor asked for reduced motion or the browser lacks IntersectionObserver.
   - Only hides things that start below the screen, so nothing visible ever blinks out.
   - Pages opt in by loading this file; the selectors below cover the shared page parts. */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var SELECTOR = [
    '.section-head', '.grid > .card', 'ol.steps', '.creds', '.cta-band',
    '.contact-grid > .card', '.doors > .card', '.sc-group', '.consult-form'
  ].join(',');

  var fold = window.innerHeight || document.documentElement.clientHeight;
  var items = [].slice.call(document.querySelectorAll(SELECTOR)).filter(function (el) {
    return el.getBoundingClientRect().top > fold * 0.92;
  });
  if (!items.length) return;

  var root = document.documentElement;
  function showAll() { items.forEach(function (el) { el.classList.add('is-in'); }); }

  try {
    root.classList.add('motion');
    items.forEach(function (el) {
      var i = el.parentElement ? [].indexOf.call(el.parentElement.children, el) : 0;
      el.style.setProperty('--i', Math.min(i, 5));
      el.classList.add('reveal');
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    items.forEach(function (el) { io.observe(el); });

    // Keyboard users: show a part at once when focus moves into it.
    document.addEventListener('focusin', function (e) {
      var el = e.target.closest && e.target.closest('.reveal');
      if (el) el.classList.add('is-in');
    });
    window.addEventListener('beforeprint', showAll);
  } catch (err) {
    // If anything goes wrong, never leave content faded.
    root.classList.remove('motion');
  }
})();
