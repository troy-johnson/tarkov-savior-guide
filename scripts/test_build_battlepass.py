"""Tests for scripts/build_battlepass.py (the szepiz parser). Offline: they use a small copy of the source layout.

Run from the repo root:  python3 -I scripts/test_build_battlepass.py
"""
import copy
import importlib.util
import json
import pathlib
import sys
import unittest

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("build_battlepass", pathlib.Path(__file__).with_name("build_battlepass.py"))
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

BUILT = pathlib.Path(__file__).parent.parent / "src/data/battlepass.json"

SOURCE = {
    "counts": {"documents": 3, "pins": 4, "maps": 3},
    "documents": [
        {"id": "a1", "name": "Financial documents", "spots": {},
         "pins": {"Customs": [{"x": 1.234, "z": -5, "floor": 1, "spot": None}, {"x": 2, "z": 3, "floor": -1, "spot": None}],
                  "Interchange": [{"x": 0, "z": 0, "floor": 0, "spot": None}]}},
        {"id": "a2", "name": "Classified documents", "spots": {}},
        {"id": "a3", "name": "New papers", "pins": {"Woods": [{"x": 9, "z": 9}]}},
    ],
}


class Parse(unittest.TestCase):
    def test_pins_per_map_with_type(self):
        d = b.parse(SOURCE)
        self.assertEqual(d["pins"], 4)
        self.assertEqual(list(d["maps"]), ["Customs", "Interchange", "Woods"])
        self.assertEqual(d["maps"]["Customs"][0], {"t": 0, "x": 1.23, "z": -5, "floor": 1})
        self.assertEqual(d["maps"]["Woods"][0], {"t": 2, "x": 9, "z": 9, "floor": -1})

    def test_types_keep_order_short_names_and_zero_counts(self):
        types = b.parse(SOURCE)["types"]
        self.assertEqual([t["short"] for t in types], ["Financial", "Classified", "New papers"])
        self.assertEqual([t["pins"] for t in types], [3, 0, 1])
        self.assertEqual(types[0]["maps"], ["Customs", "Interchange"])
        self.assertEqual(types[1]["maps"], [])

    def test_broken_input_raises(self):
        for broken in ({}, {"documents": []}, {"documents": [{"id": "x", "name": "X"}]}):
            with self.assertRaises(ValueError):
                b.parse(broken)
        bad = copy.deepcopy(SOURCE)
        bad["documents"][0]["pins"]["Nowhere"] = [{"x": 1, "z": 1}]
        with self.assertRaises(ValueError):
            b.parse(bad)
        bad = copy.deepcopy(SOURCE)
        bad["documents"][0]["pins"]["Customs"][0]["x"] = None
        with self.assertRaises(ValueError):
            b.parse(bad)
        bad = copy.deepcopy(SOURCE)
        bad["counts"]["pins"] = 99
        with self.assertRaises(ValueError):
            b.parse(bad)


class Built(unittest.TestCase):
    def test_built_file_matches_its_counts(self):
        d = json.loads(BUILT.read_text(encoding="utf-8"))
        self.assertEqual(d["pins"], sum(len(v) for v in d["maps"].values()))
        self.assertEqual(d["pins"], sum(t["pins"] for t in d["types"]))
        for pins in d["maps"].values():
            for p in pins:
                self.assertTrue(0 <= p["t"] < len(d["types"]))


if __name__ == "__main__":
    unittest.main()
