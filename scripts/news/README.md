# 식품 안전 소식 자동 모음

`bareunfood.com/news/`(한국어)와 `bareunfood.com/en/news/`(영어) 화면을 만드는 프로그램입니다.

## 하는 일

GitHub가 무료로 돌려 주는 예약 작업(`.github/workflows/news-update.yml`)이 매일 아침 한 번 아래 세 곳에서 새 소식을 받아 화면을 다시 만듭니다. 세 곳 모두 정부가 누구나 무료로 쓰게 열어 둔 자료이고, 가입이나 비용이 없습니다.

| 출처 | 받아 오는 것 |
|---|---|
| FDA 식품 리콜 발표 | 최근 리콜 발표 20건 |
| FDA 주간 리콜 목록 (openFDA) | 최근 45일 리콜 기록. FDA가 매주 갱신합니다. 이 중 한인 식품 관련 항목만 화면에 올립니다 |
| 연방 관보 (Federal Register) | 최근 45일 FDA 규정·공고 중 식품 관련만 |

자동 항목은 영어 원문 제목, 날짜, 원문 링크만 보여 줍니다. 기계 번역은 하지 않습니다.

한 곳에서 받기에 실패하면 그 출처는 지난번 자료를 그대로 보여 주고 화면 위에 안내 한 줄이 붙습니다. 세 곳 모두 실패하면 화면을 바꾸지 않습니다.

## 사람이 고치는 파일 세 개

이 폴더(`scripts/news/`)에 있습니다. 고치는 순서:

1. GitHub 저장소 첫 화면에서 `scripts` → `news` 폴더를 누릅니다.
2. 고칠 파일(예: `notes.json`)을 누릅니다.
3. 오른쪽 위 연필 모양 단추를 누릅니다.
4. 고친 뒤 초록색 **Commit changes…** 단추를 누릅니다.
5. 뜨는 창에서 다시 **Commit changes**를 누릅니다.

게시를 켠 뒤부터는 다음 날 아침 화면에 반영됩니다. 바로 보려면 아래 "게시 잠금 풀기"의 1번처럼 손으로 한 번 돌리면 됩니다.

- `keywords.json`: "우리 업종 관련"으로 위에 올릴 낱말 목록. 묶음마다 화면에 보일 한국어·영어 꼬리표가 붙어 있습니다.
- `notes.json`: 매주 붙이는 한국어 한 줄 해설. `approved`가 `true`인 것만 화면에 나옵니다.
- `manual.json`: 자동으로 받아 올 수 없는 뉴욕주 경보와 FDA 수입 경보를 사람이 옮겨 적는 곳. 역시 `approved: true`만 나옵니다.

`true`와 `false`는 따옴표 없이 씁니다.

주의: 쉼표나 따옴표가 하나라도 빠지거나, 마지막 항목 뒤에 쉼표를 붙이면 파일을 읽지 못해 그날 작업이 멈춥니다. Actions 화면에 빨간 X가 뜨고 GitHub에서 실패 메일이 옵니다. 사이트 화면은 전날 상태로 남아 있으니, 틀린 곳을 고치면 됩니다.

### 한 줄 해설 넣기 (`notes.json`)

`match`에는 화면에 회색으로 보이는 리콜 번호(예: H-0300-2027)나 관보 문서 번호, 또는 원문 링크를 그대로 넣습니다. "FDA 주간 리콜 목록" 항목은 링크가 모두 같으니 반드시 회색 번호를 넣으세요. `week`는 그 주 월요일 날짜입니다. 가장 최근 주의 해설은 화면 맨 위 "이번 주 한 줄 해설"에도 모아 보여 주고, 10일이 지나도 새 해설이 없으면 그 칸은 사라집니다.

```json
{
  "notes": [
    {"match": "H-0300-2027", "week": "2026-12-07", "ko": "이 제품을 받는 가게는 재고를 확인하세요.", "en": "", "approved": true}
  ]
}
```

### 뉴욕주 경보·수입 경보 옮기기 (`manual.json`)

`source`는 뉴욕주 경보면 `ny`, FDA 수입 경보면 `import_alert`. 제목은 발표된 영어 제목 그대로, 주소는 원문 페이지 주소(https로 시작)를 넣습니다. 날짜(`date`)는 2026-12-03처럼 연-월-일로 꼭 넣어야 하고, 60일이 지나면 화면에서 빠집니다. 주소는 https로 시작하는 FDA·뉴욕주·연방 관보 페이지만 받습니다. 날짜나 주소가 맞지 않으면 그날 작업이 멈추고 무엇이 틀렸는지 알려 줍니다. 한인 식품과 관련 있으면 `related`를 `true`로 두어 위쪽에 올립니다.

```json
{
  "items": [
    {"source": "ny", "date": "2026-12-03", "title": "(발표된 영어 제목)", "url": "https://agriculture.ny.gov/...", "related": true, "approved": true}
  ]
}
```

## 게시 잠금 풀기

지금은 잠겨 있습니다. 예약 작업이 매일 화면을 만들기는 하지만, 사이트에는 올리지 않고 검토용 파일로만 남깁니다. 소식 화면도 첫 게시 때 처음 생깁니다.

1. 손으로 한 번 돌려 보기: 저장소의 **Actions** → **Food safety news** → **Run workflow**.
2. 결과 보기: 끝난 실행을 누르고 아래쪽 **Artifacts**의 `news-pages`를 내려받아 압축을 풀고 `news/index.html`을 열어 봅니다.
3. 사이트에 매일 올리기 시작: **Settings** → **Secrets and variables** → **Actions** → **Variables** → **New repository variable**, 이름 `NEWS_AUTOPUBLISH`, 값 `true`.

참고: GitHub는 저장소에 60일 동안 아무 변화가 없으면 예약 작업을 스스로 멈춥니다. 게시를 켠 뒤(`NEWS_AUTOPUBLISH`를 `true`로 바꾼 뒤)에는 매일 자동으로 올라가므로 상관없고, 잠가 둔 채 오래 두면 Actions 화면에서 다시 켜 주면 됩니다.

## 직접 돌려 보기 (개발자용)

```
python3 scripts/news/build_news.py              # 받아 와서 만들기
python3 scripts/news/build_news.py --offline    # news/data.json으로 화면만 다시 만들기
python3 -m unittest discover -s scripts/news    # 인터넷 없이 시험
```
