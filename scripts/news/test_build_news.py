"""Offline tests: python3 -m unittest discover -s scripts/news"""
import datetime as dt
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_news as bn  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "fixtures")


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.out = tempfile.mkdtemp()
        self.rc = bn.main(["--fixtures", FIX, "--today", "2026-12-05", "--out", self.out])
        with open(os.path.join(self.out, "news", "data.json"), encoding="utf-8") as f:
            self.data = json.load(f)
        self.by_id = {i["id"]: i for i in self.data["items"]}

    def test_runs(self):
        self.assertEqual(self.rc, 0)
        self.assertTrue(os.path.exists(os.path.join(self.out, "en", "news", "index.html")))

    def test_related_flags(self):
        enoki = self.by_id["fda:https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/sample-enoki"]
        self.assertIn("mushroom", enoki["tags"])
        self.assertIn("kimchi", self.by_id["openfda:H-0300-2027"]["tags"])

    def test_undeclared_allergen_alone_is_not_related(self):
        crackers = self.by_id["fda:https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/sample-crackers"]
        self.assertEqual(crackers["tags"], [])
        self.assertEqual(self.by_id["openfda:H-0301-2027"]["tags"], [])  # garlic/fish sauce only in ingredients

    def test_federal_register_food_filter(self):
        fr = [i for i in self.data["items"] if i["source"] == "federal_register"]
        self.assertEqual([(i["doc_type"], i["ref"]) for i in fr], [("Rule", "2026-20001")])  # drug, advisory, debarment and bad link dropped

    def test_allergen_lists_and_excluded_phrases(self):
        base = "fda:https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/"
        self.assertEqual(self.by_id[base + "sample-cookies"]["tags"], [])
        self.assertEqual(self.by_id[base + "sample-gummies"]["tags"], [])
        self.assertIn("kimchi", self.by_id[base + "sample-mandu"]["tags"])
        self.assertIn("dumpling", self.by_id[base + "sample-mandu"]["tags"])

    def test_matcher_edge_cases(self):
        m = bn.Matcher(bn.load_config(os.path.join(HERE, "keywords.json")))
        self.assertEqual(m.tags("Caesar Dressing with Undeclared Fish (Anchovy)"), [])
        self.assertIn("sauces", m.tags("Product contains anchovy sauce"))
        self.assertIn("sauces", m.tags("Undeclared fish sauce in noodle soup"))
        self.assertEqual(m.tags("Oyster Crackers"), [])

    def test_braces_never_reach_liquid(self):
        # Pages are built by Jekyll, so feed text must not carry Liquid tags.
        out = bn.e("Recall {% include x %} {{ site.time }}")
        self.assertNotIn("{", out)
        self.assertNotIn("}", out)
        self.assertIn("&#123;", out)

    def test_safe_url(self):
        self.assertEqual(bn.safe_url("https://evil.com\\.fda.gov/x"), "")
        self.assertEqual(bn.safe_url("javascript:alert(1)"), "")
        self.assertEqual(bn.safe_url("https://fda.gov.evil.com/x"), "")
        self.assertTrue(bn.safe_url("https://www.fda.gov/safety/x"))
        self.assertTrue(bn.safe_url("https://agriculture.ny.gov/food-safety-alerts"))

    def test_korean_labels(self):
        with open(os.path.join(self.out, "news", "index.html"), encoding="utf-8") as f:
            page = f.read()
        self.assertIn("규정 · <span", page.replace("</span>", "</span>"))
        self.assertIn("2등급 리콜 (중간)", page)
        self.assertNotIn(" · Rule · ", page)

    def test_link_note_does_not_spread_to_weekly_list(self):
        notes = bn.approved_notes({"notes": [{"match": bn.ENFORCEMENT_REPORTS_PAGE, "week": "2026-11-30", "ko": "x", "approved": True}]})
        self.assertIsNone(bn.note_for(self.by_id["openfda:H-0300-2027"], notes))

    def test_bad_manual_item_stops(self):
        import shutil
        d = tempfile.mkdtemp()
        for n in ("keywords.json", "notes.json"):
            shutil.copy(os.path.join(HERE, n), d)
        with open(os.path.join(d, "manual.json"), "w") as f:
            json.dump({"items": [{"source": "ny", "date": "12/03/2026", "title": "T", "url": "https://agriculture.ny.gov/a", "approved": True}]}, f)
        old = bn.HERE
        bn.HERE = d
        try:
            with self.assertRaises(SystemExit):
                bn.main(["--fixtures", FIX, "--today", "2026-12-05", "--out", self.out])
        finally:
            bn.HERE = old
            shutil.rmtree(d)

    def test_rss_date_in_new_york_time(self):
        # 23:30 GMT on Dec 1 is still Dec 1 in New York; 03:00 GMT would be the day before.
        base = "fda:https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/"
        self.assertEqual(self.by_id[base + "sample-gummies"]["date"], "2026-12-01")

    def test_broken_config_stops(self):
        import shutil
        d = tempfile.mkdtemp()
        bad = os.path.join(d, "notes.json")
        with open(bad, "w") as f:
            f.write('{"notes": [ {"match": "x" ')
        with self.assertRaises(SystemExit):
            bn.load_config(bad)
        shutil.rmtree(d)

    def test_links_are_https(self):
        for i in self.data["items"]:
            self.assertTrue(i["url"].startswith("https://"), i["url"])

    def test_common_vegetables_are_not_korean_food(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(bn.__file__)), "keywords.json"), encoding="utf-8") as f:
            m = bn.Matcher(json.load(f))
        self.assertEqual(m.tags("Organic Baby Snack Bars Apple, Sweet Potato & Spinach"), [])
        self.assertIn("kimchi", m.tags("Radish Kimchi"))

    def test_same_firm_same_day_is_one_row(self):
        row = {"source": "openfda", "date": "2026-12-02", "firm": "A Co"}
        out = bn.group_same_firm([row, dict(row), dict(row, firm="B Co"), dict(row, date="2026-12-01"), {"source": "ny", "date": "2026-12-02"}])
        self.assertEqual([i["more"] for i in out], [1, 0, 0, 0])

    def test_related_section_first(self):
        with open(os.path.join(self.out, "news", "index.html"), encoding="utf-8") as f:
            page = f.read()
        self.assertLess(page.index('id="related"'), page.index('id="other"'))
        for banned in ("인증 보장", "FDA 승인", "$"):
            self.assertNotIn(banned, page)

    def test_failed_source_keeps_cache(self):
        fx = tempfile.mkdtemp()
        for n in os.listdir(FIX):
            with open(os.path.join(FIX, n), "rb") as a, open(os.path.join(fx, n), "wb") as b:
                b.write(a.read())
        with open(os.path.join(fx, "openfda.json"), "w") as f:
            f.write("not json")
        rc = bn.main(["--fixtures", fx, "--today", "2026-12-06", "--out", self.out])
        self.assertEqual(rc, 0)
        with open(os.path.join(self.out, "news", "data.json"), encoding="utf-8") as f:
            data = json.load(f)
        self.assertIn("openfda:H-0300-2027", {i["id"] for i in data["items"]})
        self.assertEqual(data["failed_sources"], ["openfda"])

    def test_approved_note_only(self):
        notes = bn.approved_notes({"notes": [
            {"match": "H-0300-2027", "week": "2026-11-30", "ko": "이 김치를 받는 가게는 재고 확인", "approved": True},
            {"match": "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/sample-enoki", "week": "2026-11-30", "ko": "초안", "approved": False},
        ]})
        m = bn.Matcher(bn.load_config(os.path.join(HERE, "keywords.json")))
        page = bn.render_page("ko", self.data["items"], [], notes, m.labels(), {"failed": []},
                              "2026-12-05T06:00:00-05:00", dt.date(2026, 12, 5))
        self.assertIn("이 김치를 받는 가게는 재고 확인", page)
        self.assertIn('id="weekly"', page)
        self.assertNotIn("초안", page)


if __name__ == "__main__":
    unittest.main()
