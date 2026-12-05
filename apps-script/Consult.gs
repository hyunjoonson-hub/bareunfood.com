/**
 * 바른 푸드 컴플라이언스: 상담 신청(/contact/)과 무료 고민 상담(/ask/) 받기
 * Receives the consultation request and free question forms.
 *
 * This file sits next to Code.gs (online self-check) in the same Apps Script project and
 * uses its helpers: text_(), cell_(), json_(), plus its Turnstile check and hourly limit.
 *
 * To turn it on, add one line in Code.gs doPost(), right after the Turnstile and hourly-limit checks
 * and before clean_(data):
 *
 *     if (data.form_type === 'consultation' || data.form_type === 'question') return json_(handleIntake_(data));
 *
 * Then run setupIntake() once from the editor. Rows go to two sheets, "상담 신청" and "고민 상담",
 * and an alert mail goes to ALERT_EMAIL with Reply-To set to the sender, so answering a question
 * is just replying to that mail.
 *
 * The "공개 허락" column records the optional box on /ask/. Nothing is posted automatically:
 * the owner picks rows marked 허락함, edits them by hand and adds them to qna/index.html.
 */

var INTAKE = {
  consultation: {
    sheet: '상담 신청',
    headers: ['접수 시각', '화면 언어', '걱정되는 것', '업체 이름', '담당자', '전화', '이메일', '편한 연락 방법',
      '상담 언어', '업종', '지역', '하실 말씀', '동의', '동의 문구 판', '보낸 화면', '진행 상태', '메모'],
    subject: '상담 신청'
  },
  question: {
    sheet: '고민 상담',
    headers: ['접수 시각', '화면 언어', '분야', '고민', '이메일', '성함', '업체 이름', '답변 언어',
      '업종', '지역', '공개 허락', '동의', '동의 문구 판', '보낸 화면', '진행 상태', '메모'],
    subject: '무료 고민 상담'
  }
};

var CONCERN_KO = {
  inspection: '점검 대비', supplier_docs: '납품 서류', label: '라벨',
  training: '직원 교육', certification: '인증 준비', other: '기타'
};
var CONTACT_BY_KO = { phone: '전화', text: '문자', kakao: '카카오톡', email: '이메일' };

/** Run once from the editor: creates both sheets and their header rows. */
function setupIntake() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(INTAKE).forEach(function (k) {
    var cfg = INTAKE[k];
    var sheet = ss.getSheetByName(cfg.sheet) || ss.insertSheet(cfg.sheet);
    sheet.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange('C:N').setNumberFormat('@'); // keep phone numbers and text as typed
  });
}

/** Checks one consultation or question submission, saves it and sends the alert. Returns {ok}. */
function handleIntake_(d) {
  var kind = d.form_type === 'question' ? 'question' : 'consultation';
  var cfg = INTAKE[kind];
  if (d.consent !== true) return { ok: false, error: 'consent' };

  var lang = d.lang === 'en' ? 'en' : 'ko';
  var email = text_(d.email, 120);
  var phone = text_(d.phone, 30);
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return { ok: false, error: 'email' };
  var concern = CONCERN_KO[d.concern] || '';
  var industry = (typeof INDUSTRY_KO !== 'undefined' && INDUSTRY_KO[d.industry]) || '';
  var region = (typeof REGION_KO !== 'undefined' && REGION_KO[d.region]) || '';
  var consultLang = d.consult_lang === 'en' ? '영어' : '한국어';
  var c = {
    kind: kind, lang: lang, concern: concern, email: email, phone: phone,
    contact: text_(d.contact, 60), business: text_(d.business, 100),
    industry: industry, region: region, consultLang: consultLang,
    contactBy: CONTACT_BY_KO[d.contact_by] || '',
    message: text_(kind === 'question' ? d.question : d.message, 4000),
    publishOk: kind === 'question' && d.publish_ok === true
  };

  var row;
  if (kind === 'question') {
    if (!c.message) return { ok: false, error: 'question' };
    if (!email) return { ok: false, error: 'contact' };
    row = [new Date(), lang === 'en' ? '영어' : '한국어', concern, cell_(c.message), cell_(email), cell_(c.contact),
      cell_(c.business), consultLang, industry, region, c.publishOk ? '허락함' : '허락 안 함', '동의함', cell_(text_(d.consentVersion, 20)),
      cell_(text_(d.page, 100)), '새 고민', ''];
  } else {
    if (!concern) return { ok: false, error: 'concern' };
    if (!c.business || !c.contact) return { ok: false, error: 'required' };
    if (!phone && !email) return { ok: false, error: 'contact' };
    row = [new Date(), lang === 'en' ? '영어' : '한국어', concern, cell_(c.business), cell_(c.contact), cell_(phone),
      cell_(email), c.contactBy, consultLang, industry, region, cell_(c.message), '동의함',
      cell_(text_(d.consentVersion, 20)), cell_(text_(d.page, 100)), '새 신청', ''];
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(cfg.sheet);
    if (!sheet) { setupIntake(); sheet = ss.getSheetByName(cfg.sheet); }
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }

  try { sendIntakeAlert_(c, cfg); } catch (err) { console.error('alert mail failed: ' + err); }
  return { ok: true };
}

function sendIntakeAlert_(c, cfg) {
  var to = PropertiesService.getScriptProperties().getProperty('ALERT_EMAIL');
  if (!to) return;
  var who = c.business || c.contact || c.email || '';
  var lines = [
    '사이트에서 ' + cfg.subject + '이 들어왔습니다.',
    '',
    (c.kind === 'question' ? '분야: ' : '걱정되는 것: ') + (c.concern || '-'),
    '업체 이름: ' + (c.business || '-'),
    '담당자: ' + (c.contact || '-'),
    '전화: ' + (c.phone || '-'),
    '이메일: ' + (c.email || '-'),
    c.kind === 'question' ? '답변 언어: ' + c.consultLang + ' / Q&A 공개 허락: ' + (c.publishOk ? '허락함' : '허락 안 함') : '편한 연락 방법: ' + (c.contactBy || '-') + ' / 상담 언어: ' + c.consultLang,
    '업종: ' + (c.industry || '-'),
    '지역: ' + (c.region || '-'),
    '',
    c.kind === 'question' ? '고민:' : '하실 말씀:',
    c.message || '-',
    '',
    c.kind === 'question' ? '이 메일에 답장하면 보낸 분에게 바로 갑니다.' : '영업일 기준 이틀 안에 연락하기로 안내되어 있습니다.',
    '시트 "' + cfg.sheet + '": ' + SpreadsheetApp.getActiveSpreadsheet().getUrl()
  ];
  var opts = {
    to: to,
    subject: '[바른푸드] ' + cfg.subject + (who ? ': ' + who : ''),
    body: lines.join('\n'),
    name: 'Bareun Food ' + cfg.subject
  };
  if (c.email) opts.replyTo = c.email;
  MailApp.sendEmail(opts);
}
