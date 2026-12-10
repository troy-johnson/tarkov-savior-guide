"""Tests for scripts/szepiz.py (szepiz position fixes and story pin matching). Offline: small made-up inputs.

Run from the repo root:  python3 -I scripts/test_szepiz.py
"""
import difflib
import importlib.util
import pathlib
import sys
import unittest

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("szepiz", pathlib.Path(__file__).with_name("szepiz.py"))
sz = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sz)

ratio = lambda a, b: difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio()

MAPDATA = {
    "corrections": {
        "objectives": {"Factory|obj1|20|47": {"x": 25.0, "z": 50.0}, "Factory|obj1|90|90": {"x": 0.0, "z": 0.0}},
        "labels": {"Factory|Pit|-1|16": {"x": -3.0, "z": 18.0}, "Factory|A|B|5|5": {"x": 6.0, "z": 6.0}},
        "extracts": {"Factory|Gate 3|0": {"x": 58.3, "z": 64.1}},
        "transits": {"Factory|Customs|19|-48": {"x": 17.6, "z": -49.0}},
    },
    "hidden": {
        "api|Factory|obj1|-51|14": True,
        "label|Factory|Hole|20|42": True,
        "ex|Interchange|Hole in the Fence|0": True,
    },
}


class FixPoints(unittest.TestCase):
    def test_objective_fixes_parse_keys(self):
        f = sz.objective_fixes(MAPDATA)["obj1"]
        self.assertEqual(f["move"], [("Factory", 20.0, 47.0, 25.0, 50.0), ("Factory", 90.0, 90.0, 0.0, 0.0)])
        self.assertEqual(f["hide"], [("Factory", -51.0, 14.0)])

    def test_moves_hides_and_reports_stale(self):
        pts = [{"map": "Factory", "x": 20.4, "y": 1, "z": 46.8}, {"map": "Factory", "x": -50.7, "y": 1, "z": 14.2},
               {"map": "Factory", "x": 5, "y": 1, "z": 5}]
        out, moved, hidden, stale = sz.fix_points(pts, sz.objective_fixes(MAPDATA)["obj1"])
        self.assertEqual([(p["x"], p["z"]) for p in out], [(25.0, 50.0), (5, 5)])
        self.assertEqual(out[0]["y"], 1)
        self.assertEqual((len(moved), len(hidden), len(stale)), (1, 1, 1))
        self.assertEqual(pts[0]["x"], 20.4, "the input list is not changed")

    def test_only_the_named_map(self):
        pts = [{"map": "Night", "x": 20, "y": 0, "z": 47}]
        out, moved, _, stale = sz.fix_points(pts, {"move": [("Factory", 20.0, 47.0, 1.0, 1.0)]})
        self.assertEqual((out[0]["x"], len(moved), len(stale)), (20, 0, 1))

    def test_nearest_point_only(self):
        pts = [{"map": "F", "x": 10.9, "y": 0, "z": 10}, {"map": "F", "x": 10.1, "y": 0, "z": 10}]
        out, *_ = sz.fix_points(pts, {"hide": [("F", 10.0, 10.0)]})
        self.assertEqual([p["x"] for p in out], [10.9])


class FixMapIntel(unittest.TestCase):
    def test_labels(self):
        labels = [{"text": "Pit", "x": -1.2, "z": 16.3}, {"text": "Hole", "x": 20.5, "z": 41.6}, {"text": "A|B", "x": 5, "z": 5},
                  {"text": "Pit", "x": 80, "z": 80}]
        out, moved, hidden, stale = sz.fix_labels(labels, "Factory", MAPDATA)
        self.assertEqual([(l["text"], l["x"], l["z"]) for l in out], [("Pit", -3.0, 18.0), ("A|B", 6.0, 6.0), ("Pit", 80, 80)])
        self.assertEqual((moved, hidden, stale), (2, 1, 0))

    def test_label_moved_by_source_is_stale(self):
        # Pit is too far from where szepiz saw it; "A|B" and the hidden "Hole" are not there at all.
        _, moved, _, stale = sz.fix_labels([{"text": "Pit", "x": 10, "z": 16}], "Factory", MAPDATA)
        self.assertEqual((moved, stale), (0, 3))

    def test_extracts_by_name_and_faction(self):
        ex = [{"name": "Gate 3", "faction": "pmc", "x": 58.4, "z": 63.3}, {"name": "Gate 3", "faction": "scav", "x": 58.7, "z": 60.9}]
        out, moved, hidden, stale = sz.fix_extracts(ex, "Factory", MAPDATA)
        self.assertEqual([(e["faction"], e["x"]) for e in out], [("pmc", 58.3), ("scav", 58.7)])
        self.assertEqual((moved, hidden, stale), (1, 0, 0))
        ic = [{"name": "Hole in the Fence", "faction": "pmc", "x": 0, "z": 0}, {"name": "Saferoom Exfil", "faction": "pmc", "x": 1, "z": 1}]
        out, _, hidden, _ = sz.fix_extracts(ic, "Interchange", MAPDATA)
        self.assertEqual(([e["name"] for e in out], hidden), (["Saferoom Exfil"], 1))

    def test_transits(self):
        tr = [{"name": "Transit to Customs", "x": 17.3, "z": -49.6}, {"name": "Transit to Woods", "x": 24.4, "z": 60.2}]
        out, moved, stale = sz.fix_transits(tr, "Factory", MAPDATA)
        self.assertEqual(([(t["x"], t["z"]) for t in out], moved, stale), ([(17.6, -49.0), (24.4, 60.2)], 1, 0))


class StoryPins(unittest.TestCase):
    CHAPTERS = [{"id": "c", "objectives": [
        {"id": "o1", "type": "main", "description": "Locate the Gnezdo outpost"},
        {"id": "s", "type": "section", "description": "If you kept the case"},
        {"id": "o2", "type": "main", "description": "Hand over the transcript to Prapor"},
        {"id": "o3", "type": "main", "description": "Find the pilots' transcript", "indent": 1},
        {"id": "o4", "type": "optional", "description": "Investigate the cultist circle on Shoreline"},
        {"id": "o5", "type": "optional", "description": "Investigate the cultist circle on Reserve"},
        {"id": "o6", "type": "main", "description": "Board the hovercraft"},
    ]}]
    STEPS = {"c": [
        {"id": "gnezdo", "title": "Locate the Gnezdo outpost"},
        {"id": "transcript", "title": "Hand over the transcript to Prapor"},
        {"id": "reserve", "title": "(Optional) Investigate the cultist circle on Reserve"},
        {"id": "board", "title": "Board the icebreaker"},
    ]}

    def test_rules(self):
        found, how = sz.match_story(self.CHAPTERS, self.STEPS, ratio, {"o6": "board"})
        self.assertEqual(found["gnezdo"], ["o1"])
        self.assertEqual(found["transcript"], ["o2", "o3"])
        self.assertEqual(how["o3"], "parent")
        # The Shoreline circle is close to the Reserve step, but the Reserve objective is closer: no match.
        self.assertEqual(found["reserve"], ["o5"])
        self.assertNotIn("o4", how)
        self.assertEqual((found["board"], how["o6"]), (["o6"], "manual"))
        self.assertNotIn("s", how)

    def test_manual_list_and_unknown_step(self):
        found, how = sz.match_story(self.CHAPTERS, self.STEPS, ratio, {"o1": ["gnezdo", "board"], "o4": "nope"})
        self.assertEqual((found["gnezdo"], found["board"]), (["o1"], ["o1"]))
        self.assertNotIn("o4", how)

    def test_mark_pins_marker_and_area(self):
        mark = {"points": [{"map": "Woods", "floor": -1, "kind": "pin", "pts": [{"x": 1, "z": 2}]},
                           {"map": "Woods", "floor": 0, "kind": "area", "pts": [{"x": 0, "z": 0}, {"x": 4, "z": 0}, {"x": 4, "z": 2}, {"x": 0, "z": 2}]},
                           {"map": "Woods", "floor": 0, "pts": []}]}
        self.assertEqual(sz.mark_pins(mark), [{"map": "Woods", "floor": -1, "x": 1, "z": 2}, {"map": "Woods", "floor": 0, "x": 2, "z": 1}])

    def test_dedupe_and_step_maps(self):
        pins = [{"map": "A", "floor": -1, "x": 0, "z": 0}, {"map": "A", "floor": -1, "x": 0.5, "z": 0.2}, {"map": "B", "floor": -1, "x": 0, "z": 0}]
        self.assertEqual(len(sz.dedupe_pins(pins)), 2)
        self.assertEqual(sz.step_maps("Customs, Woods, Reserve, or Lighthouse"), {"Customs", "Woods", "Reserve", "Lighthouse"})
        self.assertEqual(sz.step_maps("Ground Zero, Lighthouse, or The Lab"), {"Ground Zero", "Lighthouse", "The Lab"})
        self.assertEqual(sz.step_maps(""), set())


if __name__ == "__main__":
    unittest.main()
