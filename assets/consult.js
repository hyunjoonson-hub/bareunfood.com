/* Consultation request form for /contact/ and /en/contact/.
   Sends the form to the same Google Apps Script web app as the online self-check.
   Messages shown to visitors come from data-msg-* attributes on the <form>, so this
   file holds no page text. */
(function () {
  // TODO: replace with the deployed Apps Script web app URL (ends in /exec).
  // While this placeholder is here, the form does not send and asks visitors to call or email.
  var ENDPOINT = "APPS_SCRIPT_WEB_APP_URL";

  var form = document.getElementById("consult-form");
  if (!form) return;
  var status = document.getElementById("form-status");
  var button = form.querySelector('button[type="submit"]');
  var busy = false;

  // Clear the phone-or-email message as soon as they type in either field.
  ["phone", "email"].forEach(function (name) {
    form.elements[name].addEventListener("input", function () {
      form.elements.phone.setCustomValidity("");
      form.elements.email.setCustomValidity("");
    });
  });

  function msg(key) { return form.getAttribute("data-msg-" + key) || ""; }
  function show(kind, text) {
    status.className = "form-status show " + kind;
    status.textContent = text;
    status.focus();
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    // Spam trap: people never see this field, so anything in it means a bot.
    if (form.elements.website && form.elements.website.value) {
      show("ok", msg("ok"));
      form.reset();
      return;
    }

    // Phone or email is needed, and it has to match the way they want to be reached.
    var phoneEl = form.elements.phone, emailEl = form.elements.email;
    phoneEl.setCustomValidity(""); emailEl.setCustomValidity("");
    var phone = phoneEl.value.trim(), email = emailEl.value.trim();
    var by = (form.querySelector('input[name="contact_by"]:checked') || {}).value;
    if (!phone && !email) phoneEl.setCustomValidity(msg("need-contact"));
    else if (by === "email" && !email) emailEl.setCustomValidity(msg("need-email"));
    else if (by && by !== "email" && !phone) phoneEl.setCustomValidity(msg("need-phone"));

    if (!form.reportValidity()) return;

    if (ENDPOINT.indexOf("https://script.google.com/") !== 0) {
      show("err", msg("not-ready"));
      return;
    }

    var data = {};
    new FormData(form).forEach(function (value, key) {
      if (key === "website") return;
      data[key] = typeof value === "string" ? value.trim() : value;
    });
    data.page = location.pathname;
    data.sent_at = new Date().toISOString();

    if (busy) return;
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
})();
