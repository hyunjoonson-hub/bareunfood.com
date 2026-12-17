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

  // Turnstile calls this (data-error-callback) when the check cannot run, e.g. blocked by the network.
  // The form then sends without a token, and the server's own check decides.
  // A token (data-callback) means it works again, so the wait comes back.
  // When it asks for a click (data-before-interactive-callback), the slot gets room above the button.
  var turnstileFailed = false;
  window.bareunTurnstileError = function () { turnstileFailed = true; };
  window.bareunTurnstileOk = function () { turnstileFailed = false; };
  window.bareunTurnstileShown = function () {
    Array.prototype.forEach.call(document.querySelectorAll(".turnstile-slot"), function (slot) { slot.classList.add("shown"); });
  };

  Array.prototype.forEach.call(document.querySelectorAll("form.consult-form"), setUp);

  function setUp(form) {
    var status = form.querySelector(".form-status");
    var button = form.querySelector('button[type="submit"]');
    var buttonText = button.textContent;
    var done = form.parentNode.querySelector(".form-done");
    var phoneEl = form.elements.phone;
    var emailEl = form.elements.email;
    var busy = false;
    var waits = 0;
    var errorCount = 0;
    var byTouched = false;
    var autoEmail = false;

    function msg(key) { return form.getAttribute("data-msg-" + key) || ""; }
    function show(kind, text, focus) {
      status.className = "form-status show " + kind;
      status.textContent = text;
      if (focus) status.focus();
    }
    function hideStatus() { status.className = "form-status"; status.textContent = ""; }

    // Each mistake is a note with its own id, placed right under what it is about:
    // under a field's box, under a choice group's title, or under the box that was not ticked.
    function noteId(el) { return "err-" + form.id + "-" + el.name; }
    function targets(el) {
      return el.type === "radio" ? form.querySelectorAll('input[type="radio"][name="' + el.name + '"]') : [el];
    }
    function frame(el) {
      if (el.type === "radio") return el.closest("fieldset");
      if (el.type === "checkbox") return el.closest(".consent-box");
      return null;
    }
    function describe(el, id, on) {
      var ids = (el.getAttribute("aria-describedby") || "").split(" ").filter(function (x) { return x && x !== id; });
      if (on) ids.push(id);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    }
    function setError(el, text) {
      var id = noteId(el);
      var note = document.getElementById(id);
      if (!note) {
        note = document.createElement("p");
        note.className = "field-error";
        note.id = id;
        if (el.type === "radio") {
          var group = el.closest("fieldset");
          group.insertBefore(note, group.querySelector(".choices"));
        } else if (el.type === "checkbox") {
          var label = el.closest("label");
          label.parentNode.insertBefore(note, label.nextSibling);
        } else {
          el.parentNode.insertBefore(note, el.nextSibling);
        }
      }
      note.textContent = text;
      Array.prototype.forEach.call(targets(el), function (t) {
        t.setAttribute("aria-invalid", "true");
        describe(t, id, true);
      });
      var box = frame(el);
      if (box) box.setAttribute("data-invalid", "");
      errorCount++;
    }
    function clearError(el) {
      var id = noteId(el);
      var note = document.getElementById(id);
      if (!note) return;
      note.parentNode.removeChild(note);
      Array.prototype.forEach.call(targets(el), function (t) {
        t.removeAttribute("aria-invalid");
        describe(t, id, false);
      });
      var box = frame(el);
      if (box && !box.querySelector(".field-error")) box.removeAttribute("data-invalid");
      // Once every mistake is fixed, the "check the fields" line goes too.
      if (!form.querySelector(".field-error") && status.className.indexOf("err") > -1) hideStatus();
    }
    function clearAll() {
      Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea"), function (el) {
        if (el.name && el.type !== "hidden") clearError(el);
      });
      errorCount = 0;
    }

    // Fix-as-you-go: a mistake disappears as soon as the field is changed.
    function onEdit(event) {
      var el = event.target;
      if (!el.name || !el.getAttribute) return;
      clearError(el);
      // Phone and email are checked together, so editing one clears both.
      if (el === phoneEl && emailEl) clearError(emailEl);
      if (el === emailEl && phoneEl) clearError(phoneEl);
      if (el.name === "contact_by") {
        byTouched = true;
        if (phoneEl) clearError(phoneEl);
        if (emailEl) clearError(emailEl);
      }
    }
    form.addEventListener("input", onEdit);
    form.addEventListener("change", onEdit);

    // Checks every field, writes what is missing under it, and returns the first field to fix.
    function check() {
      clearAll();
      var first = null;
      var seenGroups = {};
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.type === "hidden" || el.name === "website" || el.disabled) return;
        if (el.type === "radio") {
          if (seenGroups[el.name]) return;
          seenGroups[el.name] = true;
          var group = form.querySelectorAll('input[type="radio"][name="' + el.name + '"]');
          var needed = Array.prototype.some.call(group, function (r) { return r.required; });
          var picked = form.querySelector('input[type="radio"][name="' + el.name + '"]:checked');
          if (needed && !picked) { setError(el, msg("pick")); first = first || el; }
          return;
        }
        if (el.type === "checkbox") {
          if (el.required && !el.checked) { setError(el, msg("consent")); first = first || el; }
          return;
        }
        var value = String(el.value || "").trim();
        if (el.required && !value) { setError(el, msg("required")); first = first || el; return; }
        if (el.type === "email" && value && ((el.validity && el.validity.typeMismatch) || !/@[^@\s]+\.[^@\s]+$/.test(value))) {
          setError(el, msg("email-format")); first = first || el;
        }
      });

      // Where a form has both phone and email, one is needed, and it must fit how they want to be reached.
      if (phoneEl && emailEl && !phoneEl.required && !emailEl.required) {
        var phone = phoneEl.value.trim(), email = emailEl.value.trim();
        var pickedBy = form.querySelector('input[name="contact_by"]:checked');
        var by = pickedBy ? pickedBy.value : "";
        // Someone who leaves only an email and never changed "best way to reach you" means email;
        // the sheet gets "email" for this send only, and the choice on screen is left as it is.
        autoEmail = !phone && !!email && !byTouched && by !== "email";
        if (autoEmail) by = "email";
        var target = null, text = "";
        if (!phone && !email) { target = phoneEl; text = msg("need-contact"); }
        else if (by === "email" && !email) { target = emailEl; text = msg("need-email"); }
        else if (by && by !== "email" && !phone) { target = phoneEl; text = msg("need-phone"); }
        if (target && target.getAttribute("aria-invalid") !== "true") {
          setError(target, text);
          if (!first || target.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) first = target;
        }
      }
      return first;
    }

    function finish() {
      form.reset();
      byTouched = false;
      // The "service you picked" note from the services page no longer matches a fresh form.
      var picked = form.parentNode.querySelector(".picked");
      if (picked) picked.hidden = true;
      clearAll();
      hideStatus();
      if (done) {
        form.hidden = true;
        done.hidden = false;
        var heading = done.querySelector("h2");
        if (heading) heading.focus();
        done.scrollIntoView({ block: "start" });
      } else {
        show("ok", msg("ok"), true);
      }
    }

    if (done) {
      var again = done.querySelector("[data-form-again]");
      if (again) again.addEventListener("click", function () {
        done.hidden = true;
        form.hidden = false;
        var firstField = form.querySelector("input:not([type=hidden]):not([tabindex='-1']), textarea, select");
        if (firstField) firstField.focus();
      });
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;

      // Spam trap: people never see this field, so anything in it means a bot.
      if (form.elements.website && form.elements.website.value) {
        finish();
        return;
      }

      var first = check();
      if (first) {
        show("err", errorCount > 1 ? msg("check-many").replace("{n}", errorCount) : msg("check"), false);
        first.focus();
        return;
      }

      if (!READY) {
        show("err", msg("not-ready"), true);
        return;
      }

      // If the spam check is on the page but has not given a token yet, ask them to wait.
      var tokenEl = form.querySelector('[name="cf-turnstile-response"]');
      // Ask at most twice per try: if the check never gives a token, the third press goes through and
      // the fail message gives them the phone number and email instead of leaving them stuck.
      // waits starts again after every finished try, so a second try waits too.
      if (waits < 2 && !turnstileFailed && window.turnstile && form.querySelector(".cf-turnstile") && !(tokenEl && tokenEl.value)) {
        waits++;
        show("err", msg("wait"), true);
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
      if (autoEmail) data.contact_by = "email";
      data.token = tokenEl ? tokenEl.value : "";
      data.page = location.pathname;

      busy = true;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.textContent = msg("sending");
      show("ok pending", msg("sending"), false);

      // text/plain keeps this a simple request, which Apps Script accepts without a CORS preflight.
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(data)
      })
        .then(function (res) { return res.json(); })
        .then(function (result) {
          if (result && result.ok) finish();
          else show("err", msg("fail"), true);
        })
        .catch(function () { show("err", msg("fail"), true); })
        .then(function () {
          // A Turnstile token works once, so get a fresh one after every try.
          if (window.turnstile) window.turnstile.reset();
          busy = false;
          waits = 0;
          button.disabled = false;
          button.removeAttribute("aria-busy");
          button.textContent = buttonText;
        });
    });
  }
})();
