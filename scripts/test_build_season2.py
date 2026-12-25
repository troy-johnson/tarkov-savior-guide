"""Tests for scripts/build_season2.py (the wiki table parser). Offline: they use a small copy of the page layout.

Run from the repo root:  python3 -I scripts/test_build_season2.py
"""
import importlib.util
import json
import pathlib
import sys
import unittest

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("build_season2", pathlib.Path(__file__).with_name("build_season2.py"))
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

BUILT = pathlib.Path(__file__).parent.parent / "src/data/season2.json"

PAGE = """==Seasonal Modifiers==
====Global Modifiers====
{| class="wikitable sortable"
|-
! Icon
! Name
! Effect
|-
|[[File:Untar Control Modifier icon.png|60x60px]]
|Untar Control
|UN troops appear<br/>UN troops control areas
|}

====Personal Positive Modifiers====
{| class="wikitable sortable"
|-
! Icon
! Name
! Effect
! Points
! Notes
|-
|[[File:Reps Builders Modifier icon.png|60x60px]]
|Reps Builders
|Build Hideout zones with GP coins and Liga Medals
|<font color="red">-2</font>
|
|-
|[[File:Street Tax Modifier icon.png|60x60px]]
|Street Tax
|Once per week, some Scavs pay you
|<font color="red">-2</font>
|Every week, [[Fence]] sends 150,000 [[Roubles]].
|}

====Personal Negative Modifiers====
{| class="wikitable sortable"
|-
! Icon
! Name
! Effect
! Points
! Notes
|-
|[[File:Allergic Modifier icon.png|60x60px]]
|Allergic
|Become allergic to 4 random items
|<font color="green">+2</font>
|
* Random effects:
** [[File:Pain.png|46px|Pain]] for 30 seconds
|}

==BattlePass==
"""


def page_from(mods):
    """A wiki page in the same layout as the real one, made from a modifier list."""
    heads = {"global": "Global Modifiers", "positive": "Personal Positive Modifiers", "negative": "Personal Negative Modifiers"}
    out = ["==Seasonal Modifiers=="]
    for kind, head in heads.items():
        out += [f"===={head}====", '{| class="wikitable sortable"', "|-", "! Icon", "! Name", "! Effect"] + ([] if kind == "global" else ["! Points", "! Notes"])
        for m in mods:
            if m["kind"] != kind:
                continue
            out += ["|-", "|[[File:x.png|60x60px]]", "|" + m["name"], "|" + m["effect"].replace("\n", "<br/>")]
            if kind != "global":
                out += [f'|<font color="red">{m["points"]:+d}</font>', "|" + m["note"].replace("\n", " ")]
        out.append("|}")
    return "\n".join(out) + "\n==BattlePass==\n"


class ParseTest(unittest.TestCase):
    def test_rows_kinds_points_and_text(self):
        mods = b.parse_modifiers(PAGE)
        self.assertEqual([(m["id"], m["kind"], m["points"]) for m in mods],
                         [("untar-control", "global", 0), ("refs-builders", "positive", -2), ("street-tax", "positive", -2), ("allergic", "negative", 2)])
        self.assertEqual(mods[0]["name"], "UNTAR Control")
        self.assertEqual(mods[0]["effect"], "UN troops appear\nUN troops control areas")
        self.assertEqual(mods[1]["effect"], "Build Hideout zones with GP coins and Lega Medals")
        self.assertEqual(mods[2]["note"], "Every week, Fence sends 150,000 Roubles.")
        self.assertEqual(mods[3]["note"], "Random effects:\nPain for 30 seconds")

    def test_wiki_errors_are_set_to_the_official_sheet(self):
        self.assertEqual(b.plain("Consuming canned fish grants the Health Regeneration (+1) effect for 500 seconds"),
                         "Consuming canned fish grants the Health Regeneration (+1) effect for 600 seconds")
        self.assertEqual(b.plain("The three items are determined on character creation"), "The four items are determined on character creation")

    def test_check_reports_a_broken_parse(self):
        mods = b.parse_modifiers(PAGE)
        self.assertIn("global: 1 modifiers, expected 6", b.check(mods))
        mods[3]["effect"] = ""
        mods[1]["points"] = 2
        problems = b.check(mods)
        self.assertIn("negative: Allergic has no effect text", problems)
        self.assertIn("positive: Ref's Builders has 2 points, wrong sign for its table", problems)

    def test_changed_values_are_differences_not_problems(self):
        data = json.loads(BUILT.read_text())
        mods = [dict(m) for m in data["modifiers"]]
        mods[[m["name"] for m in mods].index("Sprinter")]["points"] = -5
        mods[[m["name"] for m in mods].index("Schizo")]["name"] = "Schizo II"
        self.assertEqual(b.check(mods), [])
        self.assertEqual(b.differences(mods), [
            "positive: Sprinter has -5 points, cross-check says -4",
            "negative: Schizo is not on the wiki page",
            "negative: Schizo II is new (not in the cross-check list)",
        ])

    def test_main_writes_changed_values_and_keeps_the_old_file_when_broken(self):
        import contextlib, io, tempfile
        mods = [dict(m) for m in json.loads(BUILT.read_text())["modifiers"]]
        for m in mods:
            if m["id"] == "sprinter":
                m["points"] = -5
        page = page_from(mods)
        with tempfile.TemporaryDirectory() as d:
            out = pathlib.Path(d, "season2.json")
            b.OUT = str(out)
            b.get_json = lambda url: {"parse": {"wikitext": {"*": page}}}
            log = io.StringIO()
            with contextlib.redirect_stdout(log):
                b.main()
            self.assertIn("::warning::", log.getvalue())
            self.assertIn("Sprinter has -5 points", log.getvalue())
            sprinter = [m for m in json.loads(out.read_text())["modifiers"] if m["id"] == "sprinter"][0]
            self.assertEqual(sprinter["points"], -5)
            before = out.read_text()
            b.get_json = lambda url: {"parse": {"wikitext": {"*": PAGE}}}
            with self.assertRaises(SystemExit):
                b.main()
            self.assertEqual(out.read_text(), before)

    def test_built_file_passes_the_check(self):
        data = json.loads(BUILT.read_text())
        self.assertEqual(b.check(data["modifiers"]), [])


if __name__ == "__main__":
    unittest.main()
