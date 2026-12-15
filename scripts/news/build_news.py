#!/usr/bin/env python3
"""Build the Bareun Food "food safety news" pages.

Fetches three free public sources (no API key):
  1. FDA "Food Safety Recalls" RSS feed (daily)
  2. openFDA food enforcement reports (updated weekly by FDA)
  3. Federal Register documents from FDA (daily)

Flags items related to Korean food businesses using scripts/news/keywords.json,
merges them with the previous run's data (news/data.json) so a failed source
does not empty the page, and writes:
  news/index.html      Korean layout
  en/news/index.html   English layout
  news/data.json       merged items, also used as the cache for the next run

Only the English title, date and a link to the original are shown for
automatic items. Korean one-line notes come from scripts/news/notes.json and
appear only when a person marks them approved.

Standard library only. Run from the repository root:
  python3 scripts/news/build_news.py            # fetch and build
  python3 scripts/news/build_news.py --offline  # rebuild pages from news/data.json
  python3 scripts/news/build_news.py --fixtures scripts/news/fixtures   # test input
"""

from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HERE = os.path.dirname(os.path.abspath(__file__))

FDA_RSS_URL = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/food-safety-recalls/rss.xml"
OPENFDA_URL = "https://api.fda.gov/food/enforcement.json"
FR_URL = "https://www.federalregister.gov/api/v1/documents.json"
ENFORCEMENT_REPORTS_PAGE = "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/enforcement-reports"
NY_ALERTS_PAGE = "https://agriculture.ny.gov/food-safety-alerts"
IMPORT_ALERTS_PAGE = "https://www.fda.gov/industry/import-alerts/search-import-alerts"

USER_AGENT = "Mozilla/5.0 (compatible; BareunFoodNewsBot/1.0; +https://bareunfood.com/news/)"
TIMEOUT = 45

KEEP_DAYS = 120          # how long items stay in news/data.json
SHOW_RELATED_DAYS = 60   # related items shown on the page
SHOW_OTHER_DAYS = 30     # other FDA recalls shown on the page
SHOW_OTHER_MAX = 30
SHOW_RULES_DAYS = 45
SHOW_RULES_MAX = 20
WEEKLY_NOTE_MAX_AGE_DAYS = 10   # "this week's notes" disappear if no newer notes are written
OPENFDA_LOOKBACK_DAYS = 45
FR_LOOKBACK_DAYS = 45

try:
    from zoneinfo import ZoneInfo
    NY_TZ = ZoneInfo("America/New_York")
except Exception:  # zoneinfo data missing: fall back to Eastern Standard Time
    NY_TZ = dt.timezone(dt.timedelta(hours=-5))


# ---------------------------------------------------------------- helpers

def load_json(path, default):
    """Read the cache file (news/data.json). A missing or broken cache is not fatal."""
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def load_config(path):
    """Read a file a person edits (keywords, notes, manual items).

    A broken file stops the run with a clear message, so a missing comma never
    quietly empties the page.
    """
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}
    except ValueError as ex:
        raise SystemExit(f"{os.path.relpath(path, ROOT)} is not valid JSON ({ex}). Fix the file and run again.")


def http_get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return resp.read()


def clean_text(s: str | None) -> str:
    if not s:
        return ""
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def https(url: str) -> str:
    url = re.sub(r"\s+", "", url or "")
    if url.startswith("http://"):
        url = "https://" + url[len("http://"):]
    return url


ALLOWED_HOSTS = ("fda.gov", "federalregister.gov", "ny.gov")


def safe_url(url: str) -> str:
    """Return the URL only if it is https and on an official source domain."""
    if not url or "\\" in url or re.search(r"\s", url):
        return ""
    try:
        u = urllib.parse.urlparse(url)
    except ValueError:
        return ""
    host = (u.hostname or "").lower()
    if not re.fullmatch(r"[a-z0-9.-]+", host) or u.username or u.password or u.port not in (None, 443):
        return ""
    if u.scheme != "https" or not any(host == h or host.endswith("." + h) for h in ALLOWED_HOSTS):
        return ""
    return url


def short(s: str, n: int) -> str:
    s = s.strip()
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(" ", 1)[0]
    return cut.rstrip(" ,;:.-") + "…"


# ---------------------------------------------------------------- matching

class Matcher:
    def __init__(self, cfg: dict):
        self.groups = []
        for g in cfg.get("groups", []):
            terms = sorted({t.strip().lower() for t in g.get("terms", []) if t.strip()}, key=len, reverse=True)
            if not terms:
                continue
            pat = r"(?<![a-z0-9])(?:" + "|".join(re.escape(t).replace(r"\ ", r"[\s-]+") for t in terms) + r")(?![a-z0-9])"
            self.groups.append((g["id"], g.get("ko", g["id"]), g.get("en", g["id"]), re.compile(pat, re.I)))
        self.fr_food = self._compile(cfg.get("fr_food_terms", []))
        self.fr_exclude = self._compile(cfg.get("fr_exclude_terms", []))
        self.exclude = self._compile(cfg.get("exclude_phrases", []))
        allergens = sorted({a.strip() for a in cfg.get("allergen_words", []) if a.strip()}, key=len, reverse=True)
        self.allergen_list = None
        if allergens:
            # An allergen word, optionally with a note in brackets ("fish (anchovy)"), but not
            # when it starts a food name such as "fish sauce" or "shrimp paste".
            a = ("(?:" + "|".join(re.escape(x).replace(r"\ ", r"\s+") for x in allergens) + ")"
                 r"(?![a-z])(?!\s+(?:sauce|paste|cakes?|oil|roe|jelly)\b)(?:\s*\([^)]*\))?")
            lead = r"(?:undeclared|contains?|may\s+contain|allerg(?:y|ies|ic)\s+to|sensitivity\s+to|allergen(?:s)?:?)"
            # e.g. "undeclared milk, wheat and fish", "allergy or severe sensitivity to fish"
            self.allergen_list = re.compile(
                lead + r":?\s+" + a + r"(?:\s*(?:,|&|\band\b|\bor\b|/)\s*(?:and\s+|or\s+)?" + a + r")*", re.I)

    @staticmethod
    def _compile(terms):
        terms = [t.strip() for t in terms if t.strip()]
        if not terms:
            return None
        return re.compile(r"(?<![a-z0-9])(?:" + "|".join(re.escape(t) for t in terms) + r")(?![a-z0-9])", re.I)

    def tags(self, text: str) -> list[str]:
        # "undeclared fish" in an allergen recall is about a missing label line,
        # not a fish product, so the allergen list does not count by itself.
        text = text or ""
        if self.allergen_list is not None:
            text = self.allergen_list.sub(" ", text)
        if self.exclude is not None:
            text = self.exclude.sub(" ", text)
        return [gid for gid, _, _, rx in self.groups if rx.search(text)]

    def labels(self):
        return {gid: (ko, en) for gid, ko, en, _ in self.groups}

    def fr_is_food(self, text: str) -> bool:
        # The agency's own name and the name of its law contain the word "food".
        text = re.sub(r"federal\s+food,?\s+drug,?\s+and\s+cosmetic\s+act|food\s+and\s+drug\s+administration(?:'s)?|\bFDA\b",
                      " ", text or "", flags=re.I)
        if self.fr_food is None or not self.fr_food.search(text or ""):
            return False
        if self.fr_exclude is not None and self.fr_exclude.search(text or ""):
            # Keep it if food words clearly dominate (e.g. a food rule that mentions drugs once).
            return len(self.fr_food.findall(text)) >= 3
        return True


# ---------------------------------------------------------------- sources

def _rss_entries(raw: bytes):
    """Yield (title, link, description, pubDate) for each <item>.

    Uses the XML parser first. If the feed is not well-formed (for example a
    bare <br> inside a description), falls back to a simple tag scan.
    """
    try:
        root = ET.fromstring(raw)
        for it in root.iter("item"):
            yield (it.findtext("title"), it.findtext("link") or it.findtext("guid"),
                   it.findtext("description"), it.findtext("pubDate"))
        return
    except ET.ParseError:
        pass
    text = raw.decode("utf-8", errors="replace")

    def tag(block, name):
        m = re.search(rf"<{name}\b[^>]*>(.*?)</{name}>", block, re.S | re.I)
        if not m:
            return ""
        v = m.group(1)
        c = re.fullmatch(r"\s*<!\[CDATA\[(.*)\]\]>\s*", v, re.S)
        return c.group(1) if c else v

    blocks = re.findall(r"<item\b[^>]*>(.*?)</item>", text, re.S | re.I)
    if not blocks:
        raise ValueError("no <item> found in RSS feed")
    for b in blocks:
        yield (html.unescape(tag(b, "title")), html.unescape(tag(b, "link") or tag(b, "guid")),
               tag(b, "description"), tag(b, "pubDate"))


def parse_fda_rss(raw: bytes) -> list[dict]:
    items = []
    for title, link, desc, pub in _rss_entries(raw):
        title = clean_text(title)
        link = https(link or "")
        desc = clean_text(desc)
        pub = pub or ""
        date = ""
        if pub.strip():
            try:
                d = email.utils.parsedate_to_datetime(pub.strip())
                if d.tzinfo is not None:
                    d = d.astimezone(NY_TZ)
                date = d.date().isoformat()
            except (TypeError, ValueError):
                date = ""
        link = safe_url(link)
        if not title or not link:
            continue
        items.append({
            "id": "fda:" + link,
            "source": "fda_recalls",
            "kind": "recall",
            "date": date,
            "title": title,
            "url": link,
            "match_text": title + " " + desc,
            "ref": "",
        })
    if not items:
        raise ValueError("RSS feed had no usable items")
    return items


def openfda_query_url(today: dt.date) -> str:
    start = (today - dt.timedelta(days=OPENFDA_LOOKBACK_DAYS)).strftime("%Y%m%d")
    end = today.strftime("%Y%m%d")
    # openFDA uses literal [ ] and + in its search syntax.
    return f"{OPENFDA_URL}?search=report_date:[{start}+TO+{end}]&sort=report_date:desc&limit=1000"


def parse_openfda(raw: bytes) -> list[dict]:
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("results"), list):
        raise ValueError("unexpected openFDA response")
    items = []
    for r in data["results"]:
        if not isinstance(r, dict):
            continue
        rn = (r.get("recall_number") or "").strip()
        rd = (r.get("report_date") or "").strip()
        date = f"{rd[:4]}-{rd[4:6]}-{rd[6:8]}" if re.fullmatch(r"\d{8}", rd) else ""
        product = clean_text(r.get("product_description"))
        reason = clean_text(r.get("reason_for_recall"))
        firm = clean_text(r.get("recalling_firm"))
        cls = clean_text(r.get("classification"))
        # Match on the product name, not its ingredient list (garlic, fish sauce, etc. appear everywhere).
        product_name = re.split(r"\bingredients?\b\s*:?", product, maxsplit=1, flags=re.I)[0]
        title = f"{firm}: {short(product_name, 140)}" if firm else short(product_name, 160)
        if reason:
            title += f" ({short(reason, 90)})"
        if not rn:
            continue
        items.append({
            "id": "openfda:" + rn,
            "source": "openfda",
            "kind": "recall",
            "date": date,
            "title": title,
            "url": ENFORCEMENT_REPORTS_PAGE,
            "match_text": product_name,
            "firm": firm,
            "ref": rn,
            "class": cls,
        })
    return items


def fr_query_url(today: dt.date) -> str:
    gte = (today - dt.timedelta(days=FR_LOOKBACK_DAYS)).isoformat()
    params = [
        ("conditions[agencies][]", "food-and-drug-administration"),
        ("conditions[type][]", "RULE"),
        ("conditions[type][]", "PRORULE"),
        ("conditions[type][]", "NOTICE"),
        ("conditions[publication_date][gte]", gte),
        ("order", "newest"),
        ("per_page", "1000"),
    ]
    for f in ("title", "type", "abstract", "document_number", "html_url", "publication_date"):
        params.append(("fields[]", f))
    return FR_URL + "?" + urllib.parse.urlencode(params)


def parse_fr(raw: bytes, matcher: Matcher) -> list[dict]:
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("unexpected Federal Register response")
    items = []
    for r in data.get("results") or []:
        if not isinstance(r, dict):
            continue
        title = clean_text(r.get("title"))
        abstract = clean_text(r.get("abstract"))
        num = (r.get("document_number") or "").strip()
        url = safe_url(https(r.get("html_url") or ""))
        if not title or not url:
            continue
        if not matcher.fr_is_food(title + " " + abstract):
            continue
        items.append({
            "id": "fr:" + (num or url),
            "source": "federal_register",
            "kind": "rule",
            "date": (r.get("publication_date") or "")[:10],
            "title": title,
            "url": url,
            "match_text": title + " " + abstract,
            "ref": num,
            "doc_type": clean_text(r.get("type")),
        })
    return items


# ---------------------------------------------------------------- merge

def merge(old_items: list[dict], new_by_source: dict, today: dt.date, matcher: Matcher) -> list[dict]:
    by_id = {}
    for it in old_items:
        by_id[it["id"]] = it
    for src, items in new_by_source.items():
        for it in items:
            prev = by_id.get(it["id"], {})
            it["first_seen"] = prev.get("first_seen") or today.isoformat()
            by_id[it["id"]] = it
    cutoff = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    out = []
    for it in by_id.values():
        d = it.get("date") or it.get("first_seen") or ""
        if d and d < cutoff:
            continue
        if it.get("source") == "federal_register" and not matcher.fr_is_food(it.get("match_text", "")):
            continue  # filter was tightened since this item was saved
        it["tags"] = matcher.tags(it.get("match_text", ""))
        out.append(it)
    out.sort(key=lambda x: (x.get("date") or x.get("first_seen") or "", x["id"]), reverse=True)
    return out


# ---------------------------------------------------------------- notes

def approved_notes(notes_cfg: dict) -> dict:
    out = {}
    for i, n in enumerate(notes_cfg.get("notes", []), 1):
        if "approved" in n and not isinstance(n["approved"], bool):
            raise SystemExit(f"scripts/news/notes.json note {i}: approved must be true or false without quotes")
        if n.get("approved") is True and n.get("match") and (n.get("ko") or n.get("en")):
            out[str(n["match"]).strip()] = n
    return out


def note_for(item: dict, notes: dict):
    keys = [item["id"].split(":", 1)[-1]]
    if item.get("source") != "openfda":  # weekly-list items all share one link
        keys.append(item.get("url", ""))
    ref = item.get("ref", "")
    if ref:
        keys += [p.strip() for p in ref.split("·")]
    for k in keys:
        if k and k in notes:
            return notes[k]
    return None


# ---------------------------------------------------------------- render

TEXT = {
    "ko": {
        "lang": "ko",
        "title": "식품 안전 소식 | 바른 푸드 컴플라이언스",
        "desc": "FDA 식품 리콜과 연방 관보의 식품 관련 공고를 매일 모읍니다. 김치, 떡, 면, 김처럼 한인 식품과 관련된 소식은 맨 위에 둡니다.",
        "h1": "식품 안전 소식",
        "lede": "FDA(미국 식품의약국) 식품 리콜과, 연방 관보(Federal Register)에 실린 FDA 식품 관련 공고를 매일 아침 자동으로 모읍니다. 한인 식품업체와 관련 있는 항목은 맨 위에 따로 두었습니다.",
        "auto_note": "자동으로 모은 항목은 영어 원문 제목과 원문 링크만 보여 드립니다. 자세한 내용은 원문에서 확인하세요.",
        "updated": "마지막으로 모은 때",
        "tz": "뉴욕 시간",
        "weekly": "이번 주 한 줄 해설",
        "related": "한인 식품 관련 소식",
        "related_sub": "김치, 면, 김·해조류, 떡, 장류, 버섯, 수산물 같은 낱말이 들어간 항목입니다.",
        "related_empty": "최근 {d}일 동안 이런 낱말이 들어간 항목이 없습니다.",
        "other": "그 밖의 FDA 식품 리콜",
        "other_empty": "최근 {d}일 동안 새 리콜이 없습니다.",
        "rules": "규정 변경과 공고 (연방 관보, FDA 식품 관련)",
        "rules_empty": "최근 {d}일 동안 식품 관련 공고가 없습니다.",
        "manual": "뉴욕주 식품 경보와 FDA 수입 경보",
        # 대표 확인: 예전 문구의 "매주 한 번" 약속을 남길지. 자동 게시를 켤 때 확인 주기를 정해 넣음 (docs/owner-check.md).
        "manual_sub": "이 두 곳은 자동으로 받아 올 수 없어서, 사람이 직접 확인하고 옮겨 적습니다.",
        "manual_empty": "아직 옮겨 적은 항목이 없습니다. 위 두 곳에서 직접 보실 수도 있습니다.",
        "manual_in_related": "옮겨 적은 항목은 위쪽 \"한인 식품 관련 소식\"에 있습니다.",
        "ny_link": "뉴욕주 농업시장부 식품 안전 경보",
        "ia_link": "FDA 수입 경보(Import Alert) 검색",
        "note_label": "한 줄 해설",
        "src": {"fda_recalls": "FDA 리콜 발표", "openfda": "FDA 주간 리콜 목록", "federal_register": "연방 관보", "ny": "뉴욕주 경보", "import_alert": "FDA 수입 경보"},
        "class": {"Class I": "1등급 리콜 (가장 심각)", "Class II": "2등급 리콜 (중간)", "Class III": "3등급 리콜 (가장 가벼움)"},
        "doc_type": {"Rule": "확정 규정", "Proposed Rule": "규정안", "Notice": "공고"},
        "search_hint": "원문 페이지의 Enforcement Report 검색에 이 번호를 넣으면 찾을 수 있습니다",
        "status_fail": "{s}: 이번에는 받아 오지 못해 지난번 자료를 보여 드립니다.",
        "open": "원문 보기",
        "more": "같은 회사, 같은 날짜 리콜이 {n}건 더 있습니다",
        "disclaimer": "이 화면은 미국 정부가 공개한 자료를 자동으로 모은 것이며, 법률 자문이 아닙니다. 바른 푸드 컴플라이언스는 FDA나 뉴욕주와 관계없는 민간 업체입니다.",
        "nav": [("../services/", "서비스"), ("../#process", "진행 방식"), ("../#about", "소개"), ("../contact/", "상담 신청")],
        "nav_label": "주요 메뉴",
        "brand_small_lang": "en",
        "nav_news": "소식",
        "foot_links": [("../privacy/", "개인정보 안내"), ("../ask/", "무료 고민 상담"), ("../qna/", "질문과 답변"), ("../self-check/", "온라인 자가진단")],
        "other_lang": ("../en/news/", "en", "EN"),
        "cta": ("../self-check/", "무료 자가진단"),
        "home": "../",
        "brand_mark": "바",
        "brand": "바른 푸드 컴플라이언스",
        "brand_small": "Bareun Food Compliance",
        "css": "../assets/",
        "canonical": "https://bareunfood.com/news/",
        "skip": "본문으로 건너뛰기",
    },
    "en": {
        "lang": "en",
        "title": "Food Safety News | Bareun Food Compliance",
        "desc": "FDA food recalls and food-related Federal Register notices, gathered daily, with items on kimchi, rice cakes, noodles, seaweed and other Korean foods at the top.",
        "h1": "Food safety news",
        "lede": "FDA (U.S. Food and Drug Administration) food recalls and FDA food notices in the Federal Register are gathered automatically every morning. Items that concern Korean food businesses are grouped at the top.",
        "auto_note": "Automatic items show only the original English title and a link to the source. Check the source for details.",
        "updated": "Last updated",
        "tz": "New York time",
        "weekly": "This week's notes",
        "related": "Related to Korean foods",
        "related_sub": "Items that mention kimchi, noodles, seaweed, rice cakes, fermented pastes and sauces, mushrooms, seafood and similar foods.",
        "related_empty": "No related items in the last {d} days.",
        "other": "Other FDA food recalls",
        "other_empty": "No new recalls in the last {d} days.",
        "rules": "Rules and notices (Federal Register, FDA food)",
        "rules_empty": "No food-related notices in the last {d} days.",
        "manual": "New York State food alerts and FDA Import Alerts",
        # Owner check: same as ko (whether to keep a "once a week" promise; see docs/owner-check.md).
        "manual_sub": "These two sources cannot be gathered automatically, so a person checks them and adds items by hand.",
        "manual_empty": "Nothing added yet. You can also check the two sources above yourself.",
        "manual_in_related": "Items added by hand appear above, under \"Related to Korean foods.\"",
        "ny_link": "NYS Department of Agriculture and Markets food safety alerts",
        "ia_link": "Search FDA Import Alerts",
        "note_label": "Note",
        "src": {"fda_recalls": "FDA recall notice", "openfda": "FDA weekly recall list", "federal_register": "Federal Register", "ny": "NY State alert", "import_alert": "FDA Import Alert"},
        "class": {"Class I": "Class I recall (most serious)", "Class II": "Class II recall (moderate)", "Class III": "Class III recall (least serious)"},
        "doc_type": {"Rule": "Final rule", "Proposed Rule": "Proposed rule", "Notice": "Notice"},
        "search_hint": "enter this number in the Enforcement Report search on the source page",
        "status_fail": "{s}: could not be fetched this time, so the previous data is shown.",
        "open": "Open source",
        "more": "{n} more {recalls} from the same company on this date",
        "disclaimer": "This page gathers public U.S. government information automatically and is not legal advice. Bareun Food Compliance is a private business with no connection to the FDA or New York State.",
        "nav": [("../services/", "Services"), ("../#process", "How it works"), ("../#about", "About"), ("../contact/", "Contact")],
        "nav_label": "Main",
        "brand_small_lang": "ko",
        "nav_news": "News",
        "foot_links": [("../privacy/", "Privacy Notice"), ("../ask/", "Free question by email"), ("../qna/", "Questions and answers"), ("../self-check/", "Online self-check")],
        "other_lang": ("../../news/", "ko", "한국어"),
        "cta": ("../contact/", "Free consultation"),
        "home": "../",
        "brand_mark": "B",
        "brand": "Bareun Food Compliance",
        "brand_small": "바른 푸드 컴플라이언스",
        "css": "../../assets/",
        "canonical": "https://bareunfood.com/en/news/",
        "skip": "Skip to content",
    },
}


def e(s) -> str:
    # Pages carry front matter, so Jekyll runs them through Liquid: braces in feed text must not reach it.
    return html.escape(str(s or ""), quote=True).replace("{", "&#123;").replace("}", "&#125;")


def render_item(it, t, labels, notes, lang):
    tags = it.get("tags", [])
    tag_html = "".join(
        f'<span class="tag">{e(labels[g][0] if lang == "ko" else labels[g][1])}</span>' for g in tags if g in labels
    )
    src = t["src"].get(it["source"], it["source"])
    ref = f' · <span class="ref">{e(it["ref"])}</span>' if it.get("ref") else ""
    if it.get("doc_type"):
        ref = " · " + e(t["doc_type"].get(it["doc_type"], it["doc_type"])) + ref
    if it.get("class"):
        ref += " · " + e(t["class"].get(it["class"], it["class"]))
    if it["source"] == "openfda" and it.get("ref"):
        ref += f' · <span class="hint">{e(t["search_hint"])}</span>'
    when = f'<time datetime="{e(it["date"])}">{e(it["date"])}</time> · ' if it.get("date") else ""
    note = note_for(it, notes)
    note_html = ""
    if note:
        txt = note.get("ko") if lang == "ko" else (note.get("en") or "")
        if txt:
            note_html = f'<p class="note"><strong>{e(t["note_label"])}</strong> {e(txt)}</p>'
    return (
        '<li class="news-item">'
        f'<div class="meta">{when}{e(src)}{ref}</div>'
        f'<a class="news-title" href="{e(it["url"])}" lang="en" rel="noopener">{e(it["title"])}</a>'
        + (f'<div class="meta">{e(t["more"].format(n=it["more"], recalls="recall" if it["more"] == 1 else "recalls"))}</div>' if it.get("more") else "")
        + (f'<div class="tags">{tag_html}</div>' if tag_html else "")
        + note_html
        + "</li>"
    )


def group_same_firm(items):
    """One recall often fills several rows of the weekly list, one per package size.

    Keep the first row for each firm, report date and recall class, and count the rest in "more".
    """
    out, seen = [], {}
    for it in items:
        key = (it["source"], it.get("date"), it.get("class"), it["firm"].lower()) if it.get("firm") else None
        if key in seen:
            seen[key]["more"] += 1
            continue
        it = dict(it, more=0)
        if key:
            seen[key] = it
        out.append(it)
    return out


def section(sec_id, heading, sub, items_html, empty_text):
    body = f'<ul class="news-list">{"".join(items_html)}</ul>' if items_html else f'<p class="empty">{e(empty_text)}</p>'
    sub_html = f"<p>{e(sub)}</p>" if sub else ""
    return (
        f'<section class="news-sec" id="{sec_id}" aria-labelledby="{sec_id}-title">'
        f'<div class="news-head"><h2 id="{sec_id}-title">{e(heading)}</h2>{sub_html}</div>{body}</section>'
    )


def render_page(lang, items, manual_items, notes, labels, status, built_at, today):
    t = TEXT[lang]

    def within(it, days):
        d = it.get("date") or it.get("first_seen") or ""
        return d >= (today - dt.timedelta(days=days)).isoformat()

    related = [it for it in items if it.get("tags") and it["kind"] == "recall" and within(it, SHOW_RELATED_DAYS)]
    manual_items = [m for m in manual_items if not m.get("date") or within(m, SHOW_RELATED_DAYS)]
    related += [m for m in manual_items if m.get("related")]
    related.sort(key=lambda x: x.get("date") or "", reverse=True)
    related = group_same_firm(related)
    other = [it for it in items if it["source"] == "fda_recalls" and not it.get("tags") and within(it, SHOW_OTHER_DAYS)][:SHOW_OTHER_MAX]
    rules = [it for it in items if it["kind"] == "rule" and within(it, SHOW_RULES_DAYS)][:SHOW_RULES_MAX]
    manual_rest = [m for m in manual_items if not m.get("related")]
    manual_empty = t["manual_in_related"] if manual_items else t["manual_empty"]

    # Weekly notes: approved notes of the most recent week that point to an item on the page.
    all_items = items + manual_items
    weekly = []
    weeks = sorted({n.get("week", "") for n in notes.values() if n.get("week")}, reverse=True)
    if weeks and weeks[0] >= (today - dt.timedelta(days=WEEKLY_NOTE_MAX_AGE_DAYS)).isoformat():
        latest = weeks[0]
        for it in all_items:
            n = note_for(it, notes)
            if n and n.get("week") == latest and (n.get("ko") if lang == "ko" else n.get("en")):
                weekly.append(it)

    r = lambda lst: [render_item(it, t, labels, notes, lang) for it in lst]

    status_lines = "".join(
        f'<p class="status">{e(t["status_fail"].format(s=t["src"].get(s, s)))}</p>' for s in status.get("failed", [])
    )

    nav = "".join(f'<a href="{e(h)}">{e(x)}</a>' for h, x in t["nav"])
    nav += f'<a href="./" aria-current="page">{e(t["nav_news"])}</a>'
    ol_href, ol_lang, ol_text = t["other_lang"]
    nav += f'<a class="lang" href="{e(ol_href)}" lang="{ol_lang}" hreflang="{ol_lang}">{e(ol_text)}</a>'
    nav += f'<a class="nav-cta" href="{e(t["cta"][0])}">{e(t["cta"][1])}</a>'
    foot_links = " · ".join(f'<a href="{e(h)}">{e(x)}</a>' for h, x in t["foot_links"])

    sections = []
    if weekly:
        sections.append(section("weekly", t["weekly"], "", r(weekly), ""))
    sections.append(section("related", t["related"], t["related_sub"], r(related), t["related_empty"].format(d=SHOW_RELATED_DAYS)))
    sections.append(section("rules", t["rules"], "", r(rules), t["rules_empty"].format(d=SHOW_RULES_DAYS)))
    sections.append(section("other", t["other"], "", r(other), t["other_empty"].format(d=SHOW_OTHER_DAYS)))
    manual_links = (
        f'<p class="manual-links"><a href="{e(NY_ALERTS_PAGE)}" rel="noopener">{e(t["ny_link"])}</a>'
        f' · <a href="{e(IMPORT_ALERTS_PAGE)}" rel="noopener">{e(t["ia_link"])}</a></p>'
    )
    man = section("manual", t["manual"], t["manual_sub"], r(manual_rest), manual_empty)
    sections.append(man.replace("</div>", "</div>" + manual_links, 1))

    # Canonical, hreflang and the other sharing tags come from _includes/head-meta.html.
    og_title = t["title"].rsplit(" | ", 1)[0]
    # sitemap: false and noindex: true while there is no daily news; remove both when daily posting is switched on.
    return f"""---
sitemap: false
noindex: true
---
<!DOCTYPE html>
<html lang="{t['lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(t['title'])}</title>
<meta name="description" content="{e(t['desc'])}">
<meta property="og:title" content="{e(og_title)}">
<meta property="og:description" content="{e(t['desc'])}">
{{% include head-common.html %}}
<link rel="stylesheet" href="{t['css']}news.css?v={{{{ site.time | date: '%s' }}}}">
</head>
<body>
<a class="skip" href="#main">{e(t['skip'])}</a>

{{% include header.html %}}

<main id="main">
  <section class="news-hero">
    <div class="wrap">
      <h1>{e(t['h1'])}</h1>
      <p class="lede">{e(t['lede'])}</p>
      <p class="auto-note">{e(t['auto_note'])}</p>
      <p class="updated">{e(t['updated'])}: <time datetime="{e(built_at)}">{e(built_at[:16].replace('T', ' '))} ({e(t['tz'])})</time></p>
      {status_lines}
    </div>
  </section>
  <div class="wrap news-body">
    {''.join(sections)}
  </div>
</main>

{{% include footer.html %}}
</body>
</html>
"""


# ---------------------------------------------------------------- main

def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--offline", action="store_true", help="do not fetch; rebuild pages from news/data.json")
    ap.add_argument("--fixtures", help="read source responses from this folder instead of the network")
    ap.add_argument("--today", help="override today's date (YYYY-MM-DD), for tests")
    ap.add_argument("--out", default=ROOT, help="output root (default: repository root)")
    args = ap.parse_args(argv)

    now = dt.datetime.now(NY_TZ)
    today = dt.date.fromisoformat(args.today) if args.today else now.date()
    built_at = now.replace(microsecond=0).isoformat() if not args.today else f"{today.isoformat()}T06:00:00-05:00"

    matcher = Matcher(load_config(os.path.join(HERE, "keywords.json")))
    notes = approved_notes(load_config(os.path.join(HERE, "notes.json")))
    manual_cfg = load_config(os.path.join(HERE, "manual.json"))
    manual_items = []
    for n, m in enumerate(manual_cfg.get("items", []), 1):
        for key in ("approved", "related"):
            if key in m and not isinstance(m[key], bool):
                raise SystemExit(f"scripts/news/manual.json item {n}: {key} must be true or false without quotes")
        if m.get("approved") is not True:
            continue
        problems = []
        if m.get("source") not in ("ny", "import_alert"):
            problems.append("source must be ny or import_alert")
        if not m.get("title"):
            problems.append("title is empty")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(m.get("date", ""))):
            problems.append("date must look like 2026-12-03")
        if not safe_url(m.get("url", "")):
            problems.append("url must start with https:// and be on fda.gov, ny.gov or federalregister.gov")
        if problems:
            raise SystemExit(f"scripts/news/manual.json item {n}: " + "; ".join(problems))
        manual_items.append({
            "id": "manual:" + m["url"], "source": m.get("source", "ny"), "kind": "manual",
            "date": m.get("date", ""), "title": m["title"], "url": m["url"], "ref": "",
            "related": bool(m.get("related")), "tags": matcher.tags(m["title"]),
        })

    data_path = os.path.join(args.out, "news", "data.json")
    old = load_json(data_path, {}).get("items", [])

    new_by_source = {}
    failed = []
    if not args.offline:
        jobs = [
            ("fda_recalls", lambda: parse_fda_rss(fetch(args, "fda_rss.xml", FDA_RSS_URL))),
            ("openfda", lambda: parse_openfda(fetch(args, "openfda.json", openfda_query_url(today)))),
            ("federal_register", lambda: parse_fr(fetch(args, "federal_register.json", fr_query_url(today)), matcher)),
        ]
        for name, job in jobs:
            try:
                new_by_source[name] = job()
                print(f"{name}: {len(new_by_source[name])} items", file=sys.stderr)
            except Exception as ex:  # one bad source must not stop the others
                failed.append(name)
                print(f"{name}: FAILED ({ex})", file=sys.stderr)
        if len(failed) == len(jobs):
            print("All sources failed; pages left unchanged.", file=sys.stderr)
            return 1

    items = merge(old, new_by_source, today, matcher)
    status = {"failed": failed}
    labels = matcher.labels()

    os.makedirs(os.path.join(args.out, "news"), exist_ok=True)
    os.makedirs(os.path.join(args.out, "en", "news"), exist_ok=True)
    with open(data_path, "w", encoding="utf-8") as f:
        json.dump({"built_at": built_at, "failed_sources": failed, "items": items}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    for lang, path in (("ko", os.path.join(args.out, "news", "index.html")), ("en", os.path.join(args.out, "en", "news", "index.html"))):
        with open(path, "w", encoding="utf-8") as f:
            f.write(render_page(lang, items, manual_items, notes, labels, status, built_at, today))
    n_rel = sum(1 for it in items if it.get("tags"))
    print(f"Wrote pages: {len(items)} items kept, {n_rel} related.", file=sys.stderr)
    return 0


def fetch(args, fixture_name: str, url: str) -> bytes:
    if args.fixtures:
        with open(os.path.join(args.fixtures, fixture_name), "rb") as f:
            return f.read()
    return http_get(url)


if __name__ == "__main__":
    sys.exit(main())
