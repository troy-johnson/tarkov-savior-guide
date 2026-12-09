"""Build src/data/map-intel.json: floor layers, callout labels, bosses, extracts, transits, and PMC spawns per map.

Sources (fetched at build time):
- https://json.tarkov.dev/{regular,pve}/maps and maps_en: bosses (spawn chances, zones, positions), extracts,
  transits, spawns. tarkov.dev data (same data eftboss.com shows).
- tarkov.dev src/data/maps.json (MIT): floor layers with building outlines and height ranges, callout labels.
- szepiz/tarkov-quest-data mapdata (CC0): extra hand-placed labels with floors.

Hazards (minefields, sniper zones, traps), artillery zones, and BTR stops also come from json.tarkov.dev maps.
Event versions of a map (for example Infected Factory or The Lab (Dark)) are stored as "variants" of the base map,
with their own boss and enemy list. The data does not say which event is live in the game now.

It also writes src/data/map-loot.json, which the app loads only when a loot or key layer is on: locked doors and
trunks with their key (and the trader quests that list that key), and loot containers by type. Key names come from
regular/items_en, quest names from regular/tasks and tasks_en.

Run from the repo root:  python3 -I scripts/build_map_intel.py
"""
import json
import re
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
TDEV_MAPS = "https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json"
SZEPIZ_MAPS = "https://raw.githubusercontent.com/szepiz/tarkov-quest-data/main/api/maps.json"
JSON_API = "https://json.tarkov.dev"
# Other versions of a map: game normalizedName -> (base map name in the app, kind).
# "permanent": always in the game (Night Factory, Ground Zero for level 21+).
# "event": only during an event (checked on the wiki 2026-12-08: Infected maps were Halloween 2026, The Lab (Dark) was
# the Blackout event of July 2026). The app shows an event version only while a current wiki event names it.
VARIANTS = {
    "night-factory": ("Factory", "permanent"), "ground-zero-21": ("Ground Zero", "permanent"),
    "infected-factory": ("Factory", "event"), "infected-lab": ("The Lab", "event"), "the-lab-dark": ("The Lab", "event"),
}
# Our map name -> (tarkov.dev interactive map key, game normalizedName)
MAPS = {
    "Ground Zero": ("ground-zero", "ground-zero"), "Customs": ("customs", "customs"), "Factory": ("factory", "factory"),
    "Interchange": ("interchange", "interchange"), "The Lab": ("the-lab", "the-lab"), "Lighthouse": ("lighthouse", "lighthouse"),
    "Reserve": ("reserve", "reserve"), "Shoreline": ("shoreline", "shoreline"), "Streets of Tarkov": ("streets-of-tarkov", "streets-of-tarkov"),
    "Terminal": ("terminal", "terminal"), "The Labyrinth": ("the-labyrinth", "the-labyrinth"), "Woods": ("woods", "woods"),
    "Icebreaker": ("icebreaker", "icebreaker"),
}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def pretty_zone(name):
    n = re.sub(r"^(Zone|BotZone)", "", name or "")
    n = re.sub(r"(?<=[a-z])(?=[A-Z])|_", " ", n).strip()
    return n or name


def r1(v):
    return round(v, 1)


def outline(points):
    return [[r1(p["x"]), r1(p["z"])] for p in points or []]


def boss_summary(gm, t):
    """One row per boss or enemy name: spawn chance range and how many spawn groups."""
    rows = {}
    for b in gm.get("bosses", []):
        name = t(b["mob"])
        c = b.get("spawnChance") or 0
        r = rows.setdefault(name, {"name": name, "isBoss": b["mob"].startswith("boss"), "lo": c, "hi": c, "groups": 0})
        r["lo"], r["hi"], r["groups"] = min(r["lo"], c), max(r["hi"], c), r["groups"] + 1
    return sorted(rows.values(), key=lambda r: (-r["hi"], -r["groups"], r["name"]))


def main():
    tdev = get_json(TDEV_MAPS)
    szepiz = get_json(SZEPIZ_MAPS)
    game = {mode: get_json(f"{JSON_API}/{mode}/maps")["data"] for mode in ("regular", "pve")}
    en = get_json(f"{JSON_API}/regular/maps_en")["data"]
    t = lambda key: en.get(key) or en.get(f"{key} Name") or key

    out = {}
    for name, (key, norm) in MAPS.items():
        entry = {"layers": [], "labels": [], "bosses": {}, "extracts": [], "transits": [], "pmcSpawns": []}
        tm = next((m for g in tdev for m in g["maps"] if m.get("key") == key and m.get("projection") == "interactive"), None)
        if tm:
            entry["groundLayer"] = tm.get("svgLayer")
            for layer in tm.get("layers", []):
                extents = []
                for ext in layer.get("extents", []):
                    bounds = [{"x1": b[0][0], "z1": b[0][1], "x2": b[1][0], "z2": b[1][1], "name": b[2] if len(b) > 2 else ""}
                              for b in ext.get("bounds", [])]
                    extents.append({"height": ext.get("height"), "bounds": bounds})
                entry["layers"].append({"name": layer["name"], "svgLayer": layer.get("svgLayer"), "tilePath": layer.get("tilePath"), "extents": extents})
            for lab in tm.get("labels", []):
                pos = lab.get("position") or [0, 0]
                entry["labels"].append({"x": pos[0], "z": pos[1], "text": lab["text"], "size": lab.get("size"), "rotation": lab.get("rotation"), "src": "tarkov.dev"})
        for lab in szepiz.get("additions", {}).get("labels", []):
            if lab.get("map") == name:
                entry["labels"].append({"x": lab["x"], "z": lab["z"], "text": lab["text"], "floor": lab.get("floor"), "src": "szepiz"})

        for mode, data in game.items():
            gm = next((m for m in data["maps"].values() if m["normalizedName"] == norm), None)
            if not gm:
                continue
            bosses = []
            for b in gm.get("bosses", []):
                locs = [{"name": pretty_zone(l.get("name")), "chance": l.get("chance"),
                         "positions": [{"x": r1(p["x"]), "y": r1(p["y"]), "z": r1(p["z"])} for p in l.get("positions", [])[:8]]}
                        for l in b.get("spawnLocations", [])]
                escorts = sum(max((a.get("count", 0) for a in e.get("amount", [])), default=0) for e in b.get("escorts", []))
                bosses.append({"mob": b["mob"], "name": t(b["mob"]), "isBoss": b["mob"].startswith("boss"), "chance": b.get("spawnChance"),
                               "locations": locs, "maxEscorts": escorts, "trigger": b.get("spawnTrigger")})
            entry["bosses"][mode] = sorted(bosses, key=lambda b: (-b["isBoss"], -(b["chance"] or 0)))
            if mode == "regular":
                entry["extracts"] = [{"name": t(x["name"]), "faction": x.get("faction"), "x": r1(x["position"]["x"]), "y": r1(x["position"]["y"]), "z": r1(x["position"]["z"])}
                                     for x in gm.get("extracts", []) if x.get("position")]
                entry["transits"] = [{"name": t(x.get("description", "")), "x": r1(x["position"]["x"]), "y": r1(x["position"]["y"]), "z": r1(x["position"]["z"])}
                                     for x in gm.get("transits", []) if x.get("position")]
                entry["hazards"] = [{"type": h["hazardType"], "outline": outline(h.get("outline")), "x": r1(h["position"]["x"]), "z": r1(h["position"]["z"])}
                                    for h in gm.get("hazards") or [] if h.get("position")]
                entry["artillery"] = [outline(z.get("outline")) for z in (gm.get("artillery") or {}).get("zones", []) if z.get("outline")]
                entry["btrStops"] = [{"name": t(b.get("name", "")), "x": r1(b["x"]), "z": r1(b["z"])} for b in gm.get("btrStops") or []]
                entry["pmcSpawns"] = [{"x": r1(s["position"]["x"]), "y": r1(s["position"]["y"]), "z": r1(s["position"]["z"]), "zone": pretty_zone(s.get("zoneName"))}
                                      for s in gm.get("spawns", []) if "player" in s.get("categories", []) and ("pmc" in s.get("sides", []) or "all" in s.get("sides", []))]
        out[name] = entry

    # Event and level versions: their boss and enemy lists, per mode, on the base map.
    for norm, (base, kind) in VARIANTS.items():
        for mode, data in game.items():
            gm = next((m for m in data["maps"].values() if m["normalizedName"] == norm), None)
            if not gm or base not in out:
                continue
            variants = out[base].setdefault("variants", [])
            v = next((x for x in variants if x["key"] == norm), None)
            if not v:
                v = {"key": norm, "name": en.get(gm["name"]) or en.get(f"{gm['id']} Name") or norm, "kind": kind, "bosses": {}}
                variants.append(v)
            v["bosses"][mode] = boss_summary(gm, t)

    # Locks and loot containers (map-loot.json).
    items_en = get_json(f"{JSON_API}/regular/items_en")["data"]
    tasks = get_json(f"{JSON_API}/regular/tasks")["data"]["tasks"]
    tasks_en = get_json(f"{JSON_API}/regular/tasks_en")["data"]
    quests_for_key = {}
    for task in tasks.values():
        for k in task.get("neededKeys") or []:
            for key in k.get("keys") or []:
                quests_for_key.setdefault(key, set()).add(tasks_en.get(task["name"]) or task.get("normalizedName"))
    loot = {}
    for name, (key, norm) in MAPS.items():
        gm = next((m for m in game["regular"]["maps"].values() if m["normalizedName"] == norm), None)
        if not gm:
            continue
        locks = []
        for lk in gm.get("locks") or []:
            p = lk.get("position")
            if not p or not lk.get("key"):
                continue
            locks.append({"key": items_en.get(f"{lk['key']} Name") or lk["key"], "type": lk.get("lockType"), "power": bool(lk.get("needsPower")),
                          "x": r1(p["x"]), "y": r1(p["y"]), "z": r1(p["z"]), "quests": sorted(quests_for_key.get(lk["key"], []))})
        containers = {}
        for c in gm.get("lootContainers") or []:
            p = c.get("position")
            if p:
                containers.setdefault(en.get(f"{c['lootContainer']} Name") or "Container", []).append([r1(p["x"]), r1(p["y"]), r1(p["z"])])
        loot[name] = {"locks": locks, "containers": containers}
    with open("src/data/map-loot.json", "w", encoding="utf-8") as f:
        json.dump({"built_at": time.strftime("%Y-%m-%d"), "attribution": "Locks, keys, and loot containers: tarkov.dev (json.tarkov.dev).", "maps": loot},
                  f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")

    intel = {
        "built_at": time.strftime("%Y-%m-%d"),
        "attribution": "Bosses, extracts, transits, and spawns: tarkov.dev (json.tarkov.dev). Floors and callouts: tarkov.dev maps (MIT) and szepiz/tarkov-quest-data (CC0).",
        "maps": out,
    }
    json.dump(intel, open("src/data/map-intel.json", "w"), separators=(",", ":"), ensure_ascii=False)
    for name, e in out.items():
        print(f"{name:18} layers {len(e['layers'])} labels {len(e['labels']):3} bosses pvp {len(e['bosses'].get('regular', [])):2} pve {len(e['bosses'].get('pve', [])):2} extracts {len(e['extracts']):2} transits {len(e['transits'])} pmc spawns {len(e['pmcSpawns'])}")


if __name__ == "__main__":
    main()
