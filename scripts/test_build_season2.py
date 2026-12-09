"""Tests for scripts/build_season2.py (the wiki table parser). Offline: they use a small copy of the page layout.

Run from the repo root:  python3 -I scripts/test_build_season2.py
"""
import importlib.util
import pathlib
import sys
import unittest

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("build_season2", pathlib.Path(__file__).with_name("build_season2.py"))
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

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

    def test_check_reports_counts_and_point_changes(self):
        mods = b.parse_modifiers(PAGE)
        problems = b.check(mods)
        self.assertIn("global: 1 modifiers, expected 6", problems)
        self.assertIn("negative: missing Schizo", problems)
        mods[1]["points"] = -3
        self.assertIn("positive: Ref's Builders has -3 points, cross-check says -2", b.check(mods))

    def test_built_file_passes_the_check(self):
        import json
        data = json.loads(pathlib.Path(__file__).parent.parent.joinpath("src/data/season2.json").read_text())
        self.assertEqual(b.check(data["modifiers"]), [])


if __name__ == "__main__":
    unittest.main()
