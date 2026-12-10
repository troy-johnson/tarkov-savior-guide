"""Shared code for the szepiz/tarkov-quest-data first-party files (CC0-1.0), https://github.com/szepiz/tarkov-quest-data

Only `api/firstparty/*.json` is CC0. The README says the merged files (for example `api/maps.json`) carry their sources'
terms, so the builds take positions only from the first-party files:
- `api/firstparty/mapdata.json`: hand-placed corrections to tarkov.dev positions (quest objectives, callouts, extracts,
  transits), markers that szepiz found false in game ("hidden"), extra callouts, and interactables.
- `api/firstparty/story-marks.json`: story objective positions (IDs and coordinates only).
`mapdata/story.json` gives the objective wording, which comes from tarkov-data-overlay. The build uses it only to match
szepiz objective IDs to our step IDs. It does not copy the wording.

The files are read at a fixed commit (REV), so a build gives the same pins until someone moves REV on purpose. The
project was last pushed on 2026-08-26 (game 1.1.0). Positions from tarkov.dev can change after that date. A correction
only applies when the tarkov.dev point is still where szepiz saw it (within a tolerance); else the build skips it and
reports it as stale.

The functions here are pure, for scripts/test_szepiz.py.
"""
import re

REV = "26e334a29f68743eedce4bd175a6e608354afb59"
REV_DATE = "2026-08-26"
BASE = f"https://raw.githubusercontent.com/szepiz/tarkov-quest-data/{REV}/"
MAPDATA = BASE + "api/firstparty/mapdata.json"
STORY_MARKS = BASE + "api/firstparty/story-marks.json"
QUESTS = BASE + "api/firstparty/quests.json"
STORY_TEXT = BASE + "mapdata/story.json"

# Extract keys end in a faction number.
FACTIONS = {"0": "pmc", "1": "scav", "2": "shared"}


def rsplit_key(key, fields):
    """Split a szepiz key "<map>|<name>|<n1>|..." into `fields` parts. The map is the first part; the trailing numbers
    are split from the right, because "a label may itself contain '|'"."""
    m, rest = key.split("|", 1)
    return [m, *rest.rsplit("|", fields - 2)]


def nearest(points, x, z, tol):
    """Index of the point nearest to (x, z) within `tol` game units on both axes, or None."""
    best, dist = None, None
    for i, p in enumerate(points):
        dx, dz = abs(p["x"] - x), abs(p["z"] - z)
        if dx <= tol and dz <= tol and (dist is None or dx + dz < dist):
            best, dist = i, dx + dz
    return best


def objective_fixes(mapdata):
    """Objective ID -> {"move": [(map, x, z, new_x, new_z)], "hide": [(map, x, z)]}.

    Keys: corrections "<map>|<objectiveId>|<x>|<z>", hidden "api|<map>|<objectiveId>|<x>|<z>" (x and z rounded)."""
    out = {}
    for key, to in mapdata.get("corrections", {}).get("objectives", {}).items():
        m, oid, x, z = rsplit_key(key, 4)
        out.setdefault(oid, {"move": [], "hide": []})["move"].append((m, float(x), float(z), to["x"], to["z"]))
    for key in mapdata.get("hidden", {}):
        if key.startswith("api|"):
            m, oid, x, z = rsplit_key(key[4:], 4)
            out.setdefault(oid, {"move": [], "hide": []})["hide"].append((m, float(x), float(z)))
    return out


def fix_points(points, fix, tol=1.5):
    """Apply one objective's fixes to its points on one map ({"x", "z", ...}; `fix` entries name the map).

    Returns (points, moved, hidden, stale): a new list, and the fix entries that applied or found no point."""
    points = [dict(p) for p in points]
    moved, hidden, stale = [], [], []
    for entry in fix.get("move", []):
        m, x, z, nx, nz = entry
        i = nearest_on(points, m, x, z, tol)
        if i is None:
            stale.append(entry)
            continue
        points[i]["x"], points[i]["z"] = nx, nz
        moved.append(entry)
    drop = set()
    for entry in fix.get("hide", []):
        m, x, z = entry
        i = nearest_on(points, m, x, z, tol, skip=drop)
        if i is None:
            stale.append(entry)
            continue
        drop.add(i)
        hidden.append(entry)
    return [p for i, p in enumerate(points) if i not in drop], moved, hidden, stale


def nearest_on(points, m, x, z, tol, skip=()):
    """Like nearest(), but only points on map `m` and not in `skip`. Returns the index in `points`."""
    idx = [i for i, p in enumerate(points) if p["map"] == m and i not in skip]
    j = nearest([points[i] for i in idx], x, z, tol)
    return None if j is None else idx[j]


def fix_labels(labels, map_name, mapdata, tol=2.0):
    """tarkov.dev callouts of one map with szepiz corrections and hidden labels applied.

    Keys: corrections "<map>|<text>|<x>|<z>", hidden "label|<map>|<text>|<x>|<z>". Returns (labels, moved, hidden, stale)."""
    labels = [dict(l) for l in labels]
    moved = hidden = stale = 0
    for key, to in mapdata.get("corrections", {}).get("labels", {}).items():
        m, text, x, z = rsplit_key(key, 4)
        if m != map_name:
            continue
        cands = [i for i, l in enumerate(labels) if l["text"] == text]
        j = nearest([labels[i] for i in cands], float(x), float(z), tol)
        if j is None:
            stale += 1
            continue
        labels[cands[j]]["x"], labels[cands[j]]["z"] = to["x"], to["z"]
        moved += 1
    drop = set()
    for key in mapdata.get("hidden", {}):
        if not key.startswith("label|"):
            continue
        m, text, x, z = rsplit_key(key[6:], 4)
        if m != map_name:
            continue
        cands = [i for i, l in enumerate(labels) if l["text"] == text and i not in drop]
        j = nearest([labels[i] for i in cands], float(x), float(z), tol)
        if j is None:
            stale += 1
            continue
        drop.add(cands[j])
        hidden += 1
    return [l for i, l in enumerate(labels) if i not in drop], moved, hidden, stale


def fix_extracts(extracts, map_name, mapdata):
    """Extracts of one map ({"name", "faction", "x", "z", ...}) with szepiz corrections and hidden extracts applied.

    Keys: corrections "<map>|<name>|<faction 0/1/2>", hidden "ex|<map>|<name>|<faction>". The key has no position,
    so a correction applies to every extract with that name and faction. Returns (extracts, moved, hidden, stale)."""
    extracts = [dict(e) for e in extracts]
    moved = stale = 0
    for key, to in mapdata.get("corrections", {}).get("extracts", {}).items():
        m, name, faction = rsplit_key(key, 3)
        if m != map_name:
            continue
        hits = [e for e in extracts if e.get("name") == name and e.get("faction") == FACTIONS.get(faction)]
        for e in hits:
            e["x"], e["z"] = to["x"], to["z"]
        moved += bool(hits)
        stale += not hits
    hide = set()
    for key in mapdata.get("hidden", {}):
        if key.startswith("ex|"):
            m, name, faction = rsplit_key(key[3:], 3)
            if m == map_name:
                hide.add((name, FACTIONS.get(faction)))
    kept = [e for e in extracts if (e.get("name"), e.get("faction")) not in hide]
    present = {(e.get("name"), e.get("faction")) for e in extracts}
    return kept, moved, len(extracts) - len(kept), stale + len(hide - present)


def fix_transits(transits, map_name, mapdata, tol=5.0):
    """Transits of one map ({"name": "Transit to <map>", "x", "z", ...}) with szepiz corrections applied.

    Keys: "<map>|<destination>|<x>|<z>". Returns (transits, moved, stale)."""
    transits = [dict(t) for t in transits]
    moved = stale = 0
    for key, to in mapdata.get("corrections", {}).get("transits", {}).items():
        m, dest, x, z = rsplit_key(key, 4)
        if m != map_name:
            continue
        cands = [i for i, t in enumerate(transits) if (t.get("name") or "").endswith(dest)]
        j = nearest([transits[i] for i in cands], float(x), float(z), tol)
        if j is None:
            stale += 1
            continue
        transits[cands[j]]["x"], transits[cands[j]]["z"] = to["x"], to["z"]
        moved += 1
    return transits, moved, stale


def mark_pins(mark):
    """Pins of one story mark: a marker gives its point, an area gives the centre (mean) of its outline."""
    pins = []
    for g in mark.get("points", []):
        pts = g.get("pts") or []
        if not pts:
            continue
        x = sum(p["x"] for p in pts) / len(pts)
        z = sum(p["z"] for p in pts) / len(pts)
        pins.append({"map": g["map"], "floor": g.get("floor"), "x": round(x, 2), "z": round(z, 2)})
    return pins


def match_story(chapters, steps, ratio, manual=None, threshold=0.8):
    """Match szepiz story objectives to our steps. Returns (step ID -> [objective IDs], objective ID -> how).

    `chapters`: [{"id", "objectives": [{"id", "type", "description", "indent"?}]}] (szepiz order).
    `steps`: {chapter ID: [{"id", "title"}]}. `ratio(a, b)`: title similarity, 0 to 1.
    `manual`: objective ID -> step ID (or a list of step IDs), checked by hand; it wins over the rules.
    Rules, per chapter:
    1. Title: the objective and the step are each other's best match, with a ratio of `threshold` or more.
    2. Parent: an indented objective with no title match joins the step of the objective above it with less indent.
    "how" is "manual", "title", "parent", or missing (no match)."""
    manual = {k: [v] if isinstance(v, str) else list(v) for k, v in (manual or {}).items()}
    step_ids = {s["id"] for ss in steps.values() for s in ss}
    found, how = {}, {}

    def add(step, oid, kind):
        found.setdefault(step, [])
        if oid not in found[step]:
            found[step].append(oid)
        how[oid] = kind

    for c in chapters:
        objs = [o for o in c.get("objectives", []) if o.get("type") != "section"]
        ss = steps.get(c["id"], [])
        r = {(o["id"], s["id"]): ratio(s["title"], o["description"]) for o in objs for s in ss}
        best_o = {o["id"]: max((r[(o["id"], s["id"])] for s in ss), default=0) for o in objs}
        best_s = {s["id"]: max((r[(o["id"], s["id"])] for o in objs), default=0) for s in ss}
        step_of = {}
        for o in objs:
            if o["id"] in manual:
                continue
            for s in ss:
                v = r[(o["id"], s["id"])]
                if v >= threshold and v >= best_o[o["id"]] - 1e-9 and v >= best_s[s["id"]] - 1e-9:
                    step_of.setdefault(o["id"], []).append(s["id"])
        for i, o in enumerate(objs):
            if o["id"] in manual:
                for s in manual[o["id"]]:
                    if s in step_ids:
                        add(s, o["id"], "manual")
                continue
            if o["id"] in step_of:
                for s in step_of[o["id"]]:
                    add(s, o["id"], "title")
                continue
            indent = o.get("indent") or 0
            if indent:
                parent = next((p for p in reversed(objs[:i]) if (p.get("indent") or 0) < indent), None)
                if parent:
                    target = manual[parent["id"]] if parent["id"] in manual else step_of.get(parent["id"], [])
                    for s in target:
                        if s in step_ids:
                            add(s, o["id"], "parent")
    return found, how


def dedupe_pins(pins, tol=1.0):
    """Drop a pin that is within `tol` units of an earlier pin on the same map and floor."""
    out = []
    for p in pins:
        if not any(q["map"] == p["map"] and q.get("floor") == p.get("floor") and abs(q["x"] - p["x"]) <= tol and abs(q["z"] - p["z"]) <= tol for q in out):
            out.append(p)
    return out


def step_maps(step_map):
    """Map names in a step's map text ("Customs, Woods, or Reserve" -> {"Customs", "Woods", "Reserve"})."""
    return {m.strip() for m in re.split(r",\s*(?:or\s+)?|\s+or\s+", step_map or "") if m.strip()}
