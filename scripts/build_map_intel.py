"""Build src/data/map-intel.json: floor layers, callout labels, bosses, extracts, transits, and PMC spawns per map.

Sources (fetched at build time):
- https://json.tarkov.dev/{regular,pve}/maps and maps_en: bosses (spawn chances, zones, positions), extracts,
  transits, spawns. tarkov.dev data (same data eftboss.com shows).
- tarkov.dev src/data/maps.json (MIT): floor layers with building outlines and height ranges, callout labels.
- szepiz/tarkov-quest-data mapdata (CC0): extra hand-placed labels with floors.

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
                entry["pmcSpawns"] = [{"x": r1(s["position"]["x"]), "y": r1(s["position"]["y"]), "z": r1(s["position"]["z"]), "zone": pretty_zone(s.get("zoneName"))}
                                      for s in gm.get("spawns", []) if "player" in s.get("categories", []) and ("pmc" in s.get("sides", []) or "all" in s.get("sides", []))]
        out[name] = entry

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
