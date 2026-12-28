"""Build src/data/map-intel.json: floor layers, callout labels, bosses, extracts, transits, and PMC spawns per map.

Sources (fetched at build time):
- https://json.tarkov.dev/{regular,pve}/maps and maps_en: bosses (spawn chances, zones, positions), extracts,
  transits, spawns. tarkov.dev data (same data eftboss.com shows).
- tarkov.dev src/data/maps.json (MIT): floor layers with building outlines and height ranges, callout labels.
- szepiz/tarkov-quest-data api/firstparty/mapdata.json (CC0, at a fixed commit, scripts/szepiz.py): extra hand-placed
  labels with floors, corrected positions for callouts, extracts, and transits, and callouts and extracts that szepiz
  found false in game (removed).

Hazards (minefields, sniper zones, traps), artillery zones, and BTR stops also come from json.tarkov.dev maps.
Event versions of a map (for example Infected Factory or The Lab (Dark)) are stored as "variants" of the base map,
with their own boss and enemy list. The data does not say which event is live in the game now.

It also writes src/data/map-loot.json, which the app loads only when a loot or key layer is on: locked doors and
trunks with their key (and the trader quests that list that key), and loot containers by type. Key names come from
regular/items_en, quest names from regular/tasks and tasks_en.

It also writes src/data/location-ids.json: game location ids (nameId, for example bigmap, factory4_night,
Sandbox_high) and normalizedNames, lower case, to our map names. The site uses it for the Exfil tray app's
"live-raid" records, which hold the raw id from the game log.

Extract needs (cash, flares, keys, items, conditions) come from the tarkov.dev extract `transferItem` and from the
Requirements column of each map's Extractions table on the Escape from Tarkov Wiki (CC BY-NC-SA). Each need has
`bring` (items and fees) and `conditions` (short phrases: no armor vest, co-op with a player Scav, pull a lever).
Key notes come from the "Behind the Lock" section of each key's wiki page, or else from "Lock Location" or "Notes"
(field `note`). Both go only into the built files; the app shows the source.

Run from the repo root:  python3 -I scripts/build_map_intel.py
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import szepiz  # noqa: E402

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
TDEV_MAPS = "https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json"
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
    "End of the Line": ("end-of-the-line", "end-of-the-line"),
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


WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
MONEY = {"5449016a4bdc2d6f028b456f": "roubles", "5696686a4bdc2da3298b456a": "dollars", "569668774bdc2da2298b4568": "euros"}
# Wiki links in a Requirements cell that are not items to bring.
NOT_ITEMS = {"scav", "pmc", "armor vest", "backpacks", "roubles", "euros", "dollars", "scav karma", "scavs", "scav body"}
FLARE = "Green signal flare (RSP-30 or 26x75mm)"


def wiki_pages(titles):
    """Title -> wikitext, following redirects, 50 titles per request."""
    out, titles = {}, sorted(set(titles))
    for i in range(0, len(titles), 50):
        q = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "format": "json",
                                    "redirects": 1, "titles": "|".join(titles[i:i + 50])})
        r = get_json(f"{WIKI_API}?{q}")["query"]
        back = {n["to"]: n["from"] for n in r.get("normalized", [])}
        red = {x["to"]: x["from"] for x in r.get("redirects", [])}
        for page in r["pages"].values():
            if "revisions" in page:
                asked = red.get(page["title"], page["title"])
                out[back.get(asked, asked)] = page["revisions"][0]["slots"]["main"]["*"]
        time.sleep(1)
    return out


def wiki_plain(text):
    text = re.sub(r"\[\[[a-zA-Z-]{2,12}:[^\]]*\]\]", " ", text) if "[[Category" in text or re.search(r"\[\[[a-z]{2}:", text) else text
    text = re.sub(r"\[\[File:[^\]]*\]\]", " ", text)
    text = re.sub(r"<gallery.*?</gallery>", " ", text, flags=re.S)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\{\{[^{}]*\}\}", " ", text)
    text = re.sub(r"<br\s*/?>", "; ", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"'{2,}", "", text)
    text = re.sub(r"^\s*[*#]+\s*", "", text, flags=re.M)
    text = re.sub(r"\s*\n\s*", "; ", text)
    return re.sub(r"(;\s*)+", "; ", re.sub(r"[ \t]+", " ", text)).strip(" ;")


def wiki_links(text):
    links = re.findall(r"\[\[File:[^\]]*?\|link=([^|\]]+)", text)
    links += [m for m in re.findall(r"\[\[(?!File:)([^|\]]+)", text)]
    seen, out = set(), []
    for l in links:
        l = l.strip()
        if l.lower() not in NOT_ITEMS and l.lower() not in seen:
            seen.add(l.lower()); out.append(l)
    return out


def extract_conditions(raw):
    """Short phrases for what you must do or must not carry to use an extract (not the items to bring)."""
    if re.search(r"\[\[Scav\]\]\s*\+\s*PMC", raw):
        return ["Co-op with a player Scav"]
    out = []
    flare = re.search(r"green flares?", raw, re.I)
    if flare:
        out.append("Fire a green flare into the sky in the flare zone" if "into the sky" in raw else "Fire a green flare to open it")
    if m := re.search(r"Maximum of (\d+) players", raw):
        out.append(f"Up to {m.group(1)} players")
    if re.search(r"brought in the \[\[Secure container Alpha-1", raw):
        out.append("If you brought in the Alpha-1 evidence container, carry it out")
    if re.search(r"boat seats depend", raw, re.I):
        out.append("Boat seats depend on the number of players in the raid")
    if flare:
        return out
    # The other lines of the cell, one condition each. Item lines and fee lines are left out (they are in `bring`).
    items = {l.lower() for l in wiki_links(raw)}
    raw = re.sub(r"\[\[File:[^\]]*\]\]", "", raw)
    parts = [p.strip(" .;") for p in re.split(r"<br\s*/?>|\n", raw)]
    lines, carry = [], ""
    for p in parts:
        p = re.sub(r"^\d+\.\s*", "", wiki_plain(p)).strip(" .;")
        if carry:
            p, carry = f"{carry} {p}", ""
        if re.search(r"\b(the|in|a|of|with|at)$", p):
            carry = p
            continue
        lines.append(p)
    for p in lines:
        low = p.lower()
        if (not p or p in ("+", "-") or low in items or "per player" in low or low.startswith(("maximum of", "the available boat", "players who brought"))
                or "used to open the door" in low or re.match(r"^\d+( to \d+)? seats", low)):
            continue
        p = re.sub(r"^No (.+?) equipped$", r"No \1", p)
        p = re.sub(r"^Activate (the )?lever", "Pull the lever", p)
        p = re.sub(r"^Turn on power with a lever", "Pull the power lever", p)
        p = re.sub(r"^Only available (\d+) min after raid start", r"Opens \1 min after raid start", p)
        p = re.sub(r"^Swipe .*keycard at revealed keycard panel", "Swipe the keycard at the panel that opens", p)
        p = re.sub(r"^Flush urinal", "Flush the urinal", p)
        p = p[0].upper() + p[1:]
        if p not in out:
            out.append(p if len(p) <= 90 else p[:87].rsplit(" ", 1)[0] + " …")
    return out


# Extracts that the wiki names differently from tarkov.dev (and the game).
WIKI_EXTRACT_NAMES = {"Povodyr's pass": "Povodyr's Path"}


def wiki_extracts(page):
    """Rows of the Extractions table: name, faction, requirement text, linked items."""
    i = page.find("==Extraction")
    if i < 0:
        return []
    tab = page[i:page.find("|}", i)]
    head = [h.strip() for h in re.findall(r"^!([^\n]*)$", tab[:tab.find("|-")], re.M)]
    rows = []
    for row in tab.split("\n|-")[1:]:
        cells = [c.strip() for c in re.split(r"\n[!|]", "\n" + row.strip())[1:]]
        if len(cells) < len(head) - 1:
            continue
        cell = dict(zip(head, cells))
        name = wiki_plain(re.sub(r"^.*?\|", "", cell.get("Name", ""))) if "text-align" in cell.get("Name", "") else wiki_plain(cell.get("Name", ""))
        if "not work" in name:
            continue
        name = re.sub(r"\s*Note:.*$", "", name).strip()
        rows.append({"name": WIKI_EXTRACT_NAMES.get(name, name), "faction": wiki_plain(cell.get("Faction", "All")) or "All",
                     "raw": cell.get("Requirements", "").lstrip("| ")})
    return rows


def norm_extract(n):
    return re.sub(r"\s*\((co-?op|flare)\)", "", n.lower()).strip()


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


def location_ids(game):
    """Game location ids (log "nameId", for example factory4_night or Sandbox_high) and tarkov.dev normalizedNames,
    lower case, to our map names. The Exfil tray app sends the raw id from the game log; the site maps it."""
    by_norm = {norm: name for name, (_, norm) in MAPS.items()}
    ids, skipped = {}, set()
    for data in game.values():
        for m in data["maps"].values():
            norm = m.get("normalizedName") or ""
            base = by_norm.get(norm) or VARIANTS.get(norm, (None,))[0]
            if not base:
                # Other versions with the base map's name in front, for example ground-zero-tutorial.
                base = next((by_norm[n] for n in sorted(by_norm, key=len, reverse=True) if norm.startswith(n + "-")), None)
            if not base:
                skipped.add(f"{m.get('nameId')} ({norm})")
                continue
            for key in (m.get("nameId"), norm):
                if key:
                    ids[key.lower()] = base
    if skipped:
        print("location ids without a map in the app:", ", ".join(sorted(skipped)))
    return dict(sorted(ids.items()))


def write_location_ids(game):
    ids = location_ids(game)
    with open("src/data/location-ids.json", "w", encoding="utf-8") as f:
        json.dump({"built_at": time.strftime("%Y-%m-%d"), "source": "json.tarkov.dev regular/maps and pve/maps (nameId, normalizedName)", "ids": ids},
                  f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"location ids: {len(ids)}")


def main():
    tdev = get_json(TDEV_MAPS)
    mapdata = get_json(szepiz.MAPDATA)
    fixed = {"labels": [0, 0, 0], "extracts": [0, 0, 0], "transits": [0, 0]}
    game = {mode: get_json(f"{JSON_API}/{mode}/maps")["data"] for mode in ("regular", "pve")}
    write_location_ids(game)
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
        entry["labels"], *n = szepiz.fix_labels(entry["labels"], name, mapdata)
        fixed["labels"] = [a + b for a, b in zip(fixed["labels"], n)]
        for lab in mapdata.get("added", {}).get("labels", []):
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
                bosses.append({"mob": b["mob"], "name": t(b["mob"]).replace("bossPovadyr", "Povodyr"), "isBoss": b["mob"].startswith("boss"), "chance": b.get("spawnChance"),
                               "locations": locs, "maxEscorts": escorts, "trigger": b.get("spawnTrigger")})
            entry["bosses"][mode] = sorted(bosses, key=lambda b: (-b["isBoss"], -(b["chance"] or 0)))
            if mode == "regular":
                entry["extracts"] = [{"name": t(x["name"]), "faction": x.get("faction"), "x": r1(x["position"]["x"]), "y": r1(x["position"]["y"]), "z": r1(x["position"]["z"])}
                                     for x in gm.get("extracts", []) if x.get("position")]
                entry["transits"] = [{"name": t(x.get("description", "")), "x": r1(x["position"]["x"]), "y": r1(x["position"]["y"]), "z": r1(x["position"]["z"])}
                                     for x in gm.get("transits", []) if x.get("position")]
                entry["extracts"], *n = szepiz.fix_extracts(entry["extracts"], name, mapdata)
                fixed["extracts"] = [a + b for a, b in zip(fixed["extracts"], n)]
                entry["transits"], *n = szepiz.fix_transits(entry["transits"], name, mapdata)
                fixed["transits"] = [a + b for a, b in zip(fixed["transits"], n)]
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

    items_en = get_json(f"{JSON_API}/regular/items_en")["data"]
    item_name = lambda i: items_en.get(f"{i} Name") or i
    # Extract needs per map (map-intel.json): what a PMC must bring or do to use each extract.
    wiki = wiki_pages(MAPS.keys())
    # Wiki link names to item names, for keys (the wiki writes "Object 11SR keycard" for "Object #11SR keycard").
    by_plain = {re.sub(r"[^a-z0-9]", "", v.lower()): v for k, v in items_en.items() if k.endswith(" Name")}
    key_item = lambda n: by_plain.get(re.sub(r"[^a-z0-9]", "", n.lower()), n)
    extract_keys = {}
    for name, (key, norm) in MAPS.items():
        gm = next((m for m in game["regular"]["maps"].values() if m["normalizedName"] == norm), None)
        cost = {}
        for x in (gm or {}).get("extracts", []):
            ti = x.get("transferItem")
            if ti and ti.get("item"):
                cost[norm_extract(t(x["name"]))] = f"{ti['count']:,} {MONEY[ti['item']]}" if ti["item"] in MONEY else item_name(ti["item"])
        needs = []
        for row in wiki_extracts(wiki.get(name, "")):
            if row["faction"].lower() == "scav":
                continue
            raw = row["raw"]
            conditions = extract_conditions(raw)
            # An item that you only carry out if you brought it in is a condition, not an item to bring.
            carry_out = {l.lower() for l in re.findall(r"brought in the \[\[([^|\]]+)", raw)}
            bring = [key_item(l) for l in wiki_links(raw) if not re.search(r"flare|signal cartridge", l, re.I) and l.lower() not in carry_out]
            text = wiki_plain(raw)
            if re.search(r"green flares?", raw, re.I):
                bring.append(FLARE)
                text = "Fire a green flare into the sky in the flare zone" if "into the sky" in raw else text
            c = cost.pop(norm_extract(row["name"]), None)
            fee = re.search(r"\[\[File:([\d,]+) (Roubles|Euros|Dollars)[^\]]*\]\]\s*per player", raw)
            if "per player" in raw and FLARE not in bring:
                # Car (V-Ex) extract: a fee paid at the car. tarkov.dev has no fee for some cars (Lighthouse). The wiki
                # shows the same 5,000-rouble icon on every car, so it is not a real amount: say the amount is not known.
                known = bool(c)
                c = c or "Cash for the car fee (amount not known)"
                text = f"Car extract: pay at the car. {'Fee from tarkov.dev.' if known else 'tarkov.dev has no fee for this car: check it in game.'} The fee changes with Scav karma"
            elif "per player" in raw and fee and not c:
                c = f"{int(fee.group(1).replace(',', '')):,} {fee.group(2).lower()}"
            if c and c not in bring:
                bring.insert(0, c)
            if "+ PMC" in text:
                text = "Co-op: needs a player Scav and a PMC together"
            if text in ("-", ""):
                continue
            needs.append({"extract": row["name"], "bring": bring, "conditions": conditions, "text": text[:200]})
            for b in bring:
                if re.search(r"\bkey(card)?\b", b, re.I):
                    extract_keys.setdefault(name, {}).setdefault(b, []).append(row["name"])
        for ex, c in cost.items():
            needs.append({"extract": ex.title(), "bring": [c], "conditions": [], "text": ""})
        out[name]["extractNeeds"] = needs

    # Locks and loot containers (map-loot.json).
    tasks = get_json(f"{JSON_API}/regular/tasks")["data"]["tasks"]
    tasks_en = get_json(f"{JSON_API}/regular/tasks_en")["data"]
    quests_for_key, map_keys = {}, {}
    map_name = {m["id"]: n for n, (_, norm) in MAPS.items() for m in game["regular"]["maps"].values() if m["normalizedName"] == norm}
    for task in tasks.values():
        for k in task.get("neededKeys") or []:
            for key in k.get("keys") or []:
                quests_for_key.setdefault(key, set()).add(tasks_en.get(task["name"]) or task.get("normalizedName"))
                if map_name.get(k.get("map")):
                    map_keys.setdefault(map_name[k["map"]], set()).add(item_name(key))
    # Key notes: what is behind each lock (wiki).
    all_keys = {item_name(lk["key"]) for m in game["regular"]["maps"].values() for lk in m.get("locks") or [] if lk.get("key")}
    all_keys |= {k for ks in map_keys.values() for k in ks} | {k for ks in extract_keys.values() for k in ks}
    # The wiki has no "#" in page titles: ask for "Object 11SR keycard", not "Object #11SR keycard".
    key_pages = {k: v for k, v in wiki_pages({k.replace("#", "") for k in all_keys}).items()}
    key_pages.update({k: key_pages.get(k.replace("#", ""), "") for k in all_keys})
    LOOT_WORDS = re.compile(r"loot|container|box|safe|jacket|cache|crate|weapon|valuable|stash|drawer|\bpc\b|case|duffle|cabinet|"
                            r"locker|toolbox|spawn|rare|bag|register|shelf|cash|keycard|money|intelligence|item", re.I)
    def section(page, title):
        m = re.search(rf"==\s*{title}\s*==(.*?)(\n==[^=]|\Z)", page, re.S)
        text = wiki_plain(m.group(1)).replace("Navbox keys", "").replace("Navbox items", "").strip(" ;") if m else ""
        text = re.sub(r"={2,}\s*([^=]+?)\s*={2,};?", r"\1:", text)
        text = re.sub(r"\.;\s*", ". ", re.sub(r":;\s*", ": ", text))
        return text if len(text) <= 220 else text[:217].rsplit(" ", 1)[0] + " …"
    def key_note(k):
        page = key_pages.get(k, "")
        behind = section(page, r"Behind the [Ll]ock")
        # Some key pages have no "Behind the Lock" section: then use "Lock Location", or else "Notes".
        lock = "" if behind else section(page, r"Lock [Ll]ocation")
        notes = "" if behind or (lock and lock.lower() not in ("none", "none.")) else section(page, "Notes")
        note = f"Lock: {lock}" if lock and lock.lower() not in ("none", "none.") else f"Notes: {notes}" if notes else ""
        return behind, bool(behind) and bool(LOOT_WORDS.search(behind)) and not re.fullmatch(r".*extraction\.?", behind, re.I), note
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
        keys = {}
        names = {l["key"] for l in locks} | map_keys.get(name, set()) | set(extract_keys.get(name, {}))
        for k in sorted(names):
            behind, has_loot, note = key_note(k)
            info = {"behind": behind} if behind else {"note": note} if note else {}
            if has_loot:
                info["loot"] = True
            if extract_keys.get(name, {}).get(k):
                info["extract"] = extract_keys[name][k]
            q = sorted({q for lk in locks if lk["key"] == k for q in lk["quests"]} | {tasks_en.get(t["name"]) for t in tasks.values()
                       for nk in t.get("neededKeys") or [] if map_name.get(nk.get("map")) == name and k in {item_name(i) for i in nk.get("keys") or []}})
            if q:
                info["quests"] = q
            keys[k] = info
        loot[name] = {"locks": locks, "containers": containers, "keys": keys}
    with open("src/data/map-loot.json", "w", encoding="utf-8") as f:
        json.dump({"built_at": time.strftime("%Y-%m-%d"), "attribution": "Locks, keys, and loot containers: tarkov.dev (json.tarkov.dev). Behind the lock: Escape from Tarkov Wiki (CC BY-NC-SA).", "maps": loot},
                  f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")

    intel = {
        "built_at": time.strftime("%Y-%m-%d"),
        "attribution": "Bosses, extracts, transits, and spawns: tarkov.dev (json.tarkov.dev). Floors and callouts: tarkov.dev maps (MIT) and szepiz/tarkov-quest-data (CC0). "
                       f"Position fixes: szepiz/tarkov-quest-data api/firstparty (CC0-1.0), commit {szepiz.REV[:7]} of {szepiz.REV_DATE}.",
        "maps": out,
    }
    json.dump(intel, open("src/data/map-intel.json", "w"), separators=(",", ":"), ensure_ascii=False)
    print("szepiz fixes: callouts {} moved, {} removed, {} not found; extracts {} moved, {} removed, {} not found; transits {} moved, {} not found".format(
        *fixed["labels"], *fixed["extracts"], *fixed["transits"]))
    for name, e in out.items():
        print(f"{name:18} layers {len(e['layers'])} labels {len(e['labels']):3} bosses pvp {len(e['bosses'].get('regular', [])):2} pve {len(e['bosses'].get('pve', [])):2} extracts {len(e['extracts']):2} transits {len(e['transits'])} pmc spawns {len(e['pmcSpawns'])}")


if __name__ == "__main__":
    main()
