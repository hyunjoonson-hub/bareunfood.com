/* Forms on /contact/ (consultation request) and /ask/ (free question), Korean and English.
   Both send to the same Google Apps Script web app as the online self-check.
   Visitor messages come from data-msg-* attributes on each <form>, so this file holds no page text.
   Payload names match the self-check (contact, industry, region, consent, consentVersion, token)
   so every row lands in the Sheet the same way. form_type tells the kinds apart. */
(function () {
  // Settings live in assets/form-config.js (web app address and Turnstile site key).
  // Until both are filled in, the forms do not send and ask visitors to call or email.
  var CFG = window.BAREUN_FORMS || {};
  var ENDPOINT = String(CFG.ENDPOINT || "");
  var SITE_KEY = String(CFG.TURNSTILE_SITE_KEY || "");
  var CONSENT_VERSION = "2026-12-05";
  var READY = /^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[\w.-]+)\/s\/[\w-]+\/exec$/.test(ENDPOINT) &&
    SITE_KEY !== "" && SITE_KEY.indexOf("PASTE_") !== 0;

  // Turn on the spam check only when the forms are ready, so nothing contacts Cloudflare before that.
  if (READY && document.querySelector("form.consult-form .cf-turnstile")) {
    Array.prototype.forEach.call(document.querySelectorAll(".cf-turnstile"), function (el) {
      el.setAttribute("data-sitekey", SITE_KEY);
    });
    var ts = document.createElement("script");
    ts.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    ts.async = true;
    ts.defer = true;
    document.head.appendChild(ts);
  }

  Array.prototype.forEach.call(document.querySelectorAll("form.consult-form"), setUp);

  function setUp(form) {
    var status = form.querySelector(".form-status");
    var button = form.querySelector('button[type="submit"]');
    var phoneEl = form.elements.phone;
    var emailEl = form.elements.email;
    var busy = false;
    var waited = false;

    function msg(key) { return form.getAttribute("data-msg-" + key) || ""; }
    function show(kind, text) {
      status.className = "form-status show " + kind;
      status.textContent = text;
      status.focus();
    }
    function clearContactCheck() {
      if (phoneEl) phoneEl.setCustomValidity("");
      if (emailEl) emailEl.setCustomValidity("");
    }
    if (phoneEl) phoneEl.addEventListener("input", clearContactCheck);
    if (emailEl) emailEl.addEventListener("input", clearContactCheck);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;

      // Spam trap: people never see this field, so anything in it means a bot.
      if (form.elements.website && form.elements.website.value) {
        show("ok", msg("ok"));
        form.reset();
        return;
      }

      // Where a form has both phone and email, one is needed, and it must fit how they want to be reached.
      clearContactCheck();
      if (phoneEl && emailEl) {
        var phone = phoneEl.value.trim(), email = emailEl.value.trim();
        var picked = form.querySelector('input[name="contact_by"]:checked');
        var by = picked ? picked.value : "";
        if (!phone && !email) phoneEl.setCustomValidity(msg("need-contact"));
        else if (by === "email" && !email) emailEl.setCustomValidity(msg("need-email"));
        else if (by && by !== "email" && !phone) phoneEl.setCustomValidity(msg("need-phone"));
      }

      if (!form.reportValidity()) return;

      if (!READY) {
        show("err", msg("not-ready"));
        return;
      }

      // If the spam check is on the page but has not given a token yet, ask them to wait.
      var tokenEl = form.querySelector('[name="cf-turnstile-response"]');
      // Ask only once: if the check never loads, the next press goes through and the fail message
      // gives them the phone number and email instead of leaving them stuck.
      if (!waited && window.turnstile && form.querySelector(".cf-turnstile") && !(tokenEl && tokenEl.value)) {
        waited = true;
        show("err", msg("wait"));
        return;
      }

      var data = {};
      new FormData(form).forEach(function (value, key) {
        if (key === "website" || key === "cf-turnstile-response") return;
        data[key] = typeof value === "string" ? value.trim() : value;
      });
      data.consent = !!(form.elements.consent && form.elements.consent.checked);
      data.consentVersion = CONSENT_VERSION;
      if (form.elements.publish_ok) data.publish_ok = form.elements.publish_ok.checked;
      data.token = tokenEl ? tokenEl.value : "";
      data.page = location.pathname;

      busy = true;
      button.disabled = true;
      show("ok", msg("sending"));

      // text/plain keeps this a simple request, which Apps Script accepts without a CORS preflight.
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(data)
      })
        .then(function (res) { return res.json(); })
        .then(function (result) {
          if (result && result.ok) {
            show("ok", msg("ok"));
            form.reset();
          } else {
            show("err", msg("fail"));
          }
        })
        .catch(function () { show("err", msg("fail")); })
        .then(function () {
          // A Turnstile token works once, so get a fresh one after every try.
          if (window.turnstile) window.turnstile.reset();
          busy = false;
          button.disabled = false;
        });
    });
  }
})();
