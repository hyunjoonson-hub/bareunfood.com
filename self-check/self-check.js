/*
 * Bareun Food Compliance: online self-check (Korean and English pages share this file).
 *
 * The score is worked out in the visitor's browser. Nothing is sent anywhere
 * unless the visitor fills in the optional request form, ticks consent and presses send.
 *
 * 설정은 assets/form-config.js 한 곳에서 합니다 (웹 앱 주소, 스팸 방지 사이트 키).
 * Settings live in assets/form-config.js. If either value is missing,
 * the request form stays closed and the score still works.
 */
// Phone and email come from the page (the site's _data/site.yml), so they are changed in one place.
var BAREUN_CONTACT = (function () {
  var el = document.currentScript;
  return {
    phone: (el && el.getAttribute('data-phone')) || '(347) 932-3693',
    email: (el && el.getAttribute('data-email')) || 'info@bareunfood.com'
  };
})();

var BAREUN_SELF_CHECK_CONFIG = {
  ENDPOINT: (window.BAREUN_FORMS && window.BAREUN_FORMS.ENDPOINT) || 'PASTE_APPS_SCRIPT_WEB_APP_URL_HERE',
  TURNSTILE_SITE_KEY: (window.BAREUN_FORMS && window.BAREUN_FORMS.TURNSTILE_SITE_KEY) || 'PASTE_TURNSTILE_SITE_KEY_HERE',
  CONSENT_VERSION: '2026-12-05'
};

(function () {
  'use strict';

  var CONFIG = BAREUN_SELF_CHECK_CONFIG;
  var TOTAL = 12;
  // Which gap to fix first when several are open: registration and the food safety plan
  // decide whether a plant can operate at all; allergens and temperature are the most
  // common recall and citation causes; record-keeping items follow.
  var PRIORITY = [1, 3, 5, 7, 6, 12, 4, 2, 9, 10, 8, 11];

  var TEXT = {
    ko: {
      missing: function (nums) { return nums.join(', ') + '번에 답해 주세요.'; },
      bands: [
        { min: 11, title: '준비가 잘 되어 있습니다', body: '이제 남은 일은 이 상태를 지키는 것이에요. 1년에 한 번, 기록이 최신인지 이 12가지로 다시 확인해 보세요.' },
        { min: 7, title: '기본은 갖췄고, 빈 곳이 몇 군데 있습니다', body: '점검에서는 그 빈 곳이 지적 사항이 될 수 있습니다. 아래 항목부터 채우세요.' },
        { min: 0, title: '점검이나 납품처 심사 전에 손볼 곳이 많습니다', body: '한꺼번에 다 하려고 하지 않으셔도 됩니다. 아래 세 가지부터 시작하세요.' }
      ],
      topTitle: '먼저 챙길 세 가지',
      topTitleFew: function (n) { return n === 1 ? '먼저 챙길 한 가지' : '먼저 챙길 두 가지'; },
      allGood: '12가지 모두 "예"로 답하셨습니다. 1년에 한 번은 그 기록들이 정말 최신인지 다시 확인해 보세요.',
      valuetext: function (score) { return '12가지 중 ' + score + '가지'; },
      progress: function (n) { return n === 12 ? '12문항에 모두 답하셨습니다' : '12문항 중 ' + n + '개 답함'; },
      subject: function (score) { return '자가진단 결과 (' + score + '/12), 상담 부탁드립니다'; },
      message: function (score, items) { return ['안녕하세요. 자가진단 결과를 보냅니다.', '점수: 12점 만점에 ' + score + '점'].concat(items.length ? ['먼저 챙길 일: ' + items.join(', ')] : [], ['업종:', '만드는 것:', '결과를 같이 보고 싶습니다.']).join('\n'); },
      needContact: '전화번호나 이메일 중 하나를 적어 주세요.',
      badEmail: '이메일 주소를 다시 확인해 주세요.',
      needConsent: '개인정보 안내 동의 칸에 표시해 주세요.',
      needVerify: '스팸 확인이 아직 끝나지 않았습니다. 잠시 뒤 다시 눌러 주세요.',
      sending: '보내는 중…',
      sent: '잘 받았습니다. 영업일 기준 이틀 안에 대표가 직접 연락드리겠습니다.',
      failed: '보내지 못했습니다. 전화·문자(' + BAREUN_CONTACT.phone + ')나 이메일(' + BAREUN_CONTACT.email + ')로 점수를 알려 주세요.'
    },
    en: {
      missing: function (nums) { return nums.length === 1 ? 'Please answer question ' + nums[0] + '.' : 'Please answer questions ' + nums.join(', ') + '.'; },
      bands: [
        { min: 11, title: 'You are well prepared', body: 'What is left is keeping it that way. Once a year, run these 12 questions again to make sure your records are current.' },
        { min: 7, title: 'The basics are in place, with a few gaps', body: 'In an inspection, those gaps can become findings. Start with the items below.' },
        { min: 0, title: 'There is a lot to fix before an inspection or a buyer audit', body: 'You do not have to do it all at once. Start with the three items below.' }
      ],
      topTitle: 'Three things to fix first',
      topTitleFew: function (n) { return n === 1 ? 'One thing to fix first' : 'Two things to fix first'; },
      allGood: 'You answered "Yes" to all 12. Once a year, check that those records really are current.',
      valuetext: function (score) { return score + ' of 12'; },
      progress: function (n) { return n === 12 ? 'All 12 answered' : n + ' of 12 answered'; },
      subject: function (score) { return 'Self-check result (' + score + '/12), consultation request'; },
      message: function (score, items) { return ['Hello, here is my self-check result.', 'Score: ' + score + ' out of 12'].concat(items.length ? ['To fix first: ' + items.join(', ')] : [], ['Type of business:', 'What we make:', 'I would like to go over it with you.']).join('\n'); },
      needContact: 'Please enter a phone number or an email address.',
      badEmail: 'Please check the email address.',
      needConsent: 'Please tick the box to agree to the privacy notice.',
      needVerify: 'The spam check is still running. Press again in a moment.',
      sending: 'Sending…',
      sent: 'Received. Our founder will contact you personally within two business days.',
      failed: 'Your request was not sent. Call or text ' + BAREUN_CONTACT.phone + ', or email ' + BAREUN_CONTACT.email + ', with your score.'
    }
  };

  var lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
  var T = TEXT[lang];

  var form = document.getElementById('sc-form');
  if (!form) return;
  var errorBox = document.getElementById('sc-error');
  var result = document.getElementById('sc-result');
  var lastAnswers = null;
  var lastTop = [];

  function questionEl(n) { return form.querySelector('.sc-q[data-q="' + n + '"]'); }

  function readAnswers() {
    var answers = {};
    var missing = [];
    for (var n = 1; n <= TOTAL; n++) {
      var checked = form.querySelector('input[name="q' + n + '"]:checked');
      answers['q' + n] = checked ? checked.value : '';
      if (!checked) missing.push(n);
    }
    return { answers: answers, missing: missing };
  }

  function bandFor(score) {
    for (var i = 0; i < T.bands.length; i++) {
      if (score >= T.bands[i].min) return T.bands[i];
    }
    return T.bands[T.bands.length - 1];
  }

  function renderResult(answers) {
    var score = 0;
    for (var n = 1; n <= TOTAL; n++) if (answers['q' + n] === 'yes') score++;

    var top = [];
    for (var i = 0; i < PRIORITY.length && top.length < 3; i++) {
      if (answers['q' + PRIORITY[i]] !== 'yes') top.push(PRIORITY[i]);
    }

    var band = bandFor(score);
    document.getElementById('sc-score-num').textContent = String(score);
    document.getElementById('sc-band-title').textContent = band.title;
    document.getElementById('sc-band-body').textContent = band.body;
    document.getElementById('sc-bar-fill').style.width = Math.round(score / TOTAL * 100) + '%';
    document.getElementById('sc-bar').setAttribute('aria-valuenow', String(score));
    document.getElementById('sc-bar').setAttribute('aria-valuetext', T.valuetext(score));

    var topTitle = document.getElementById('sc-top-title');
    var topList = document.getElementById('sc-top-list');
    var allGood = document.getElementById('sc-allgood');
    topList.innerHTML = '';
    if (top.length === 0) {
      topTitle.hidden = true;
      topList.hidden = true;
      allGood.hidden = false;
      allGood.textContent = T.allGood;
    } else {
      topTitle.hidden = false;
      topList.hidden = false;
      allGood.hidden = true;
      topTitle.textContent = top.length === 3 ? T.topTitle : T.topTitleFew(top.length);
      top.forEach(function (q) {
        var el = questionEl(q);
        var li = document.createElement('li');
        var strong = document.createElement('strong');
        strong.textContent = el.getAttribute('data-short');
        var p = document.createElement('p');
        p.textContent = el.querySelector('.sc-tip').textContent;
        li.appendChild(strong);
        li.appendChild(p);
        topList.appendChild(li);
      });
    }

    // Ready-to-send text and email. Nothing leaves the page until the visitor presses send in their own app.
    var sms = document.getElementById('sc-sms'), mail = document.getElementById('sc-mail');
    if (sms && mail) {
      var text = encodeURIComponent(T.message(score, top.map(function (q) { return questionEl(q).getAttribute('data-short'); })));
      sms.href = sms.getAttribute('href').split('?')[0] + '?&body=' + text;
      mail.href = mail.getAttribute('href').split('?')[0] + '?subject=' + encodeURIComponent(T.subject(score)) + '&body=' + text;
    }

    lastAnswers = answers;
    lastTop = top;
    result.hidden = false;
    return score;
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var read = readAnswers();
    var all = form.querySelectorAll('.sc-q');
    for (var i = 0; i < all.length; i++) {
      all[i].classList.remove('is-missing');
      all[i].querySelector('fieldset').removeAttribute('aria-invalid');
    }
    if (read.missing.length) {
      read.missing.forEach(function (n) {
        questionEl(n).classList.add('is-missing');
        questionEl(n).querySelector('fieldset').setAttribute('aria-invalid', 'true');
      });
      errorBox.textContent = T.missing(read.missing);
      errorBox.hidden = false;
      var first = questionEl(read.missing[0]).querySelector('input');
      first.focus();
      return;
    }
    errorBox.hidden = true;
    renderResult(read.answers);
    result.focus();
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Once a result is showing, keep it in step with any changed answer.
  var progress = document.getElementById('sc-progress');
  function countAnswers() { if (progress) progress.textContent = T.progress(TOTAL - readAnswers().missing.length); }
  countAnswers();

  form.addEventListener('change', function (ev) {
    countAnswers();
    var q = ev.target.closest && ev.target.closest('.sc-q');
    if (q) { q.classList.remove('is-missing'); q.querySelector('fieldset').removeAttribute('aria-invalid'); }
    if (result.hidden) return;
    var read = readAnswers();
    if (!read.missing.length) renderResult(read.answers);
  });

  var printBtn = document.getElementById('sc-print');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

  // ===== Optional request for a free explanation of the result =====
  var reqForm = document.getElementById('sc-request-form');
  var reqClosed = document.getElementById('sc-request-closed');
  var status = document.getElementById('sc-status');
  var isOpen = /^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[\w.-]+)\/s\/[\w-]+\/exec$/.test(CONFIG.ENDPOINT) &&
    CONFIG.TURNSTILE_SITE_KEY.indexOf('PASTE_') !== 0;

  if (!reqForm) return;
  if (!isOpen) {
    reqForm.hidden = true;
    if (reqClosed) reqClosed.hidden = false;
    return;
  }
  reqForm.hidden = false;
  if (reqClosed) reqClosed.hidden = true;

  // Cloudflare Turnstile (spam check) loads only when a visitor starts filling in the
  // request form, so visitors who only check their score never contact Cloudflare.
  var turnstileToken = '';
  var turnstileFailed = false;
  var widgetId = null;
  var turnstileLoading = false;
  function turnstileError() { turnstileToken = ''; turnstileFailed = true; }
  window.bareunTurnstileReady = function () {
    if (!window.turnstile) { turnstileError(); return; }
    widgetId = window.turnstile.render('#sc-turnstile', {
      sitekey: CONFIG.TURNSTILE_SITE_KEY,
      language: lang,
      callback: function (token) { turnstileToken = token; turnstileFailed = false; },
      'expired-callback': function () { turnstileToken = ''; },
      'error-callback': turnstileError
    });
  };
  function loadTurnstile() {
    if (turnstileLoading) return;
    turnstileLoading = true;
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=bareunTurnstileReady&render=explicit';
    s.async = true;
    s.defer = true;
    s.onerror = turnstileError;
    document.head.appendChild(s);
    // Blocked by an ad blocker or a network filter: give the phone and email instead of waiting forever.
    setTimeout(function () { if (!turnstileToken && widgetId === null) turnstileError(); }, 15000);
  }
  reqForm.addEventListener('focusin', loadTurnstile);

  function val(name) {
    var el = reqForm.elements[name];
    return el ? String(el.value || '').trim() : '';
  }

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'sc-status' + (kind ? ' ' + kind : '');
  }

  reqForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!lastAnswers) return;
    var phone = val('phone');
    var email = val('email');
    if (!phone && !email) { setStatus(T.needContact, 'err'); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setStatus(T.badEmail, 'err'); return; }
    if (!reqForm.elements.consent.checked) { setStatus(T.needConsent, 'err'); return; }
    if (!turnstileToken) {
      loadTurnstile();
      setStatus(turnstileFailed ? T.failed : T.needVerify, 'err');
      return;
    }

    var payload = {
      lang: lang,
      answers: lastAnswers,
      top: lastTop,
      business: val('business'),
      contact: val('contact'),
      phone: phone,
      email: email,
      industry: val('industry'),
      region: val('region'),
      consent: true,
      consentVersion: CONFIG.CONSENT_VERSION,
      page: location.pathname,
      website: val('hp_x9'),
      token: turnstileToken
    };

    var btn = reqForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    setStatus(T.sending, '');

    // text/plain keeps this a "simple" request, so the browser sends no preflight
    // that Apps Script cannot answer.
    fetch(CONFIG.ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data && data.ok) {
          setStatus(T.sent, 'ok');
          reqForm.querySelectorAll('input, select, button').forEach(function (el) { el.disabled = true; });
        } else {
          throw new Error('rejected');
        }
      })
      .catch(function () {
        setStatus(T.failed, 'err');
        btn.disabled = false;
        turnstileToken = '';
        if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
      });
  });
})();
