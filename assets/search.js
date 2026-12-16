/* Site search page. Pagefind (built at deploy time) writes /pagefind/; this file starts its search box.
   A link like /search/?q=라벨 opens with that search already run. */
(function () {
  var box = document.getElementById('search');
  if (!box) return;

  function fail() {
    box.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'search-fail';
    p.textContent = box.getAttribute('data-fail');
    box.appendChild(p);
  }

  function start() {
    if (typeof window.PagefindUI !== 'function') { fail(); return; }
    var ui = new window.PagefindUI({
      element: '#search',
      showImages: false,
      showSubResults: true,
      autofocus: true,
      translations: { placeholder: box.getAttribute('data-placeholder') }
    });
    var q = new URLSearchParams(window.location.search).get('q');
    if (q) ui.triggerSearch(q);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
