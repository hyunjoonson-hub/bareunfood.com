# Privacy notice: form consent line and publishing notes

Draft, 2026-12-05. Final wording to be checked by a lawyer together with the first client contract.

## Consent line for forms (put right above the Send button)

### Korean (/ 자가진단, 상담 신청 양식)

```html
<p class="consent-note">보내 주신 정보는 답변과 상담 연락에만 쓰고, 다른 회사에 팔거나 넘기지 않습니다.
  <a href="/privacy/">개인정보 안내</a></p>
<label class="consent">
  <input type="checkbox" name="consent" value="yes" required>
  개인정보 안내를 읽었고, 연락을 받기 위해 제 정보를 보내는 데 동의합니다.
</label>
```

### English (/en/ forms)

```html
<p class="consent-note">We use what you send only to reply and to contact you about a consultation. We do not sell or share it with other companies.
  <a href="/en/privacy/">Privacy Notice</a></p>
<label class="consent">
  <input type="checkbox" name="consent" value="yes" required>
  I have read the Privacy Notice and agree to send my information so you can contact me.
</label>
```

The form backend (Apps Script) should save the consent value and the time it was given in the same Sheet row.
The box must start unticked.

## Links to add (other pages, not changed here)

- Korean home footer: add `<a href="privacy/">개인정보 안내</a>`
- English home footer: add `<a href="privacy/">Privacy Notice</a>`
- Every form: the consent line above.

## Sentences that depend on decisions not yet made

- Section 4 (where it is kept): assumes a business Google account with two-step sign-in. Change if the intake tool changes (for example Tally).
- Section 5 (how long): two years after last contact is a proposed default.
- Section 2: the Cloudflare Turnstile line is on (the forms use it). If cookie-free visit counting is added, add the line kept in the HTML comment.
- "Last updated" date: set to the day it goes live.
- Spanish version: after a native speaker reviews it.
