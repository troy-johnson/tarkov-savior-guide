"""Build src/data/battlepass.json: BattlePass document pins per map, with the document type of each pin.

Source: szepiz/tarkov-quest-data api/firstparty/battlepass.json (CC0-1.0). The pins are Season 1 ("KORD BREACH")
positions, placed by hand and checked in game. A pin is a place where a document has been found, not a sure spawn.
Coordinates are game units in the tarkov.dev map space, the same as the story pins. `floor` is szepiz's floor
index (-1 when the map has no floors).

The script stops, and keeps the old JSON, when the parse looks broken: no documents, no pins, a pin without numeric
coordinates, or a map name that the app does not know. Types with no pins (Classified documents, which are bought in
the Expansion Hub) are kept in the type list with a count of 0.

Run from the repo root:  python3 -I scripts/build_battlepass.py
"""
import datetime
import json
import os
import sys
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
SOURCE = "https://szepiz.github.io/tarkov-quest-data/api/firstparty/battlepass.json"
OUT = "src/data/battlepass.json"
# Map names as the app uses them (src/data/field-data.json "maps").
KNOWN_MAPS = {"Ground Zero", "Customs", "Factory", "Interchange", "The Lab", "Lighthouse", "Reserve", "Shoreline",
              "Streets of Tarkov", "Terminal", "The Labyrinth", "Woods", "Icebreaker"}
# Short labels for the map chips and the legend. A new type gets its full name.
SHORT = {
    "Blueprints and technical documentation": "Blueprints",
    "Classified documents": "Classified",
    "Financial documents": "Financial",
    "Medical documents": "Medical",
    "PMC personnel files": "PMC files",
    "Project documentation": "Project",
    "Technical documentation": "Technical",
    "Test documentation": "Test",
    "User documentation": "User",
}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def parse(src):
    """The szepiz file to our shape. Raises ValueError when the parse looks broken."""
    docs = src.get("documents")
    if not isinstance(docs, list) or not docs:
        raise ValueError("no documents list")
    types, maps = [], {}
    for i, d in enumerate(docs):
        name = (d.get("name") or "").strip()
        if not name or not d.get("id"):
            raise ValueError(f"document {i} has no name or id")
        pins = d.get("pins") or {}
        count = 0
        for m, pts in sorted(pins.items()):
            if m not in KNOWN_MAPS:
                raise ValueError(f"unknown map {m!r} in {name}")
            for p in pts:
                x, z, floor = p.get("x"), p.get("z"), p.get("floor", -1)
                if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (x, z)):
                    raise ValueError(f"pin without coordinates in {name} on {m}")
                maps.setdefault(m, []).append({"t": len(types), "x": round(x, 2), "z": round(z, 2),
                                               "floor": floor if isinstance(floor, int) else -1})
                count += 1
        types.append({"id": d["id"], "name": name, "short": SHORT.get(name, name),
                      "maps": sorted(m for m, pts in pins.items() if pts), "pins": count})
    total = sum(len(v) for v in maps.values())
    if not total:
        raise ValueError("no pins")
    expected = (src.get("counts") or {}).get("pins")
    if isinstance(expected, int) and expected != total:
        raise ValueError(f"source says {expected} pins, parsed {total}")
    return {"types": types, "maps": dict(sorted(maps.items())), "pins": total}


def main():
    src = get_json(SOURCE)
    try:
        data = parse(src)
    except ValueError as e:
        print(f"build_battlepass: parse looks broken ({e}); kept the old {OUT}", file=sys.stderr)
        sys.exit(1)
    out = {
        "built_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "source": SOURCE,
        "source_generated": src.get("generatedAt"),
        "season": "Season 1: KORD BREACH",
        "license": src.get("license") or "CC0-1.0",
        "attribution": "BattlePass document pins: szepiz/tarkov-quest-data (CC0), Season 1 positions.",
        # Only the caveat that applies to our shape (we drop szepiz's `spots`).
        "caveats": [c for c in src.get("caveats") or [] if "spots" not in c and "floor" not in c],
        **data,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    per_map = ", ".join(f"{m} {len(v)}" for m, v in data["maps"].items())
    print(f"build_battlepass: {data['pins']} pins, {len(data['types'])} types ({per_map})")


if __name__ == "__main__":
    main()
