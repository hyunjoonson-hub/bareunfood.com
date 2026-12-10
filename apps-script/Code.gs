/**
 * 바른 푸드 컴플라이언스: 온라인 자가진단 결과 설명 신청 받기
 * Bareun Food Compliance: receives optional self-check requests from bareunfood.com.
 *
 * What it does
 *   - Checks the Cloudflare Turnstile token (spam check).
 *   - Adds one row to the sheet "자가진단 신청" (online self-check), or hands consultation
 *     requests and free questions to Consult.gs ("상담 신청", "고민 상담" sheets).
 *   - Sends an alert email.
 *
 * Settings live in Project Settings > Script properties, never in this file:
 *   ALERT_EMAIL        (required) where alert mail goes
 *   TURNSTILE_SECRET   (required) Cloudflare Turnstile secret key
 *   ALLOWED_HOSTNAMES  (optional) default "bareunfood.com,www.bareunfood.com"
 *   MAX_PER_HOUR       (optional) default 30
 *
 * The script is bound to the Google Sheet (Extensions > Apps Script from the sheet).
 * Run setup() once from the editor before deploying. See SETUP-ko.md.
 */

var SHEET_NAME = '자가진단 신청';
var TOTAL = 12;

var SHORT_KO = [
  'FDA 식품시설 등록과 갱신',
  '뉴욕주 식품가공 허가(Article 20-C)',
  '서면 식품안전계획',
  '위해요소 분석',
  '알레르겐 파악과 라벨 표시',
  '세척·소독 절차와 기록',
  '온도 기록과 조치 기록',
  '해충 관리 계약과 보고서',
  '직원 위생 교육 기록',
  '공급업체 목록과 입고 기록',
  '기록 2년 보관',
  '리콜 절차와 모의 리콜'
];

var INDUSTRY_KO = {
  rte: '반찬·김치·떡 등 조리식품 제조', seafood: '수산물 가공', bakery: '제과·제빵',
  sauce: '소스·양념·음료', 'import': '식품 수입·유통', restaurant: '식당·케이터링', other: '기타'
};
var REGION_KO = { nyc: '뉴욕시', li: '롱아일랜드', nys: '뉴욕주 다른 지역', nj: '뉴저지', other: '기타' };

var HEADERS = ['접수 시각', '화면 언어', '점수(12점 만점)', '먼저 챙길 항목', '업체 이름', '담당자', '전화', '이메일',
  '업종', '지역', '동의', '동의 문구 판', '보낸 화면', '진행 상태', '메모'];
for (var h = 1; h <= TOTAL; h++) HEADERS.push('문항 ' + h);

/** Run once from the editor: creates the sheet and its header row. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  // Keep phone numbers and names as typed (no number conversion, no lost leading zeros).
  sheet.getRange('D:H').setNumberFormat('@');
  sheet.getRange('L:M').setNumberFormat('@');
  // The consultation and free question sheets (Consult.gs) are made in the same run.
  if (typeof setupIntake === 'function') setupIntake();
  var props = PropertiesService.getScriptProperties();
  var missing = ['ALERT_EMAIL', 'TURNSTILE_SECRET'].filter(function (k) { return !props.getProperty(k); });
  if (missing.length) {
    Logger.log('스크립트 속성이 비어 있습니다: ' + missing.join(', ') + ' (프로젝트 설정 > 스크립트 속성에서 넣어 주세요)');
  } else {
    Logger.log('준비 완료. 이제 배포 > 새 배포 > 웹 앱으로 배포하세요.');
  }
}

function doGet() {
  return json_({ ok: true, service: 'bareunfood-self-check' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > 20000) {
      return json_({ ok: false, error: 'bad_request' });
    }
    var data = JSON.parse(e.postData.contents);

    // Honeypot: real visitors never fill this hidden field. Answer "ok" so bots learn nothing.
    if (data.website) { console.warn('honeypot field filled; request dropped'); return json_({ ok: true }); }

    if (!verifyTurnstile_(String(data.token || ''))) return json_({ ok: false, error: 'verify' });
    if (!underHourlyLimit_()) return json_({ ok: false, error: 'busy' });

    // Consultation request (/contact/) and free question (/ask/) are handled in Consult.gs.
    if (data.form_type === 'consultation' || data.form_type === 'question') return json_(handleIntake_(data));

    var clean = clean_(data);
    if (clean.error) return json_({ ok: false, error: clean.error });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var sheet = ss.getSheetByName(SHEET_NAME);
      if (!sheet) { setup(); sheet = ss.getSheetByName(SHEET_NAME); }
      sheet.appendRow(clean.row);
    } finally {
      lock.releaseLock();
    }

    try { sendAlert_(clean); } catch (mailErr) { console.error('alert mail failed: ' + mailErr); }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

function clean_(d) {
  var answers = d.answers || {};
  var ans = [];
  var score = 0;
  for (var n = 1; n <= TOTAL; n++) {
    var a = answers['q' + n];
    if (a !== 'yes' && a !== 'no') return { error: 'answers' };
    if (a === 'yes') score++;
    ans.push(a === 'yes' ? '예' : '아니오');
  }

  // Work out the top three again here rather than trusting what the page sent.
  var priority = [1, 3, 5, 7, 6, 12, 4, 2, 9, 10, 8, 11];
  var top = [];
  for (var i = 0; i < priority.length && top.length < 3; i++) {
    if (answers['q' + priority[i]] !== 'yes') top.push(priority[i]);
  }
  var topText = top.map(function (q) { return q + '. ' + SHORT_KO[q - 1]; }).join(' / ');

  var phone = text_(d.phone, 30);
  var email = text_(d.email, 120);
  if (!phone && !email) return { error: 'contact' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'email' };
  if (d.consent !== true) return { error: 'consent' };

  var lang = d.lang === 'en' ? 'en' : 'ko';
  var industry = INDUSTRY_KO[d.industry] || '';
  var region = REGION_KO[d.region] || '';
  var c = {
    lang: lang, score: score, topText: topText,
    business: text_(d.business, 100), contact: text_(d.contact, 60),
    phone: phone, email: email, industry: industry, region: region,
    consentVersion: text_(d.consentVersion, 20), page: text_(d.page, 100)
  };
  c.row = [new Date(), lang === 'en' ? '영어' : '한국어', score, cell_(topText), cell_(c.business), cell_(c.contact),
    cell_(phone), cell_(email), industry, region, '동의함', cell_(c.consentVersion), cell_(c.page), '새 신청', '']
    .concat(ans);
  return c;
}

/** Trim, drop control characters and cap length. */
function text_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

/** Stop a value from being read as a spreadsheet formula. */
function cell_(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function verifyTurnstile_(token) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('TURNSTILE_SECRET');
  if (!secret || !token || token.length > 2048) return false;
  var res = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'post',
    payload: { secret: secret, response: token },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) return false;
  var out = JSON.parse(res.getContentText());
  if (!out.success) return false;
  var allowed = (props.getProperty('ALLOWED_HOSTNAMES') || 'bareunfood.com,www.bareunfood.com')
    .split(',').map(function (s) { return s.trim(); });
  return allowed.indexOf(out.hostname) !== -1;
}

function underHourlyLimit_() {
  var max = Number(PropertiesService.getScriptProperties().getProperty('MAX_PER_HOUR')) || 30;
  var cache = CacheService.getScriptCache();
  var key = 'count_' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var count = Number(cache.get(key)) || 0;
    if (count >= max) return false;
    cache.put(key, String(count + 1), 3700);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function sendAlert_(c) {
  var to = PropertiesService.getScriptProperties().getProperty('ALERT_EMAIL');
  if (!to) return;
  var subject = '[바른푸드] 자가진단 결과 설명 신청: ' + c.score + '/12' + (c.business ? ' (' + c.business + ')' : '');
  var body = [
    '온라인 자가진단에서 결과 설명 신청이 들어왔습니다.',
    '',
    '점수: ' + c.score + ' / 12',
    '먼저 챙길 항목: ' + (c.topText || '없음 (12개 모두 예)'),
    '',
    '업체 이름: ' + (c.business || '-'),
    '담당자: ' + (c.contact || '-'),
    '전화: ' + (c.phone || '-'),
    '이메일: ' + (c.email || '-'),
    '업종: ' + (c.industry || '-'),
    '지역: ' + (c.region || '-'),
    '화면 언어: ' + (c.lang === 'en' ? '영어' : '한국어'),
    '',
    '전체 답변은 Google 시트 "' + SHEET_NAME + '"에 있습니다: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  ].join('\n');
  var opts = { to: to, subject: subject, body: body, name: 'Bareun Food 자가진단' };
  if (c.email) opts.replyTo = c.email;
  MailApp.sendEmail(opts);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
