"""Build src/data/trader-tasks.json: every trader quest (PvP), with map, XP, level gate, prerequisites, keys, and objectives.
Also build src/data/trader-tasks-pve.json: the PvE quests, as a difference from the PvP file (PvP task IDs that PvE
does not have, and PvE records that are new or differ). The app loads it on top of the PvP file in PvE mode.

Sources (fetched at build time), all tarkov.dev data files (json.tarkov.dev):
- regular/tasks and tasks_en, pve/tasks and tasks_en: tasks and their English text (names and objective text are
  locale keys). pve/traders: checked against regular/traders (the PvE file does not change trader levels).
- regular/maps: map IDs to map names. regular/traders_en: trader names. regular/items_en: key names.
- szepiz/tarkov-quest-data api/firstparty/quests.json (CC0): the loyalty tab each quest card sits on in game,
  read from screenshots (game 1.1.0, matched to tarkov.dev IDs by szepiz).
- szepiz/tarkov-quest-data api/firstparty/mapdata.json (CC0): hand-placed corrections to objective positions, and
  positions that szepiz found false in game (removed). Both files are read at a fixed commit (scripts/szepiz.py).

Objective markers ("zones") are the tarkov.dev objective zones, plus the possible item positions of "find quest item"
objectives (`possibleLocations`).
- Escape from Tarkov Wiki quest infoboxes (CC BY-NC-SA): "LL requirement" (the loyalty tab) and "LL quests" (the
  gate count). The wiki is the first source for the tab of a quest with no gate counter. A gated
  quest sits on the tab of its counter, because the feed follows a patch before the wiki does.

Loyalty tabs and gates. Each trader screen lists quests on loyalty tabs LL1 to LL4. 168 quests have a
"globalVariable" requirement: a counter that must reach N. Each counter belongs to one trader, and the gated quests
of one counter all sit on one tab, so the counter is that tab (the wiki shows it as "LL<n> quests completed: N").
This script gives each counter its tab: the most common in-game tab of its quests, or the one tab of that trader
that no other counter uses. The app counts a player's done quests of that trader on that tab. This rule is inferred
from the data (tests/trader-tasks.test.ts checks that every gate can be reached); it is not confirmed in game.

The quest log groups tasks by raid map. A task is on a map when the task or any of its objectives names that map.
Tasks with no map are in the "Any map" group in the app.

Run from the repo root:  python3 -I scripts/build_trader_tasks.py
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
API = "https://json.tarkov.dev"
JSON_API = f"{API}/regular"
OUT = "src/data/trader-tasks.json"
PVE_OUT = "src/data/trader-tasks-pve.json"
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"

# Game map normalizedName -> raid map name used in the app (src/lib/maps.ts). Variants join their base map.
MAP_NAMES = {
    "customs": "Customs", "factory": "Factory", "night-factory": "Factory", "infected-factory": "Factory",
    "woods": "Woods", "lighthouse": "Lighthouse", "shoreline": "Shoreline", "reserve": "Reserve",
    "interchange": "Interchange", "streets-of-tarkov": "Streets of Tarkov",
    "the-lab": "The Lab", "the-lab-dark": "The Lab", "infected-lab": "The Lab",
    "ground-zero": "Ground Zero", "ground-zero-21": "Ground Zero", "ground-zero-tutorial": "Ground Zero",
    "terminal": "Terminal", "the-labyrinth": "The Labyrinth", "icebreaker": "Icebreaker", "end-of-the-line": "End of the Line",
}
# Shown on the objective when the variant matters.
MAP_VARIANTS = {"night-factory": "night", "ground-zero-21": "level 21+", "the-lab-dark": "dark", "infected-lab": "infected", "infected-factory": "infected"}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def wiki_loyalty(tasks):
    """Task ID -> {"tab": int|None, "count": int|None} from the wiki quest infobox. Missing pages are skipped."""
    titles = {}
    for t in tasks:
        link = t.get("wikiLink") or ""
        if "/wiki/" in link:
            titles[t["id"]] = urllib.parse.unquote(link.rsplit("/wiki/", 1)[1]).replace("_", " ")
    fields = {}
    names = sorted(set(titles.values()))
    for i in range(0, len(names), 50):
        query = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                        "format": "json", "redirects": 1, "titles": "|".join(names[i:i + 50])})
        r = get_json(f"{WIKI_API}?{query}")["query"]
        # Map the page title back to the title that was asked for.
        back = {n["to"]: n["from"] for n in r.get("normalized", [])}
        redirected = {x["to"]: x["from"] for x in r.get("redirects", [])}
        for page in r["pages"].values():
            if "revisions" not in page:
                continue
            src = page["revisions"][0]["slots"]["main"]["*"]
            asked = redirected.get(page["title"], page["title"])
            asked = back.get(asked, asked)
            num = lambda key: (lambda m: int(m.group(1)) if m else None)(re.search(r"\|\s*" + re.escape(key) + r"\s*=\s*(\d+)", src))
            fields[asked] = {"tab": num("LL requirement"), "count": num("LL quests")}
        time.sleep(1)
    return {tid: fields[name] for tid, name in titles.items() if name in fields}


def r1(v):
    return round(v, 1)


def write(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


def main():
    feeds = {mode: (get_json(f"{API}/{mode}/tasks")["data"]["tasks"], get_json(f"{API}/{mode}/tasks_en")["data"]) for mode in ("regular", "pve")}
    # Every task of both modes, for the wiki fields and the loyalty counters. The counters and their quests are the
    # same in both modes (checked 2026-12-09), so one counter-to-tab table serves both.
    raw = {**feeds["pve"][0], **feeds["regular"][0]}
    maps = get_json(f"{JSON_API}/maps")["data"]["maps"]
    traders_en = get_json(f"{JSON_API}/traders_en")["data"]
    items_en = get_json(f"{JSON_API}/items_en")["data"]
    traders = get_json(f"{JSON_API}/traders")["data"]
    pve_traders = get_json(f"{API}/pve/traders")["data"]
    wiki = wiki_loyalty(raw.values())
    fixes = szepiz.objective_fixes(get_json(szepiz.MAPDATA))
    seen_tab = {r["questId"]: r["availableAtLoyalty"] for r in get_json(szepiz.QUESTS)["quests"]
                if r.get("questId") and isinstance(r.get("availableAtLoyalty"), int)}

    # Counter ID -> loyalty tab.
    counters = {}
    for t in raw.values():
        for o in t.get("otherRequirements") or []:
            if o.get("type") == "globalVariable":
                counters.setdefault(o["variableId"], {"trader": t["trader"], "tabs": []})["tabs"].append(seen_tab.get(t["id"]))
    counter_tab = {}
    for vid, c in counters.items():
        known = [x for x in c["tabs"] if x is not None]
        if known:
            counter_tab[vid] = max(set(known), key=known.count)
    for vid, c in counters.items():
        if vid in counter_tab:
            continue
        used = {counter_tab[v] for v, o in counters.items() if v in counter_tab and o["trader"] == c["trader"]}
        free = {1, 2, 3, 4} - used
        if len(free) == 1:
            counter_tab[vid] = free.pop()
    gate_of = {}
    for t in raw.values():
        for o in t.get("otherRequirements") or []:
            if o.get("type") == "globalVariable" and o["variableId"] in counter_tab:
                gate_of[t["id"]] = counter_tab[o["variableId"]]

    # The two tab sources agree on every quest that both cover (checked 2026-12-08). Report any change.
    for tid, w in wiki.items():
        if w["tab"] and tid in seen_tab and w["tab"] != seen_tab[tid]:
            print(f"Tab differs for {raw[tid].get('normalizedName')}: wiki LL{w['tab']}, szepiz LL{seen_tab[tid]} (using the wiki)")
        if w["tab"] and tid in gate_of and w["tab"] != gate_of[tid]:
            print(f"Gate tab differs for {raw[tid].get('normalizedName')}: wiki LL{w['tab']}, worked out LL{gate_of[tid]}")

    def loyalty_tab(t):
        # The tab of the quest's own gate, then the wiki tab, then the in-game tab (szepiz), then its own trader's
        # loyalty requirement in the feed. The gate comes first because the feed follows a patch before the wiki does
        # (patch 1.4.0.0 swapped the PvP gates of "Playing the Market" and "The Courier"). It is read per game mode.
        for o in t.get("otherRequirements") or []:
            if o.get("type") == "globalVariable" and o.get("variableId") in counter_tab:
                return counter_tab[o["variableId"]]
        if wiki.get(t["id"], {}).get("tab"):
            return wiki[t["id"]]["tab"]
        if t["id"] in seen_tab:
            return seen_tab[t["id"]]
        own = [r["value"] for r in t.get("traderRequirements") or [] if r.get("trader") == t["trader"] and r.get("requirementType") == "level"]
        return max(own) if own else 1

    norm = {mid: m["normalizedName"] for mid, m in maps.items()}
    unknown_maps = sorted({n for n in norm.values() if n not in MAP_NAMES})
    map_name = lambda mid: MAP_NAMES.get(norm.get(mid, ""))

    item_name = lambda iid: items_en.get(f"{iid} Name") or iid

    trader_out = {
        tid: {"name": traders_en.get(t["name"]) or t.get("normalizedName") or tid, "slug": t.get("normalizedName") or tid,
              # Loyalty levels: player level, reputation, and money spent that each level needs.
              "levels": [{"level": lv["level"], "player": lv.get("requiredPlayerLevel") or 0, "rep": lv.get("requiredReputation") or 0,
                          "spend": lv.get("requiredCommerce") or 0} for lv in t.get("levels", [])]}
        for tid, t in traders.items()
    }

    def build(raw, en, stats=None):
        """Task records for one game mode. `stats` (a dict) collects marker counts and szepiz fixes."""
        stats = stats if stats is not None else {}
        text = lambda key: en.get(key) or ""
        tasks = []
        for t in raw.values():
            task_maps = set()
            if t.get("map") and map_name(t["map"]):
                task_maps.add(map_name(t["map"]))
            objectives = []
            for o in t.get("objectives", []):
                omaps = sorted({map_name(m) for m in o.get("maps") or [] if map_name(m)})
                variants = sorted({MAP_VARIANTS[norm[m]] for m in o.get("maps") or [] if norm.get(m) in MAP_VARIANTS})
                # Only a variant (for example night Factory) counts when the base map is not also allowed.
                base_allowed = any(norm.get(m) in MAP_NAMES and norm.get(m) not in MAP_VARIANTS for m in o.get("maps") or [])
                task_maps.update(omaps)
                points, seen = [], set()
                places = [(z.get("map"), z.get("position")) for z in o.get("zones") or []]
                places += [(pl.get("map"), p) for pl in o.get("possibleLocations") or [] for p in pl.get("positions") or []]
                for zmap, p in places:
                    zm = map_name(zmap)
                    if not zm or not p:
                        continue
                    key = (zm, r1(p["x"]), r1(p["z"]))
                    if key in seen:
                        continue
                    seen.add(key)
                    # Zone names are internal IDs (for example "TerragroupBOX_2"), so they are not kept.
                    points.append({"map": zm, "x": p["x"], "y": p["y"], "z": p["z"]})
                stats["before"] = stats.get("before", 0) + len(points)
                if o["id"] in fixes:
                    points, moved, hidden, stale = szepiz.fix_points(points, fixes[o["id"]])
                    for k, v in (("moved", moved), ("hidden", hidden), ("stale", stale)):
                        stats.setdefault(k, []).extend((t["id"], o["id"], e) for e in v)
                stats["after"] = stats.get("after", 0) + len(points)
                zones = [{"map": q["map"], "x": r1(q["x"]), "y": r1(q["y"]), "z": r1(q["z"])} for q in points]
                obj = {"type": o["type"], "text": text(o["description"]) or o["type"]}
                if o.get("optional"):
                    obj["optional"] = True
                if (o.get("count") or 0) > 1:
                    obj["count"] = o["count"]
                # Item IDs for "how to get" (scripts/build_sources.py), only when the objective names 3 items or fewer.
                if o["type"] in ("giveItem", "findItem", "plantItem") and 0 < len(o.get("items") or []) <= 3:
                    obj["items"] = o["items"]
                # What you must carry into the raid for this objective: a marker, an item to plant, or a signal flare.
                # Two or more names mean "any one of these".
                carry = [o["markerItem"]] if o.get("markerItem") else (o.get("items") or [])[:4] if o["type"] == "plantItem" else (o.get("useAny") or [])[:4] if o["type"] == "useItem" else []
                if carry:
                    obj["bring"] = sorted({item_name(i) for i in carry})
                if o.get("foundInRaid"):
                    obj["fir"] = True
                if omaps:
                    obj["maps"] = omaps
                if variants and not base_allowed:
                    obj["variant"] = variants
                if zones:
                    obj["zones"] = zones
                objectives.append(obj)

            keys = []
            for k in t.get("neededKeys") or []:
                km = map_name(k.get("map"))
                names = sorted({item_name(i) for i in k.get("keys") or []})
                if names:
                    keys.append({"map": km, "names": names})

            rec = {
                "id": t["id"],
                "name": text(t["name"]) or t.get("normalizedName") or t["id"],
                "trader": t["trader"],
                "minLevel": t.get("minPlayerLevel") or 0,
                "tab": loyalty_tab(t),
                "xp": t.get("experience") or 0,
                "maps": sorted(task_maps),
                "objectives": objectives,
                "wiki": t.get("wikiLink") or "",
            }
            if t.get("taskRequirements"):
                rec["requires"] = [{"task": r["task"], "status": r["status"]} for r in t["taskRequirements"]]
            lv = [{"trader": r["trader"], "level": r["value"]} for r in t.get("traderRequirements") or [] if r.get("requirementType") == "level"]
            if lv:
                rec["traderLevels"] = lv
            if keys:
                rec["keys"] = keys
            # "loyaltyTab": the quest opens after N quests of its trader on that loyalty tab are done ("tab" is null when
            # the counter could not be matched to a tab; the app then asks the player to check in game).
            # "dialogue": the quest opens after a talk with a trader.
            gates = []
            for o in t.get("otherRequirements") or []:
                if o.get("type") == "globalVariable":
                    gates.append({"kind": "loyaltyTab", "counter": o.get("variableId"), "tab": counter_tab.get(o.get("variableId")), "min": o.get("value")})
                elif o.get("type") == "dialogue":
                    gates.append({"kind": "dialogue", "traders": o.get("traders") or []})
            # "karma": Fence reputation. Every reputation requirement in the feed is for Fence.
            for r in t.get("traderRequirements") or []:
                if r.get("requirementType") == "reputation":
                    gates.append({"kind": "karma", "op": r["compareMethod"], "value": r["value"]})
            if gates:
                rec["gates"] = gates
            if t.get("kappaRequired"):
                rec["kappa"] = True
            if t.get("lightkeeperRequired"):
                rec["lightkeeper"] = True
            if t.get("factionName") and t["factionName"] != "Any":
                rec["faction"] = t["factionName"]
            if t.get("requiredPrestige"):
                rec["prestige"] = True
            if t.get("restartable"):
                rec["restartable"] = True
            if t.get("failConditions"):
                rec["canFail"] = True
            delay = t.get("availableDelaySecondsMax") or 0
            if delay:
                rec["delayHours"] = [round((t.get("availableDelaySecondsMin") or 0) / 3600, 1), round(delay / 3600, 1)]
            tasks.append(rec)

        tasks.sort(key=lambda r: (r["minLevel"], r["name"]))
        return tasks

    stats = {}
    tasks = build(*feeds["regular"], stats)
    # XP needed for each player level (the XP for that level alone; the totals add up). From regular/items.
    player_levels = [lv["exp"] for lv in sorted(get_json(f"{JSON_API}/items")["data"]["playerLevels"], key=lambda x: x["level"])]
    out = {
        "playerLevelXp": player_levels,
        "built_at": time.strftime("%Y-%m-%d", time.gmtime()),
        "mode": "regular",
        "attribution": "Trader quests: tarkov.dev (json.tarkov.dev). Loyalty tabs: Escape from Tarkov Wiki (CC BY-NC-SA) and szepiz/tarkov-quest-data (CC0). "
                       f"Marker fixes: szepiz/tarkov-quest-data api/firstparty (CC0-1.0), commit {szepiz.REV[:7]} of {szepiz.REV_DATE}.",
        "traders": trader_out,
        "tasks": tasks,
    }
    write(OUT, out)
    print(f"Wrote {OUT}: {len(tasks)} tasks, {sum(1 for t in tasks if not t['maps'])} with no map.")
    print(f"Objective markers (PvP): {stats.get('before', 0)} from tarkov.dev, {stats.get('after', 0)} after szepiz fixes "
          f"({len(stats.get('moved', []))} moved, {len(stats.get('hidden', []))} removed as false).")
    gone = sorted(set(fixes) - {o["id"] for t in feeds["regular"][0].values() for o in t.get("objectives", [])})
    if gone:
        print(f"  szepiz fixes for {len(gone)} objective IDs that tarkov.dev no longer has: {', '.join(gone)}")
    for tid, oid, e in stats.get("stale", []):
        # The tarkov.dev point moved since szepiz placed the fix, or the objective changed: check the fix by hand.
        print(f"  szepiz fix not applied (no tarkov.dev point near {e[1]:g}, {e[2]:g} on {e[0]}): {raw[tid].get('normalizedName')} objective {oid}")

    # PvE: only the difference from the PvP file, so the app loads a small second file on top of the first.
    pve = build(*feeds["pve"])
    base = {t["id"]: t for t in tasks}
    pve_ids = {t["id"] for t in pve}
    pve_traders_out = {tid: t for tid, t in trader_out.items()
                       if [(lv["level"], lv.get("requiredPlayerLevel") or 0, lv.get("requiredReputation") or 0, lv.get("requiredCommerce") or 0)
                           for lv in (pve_traders.get(tid) or {}).get("levels", [])] == [(lv["level"], lv["player"], lv["rep"], lv["spend"]) for lv in t["levels"]]}
    if len(pve_traders_out) != len(trader_out):
        # The app does not take trader changes from the PvE file. Report them so the build can be extended.
        print("PvE trader loyalty levels differ for:", ", ".join(sorted(set(trader_out) - set(pve_traders_out))))
    diff = {
        "built_at": out["built_at"],
        "mode": "pve",
        "base": "regular",
        "attribution": out["attribution"],
        # Task IDs in the PvP file that PvE does not have.
        "remove": sorted(tid for tid in base if tid not in pve_ids),
        # PvE tasks that are new or differ from the PvP record with the same ID.
        "tasks": [t for t in pve if base.get(t["id"]) != t],
    }
    write(PVE_OUT, diff)
    added = sum(1 for t in pve if t["id"] not in base)
    print(f"Wrote {PVE_OUT}: {len(pve)} PvE tasks ({added} PvE only, {len(diff['remove'])} PvP only, {len(diff['tasks']) - added} changed).")
    unresolved = [v for v in counters if v not in counter_tab]
    if unresolved:
        print(f"Loyalty counters with no tab ({len(unresolved)}); their quests show 'Check in game':", ", ".join(unresolved))
    if unknown_maps:
        print("Maps not grouped (add them to MAP_NAMES if they are raid maps):", ", ".join(unknown_maps))


if __name__ == "__main__":
    main()
