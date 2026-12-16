/*
 * 바른 푸드 컴플라이언스: 양식 설정 (온라인 자가진단, 상담 신청, 무료 고민 상담)
 * Bareun Food Compliance: one settings file for every form on the site.
 *
 * 아래 두 줄만 바꾸면 세 양식이 모두 열립니다. 둘 중 하나라도 비어 있으면
 * 양식은 "온라인 신청은 준비 중"으로 보이고 전화·이메일 안내만 나옵니다.
 *
 * 1. ENDPOINT: Google Apps Script 웹 앱 주소 (https://script.google.com/macros/s/.../exec)
 * 2. TURNSTILE_SITE_KEY: Cloudflare Turnstile 사이트 키 (공개용 키입니다. 비밀 키는 여기에 넣지 않습니다.)
 */
window.BAREUN_FORMS = {
  ENDPOINT: 'https://script.google.com/macros/s/AKfycby4_r0jLXrSaQcPD8FA4O6_LUjwbFoSEYcthKOBoSNyfdQSmotqhtaz4ARw7z5AbH7k/exec',
  TURNSTILE_SITE_KEY: '0x4AAAAAAGzRWVznavjMPLcN'
};
