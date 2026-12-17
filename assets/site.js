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
      var wide = window.matchMedia('(min-width: 1121px)');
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

  // 2a. Calendar: a fixed date becomes "시행 중" ("In force" on English pages) on its first day.
  var starts = doc.querySelectorAll('.state[data-start]');
  var inForce = doc.documentElement.lang === 'en' ? 'In force' : '시행 중';
  for (var v = 0; v < starts.length; v++) {
    if (Date.now() >= Date.parse(starts[v].getAttribute('data-start') + 'T00:00:00-05:00')) {
      starts[v].textContent = inForce;
      starts[v].className = 'state state-now';
    }
  }

  // 2b. Days left, counted in New York dates: "22일 남음", "오늘 마감".
  var ny = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  var dues = doc.querySelectorAll('[data-due]');
  for (var k = 0; k < dues.length; k++) {
    var left = Math.round((Date.parse(dues[k].getAttribute('data-due')) - Date.parse(ny)) / 864e5);
    if (left >= 0) dues[k].textContent = left === 0 ? '오늘' : left + '일 남음';
  }

  // 4. Services on phones: fold the details, but keep the one the visitor came for open.
  var folds = doc.querySelectorAll('details.more');
  if (folds.length && window.matchMedia) {
    var small = window.matchMedia('(max-width: 640px)');
    var fold = function () {
      for (var m = 0; m < folds.length; m++) folds[m].open = !small.matches || '#' + folds[m].parentNode.id === location.hash;
    };
    var openPicked = function () {
      var el = location.hash.length > 1 && doc.getElementById(location.hash.slice(1));
      var d = el && el.querySelector('details.more');
      if (d) d.open = true;
    };
    fold();
    if (location.hash) { var at = doc.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView(); }
    window.addEventListener('hashchange', openPicked);
    if (small.addEventListener) small.addEventListener('change', fold);
  }

  // 4b. Texts and emails open with the four things we need to know, so the visitor only fills in the blanks.
  function fillMessages(topic) {
    var reach = doc.querySelector('.reach');
    if (!reach) return;
    var lines = [reach.getAttribute('data-hello')];
    if (topic) lines.push(reach.getAttribute('data-topic-label') + topic);
    var body = encodeURIComponent(lines.concat(reach.getAttribute('data-ask').split('|')).join('\n'));
    var texts = doc.querySelectorAll('main a[href^="sms:"], .callbar a[href^="sms:"]');
    for (var r = 0; r < texts.length; r++) texts[r].href = texts[r].href.split('?')[0] + '?&body=' + body;
    var btns = reach.querySelectorAll('.do a[href^="mailto:"]');
    for (var b = 0; b < btns.length; b++) btns[b].href = btns[b].href.split('&body=')[0] + (btns[b].href.indexOf('?') < 0 ? '?' : '') + '&body=' + body;
  }
  fillMessages('');

  // 5. Contact page: carry over the service picked on the services page (?topic=label).
  var picked = doc.querySelector('.picked');
  if (picked && window.URLSearchParams) {
    var want = new URLSearchParams(location.search).get('topic');
    var names = doc.querySelectorAll('#topic-names [data-topic]');
    for (var p = 0; p < names.length; p++) {
      if (names[p].getAttribute('data-topic') !== want) continue;
      var name = names[p].textContent;
      picked.querySelector('strong').textContent = name;
      picked.hidden = false;
      var mails = doc.querySelectorAll('main a[href^="mailto:"], .callbar a[href^="mailto:"]');
      for (var q = 0; q < mails.length; q++) mails[q].href = mails[q].href.split('?')[0] + '?subject=' + encodeURIComponent(picked.getAttribute('data-subject') + name);
      fillMessages(name);
      var form = doc.getElementById('consult-form');
      if (form) {
        var tip = picked.querySelector('.picked-tip'); if (tip) tip.hidden = true;
        var radio = form.querySelector('input[name="concern"][value="' + names[p].getAttribute('data-concern') + '"]');
        if (radio) radio.checked = true;
        if (form.elements.message && !form.elements.message.value) form.elements.message.value = '[' + name + '] ';
      }
    }
  }
})();
