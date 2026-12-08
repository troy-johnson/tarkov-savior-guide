"""Build src/data/trader-tasks.json: every trader quest (PvP), with map, XP, level gate, prerequisites, keys, and objectives.

Sources (fetched at build time), all tarkov.dev data files (json.tarkov.dev):
- regular/tasks and tasks_en: tasks and their English text (names and objective text are locale keys).
- regular/maps: map IDs to map names. regular/traders_en: trader names. regular/items_en: key names.

The quest log groups tasks by raid map. A task is on a map when the task or any of its objectives names that map.
Tasks with no map are in the "Any map" group in the app.

Run from the repo root:  python3 -I scripts/build_trader_tasks.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
JSON_API = "https://json.tarkov.dev/regular"
OUT = "src/data/trader-tasks.json"

# Game map normalizedName -> raid map name used in the app (src/lib/maps.ts). Variants join their base map.
MAP_NAMES = {
    "customs": "Customs", "factory": "Factory", "night-factory": "Factory", "infected-factory": "Factory",
    "woods": "Woods", "lighthouse": "Lighthouse", "shoreline": "Shoreline", "reserve": "Reserve",
    "interchange": "Interchange", "streets-of-tarkov": "Streets of Tarkov",
    "the-lab": "The Lab", "the-lab-dark": "The Lab", "infected-lab": "The Lab",
    "ground-zero": "Ground Zero", "ground-zero-21": "Ground Zero", "ground-zero-tutorial": "Ground Zero",
    "terminal": "Terminal", "the-labyrinth": "The Labyrinth", "icebreaker": "Icebreaker",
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


def r1(v):
    return round(v, 1)


def main():
    raw = get_json(f"{JSON_API}/tasks")["data"]["tasks"]
    en = get_json(f"{JSON_API}/tasks_en")["data"]
    maps = get_json(f"{JSON_API}/maps")["data"]["maps"]
    traders_en = get_json(f"{JSON_API}/traders_en")["data"]
    items_en = get_json(f"{JSON_API}/items_en")["data"]
    traders = get_json(f"{JSON_API}/traders")["data"]

    norm = {mid: m["normalizedName"] for mid, m in maps.items()}
    unknown_maps = sorted({n for n in norm.values() if n not in MAP_NAMES})
    map_name = lambda mid: MAP_NAMES.get(norm.get(mid, ""))
    text = lambda key: en.get(key) or ""
    item_name = lambda iid: items_en.get(f"{iid} Name") or iid

    trader_out = {
        tid: {"name": traders_en.get(t["name"]) or t.get("normalizedName") or tid, "slug": t.get("normalizedName") or tid}
        for tid, t in traders.items()
    }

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
            zones, seen = [], set()
            for z in o.get("zones") or []:
                zm = map_name(z.get("map"))
                p = z.get("position")
                if not zm or not p:
                    continue
                key = (zm, r1(p["x"]), r1(p["z"]))
                if key in seen:
                    continue
                seen.add(key)
                # Zone names are internal IDs (for example "TerragroupBOX_2"), so they are not kept.
                zones.append({"map": zm, "x": r1(p["x"]), "y": r1(p["y"]), "z": r1(p["z"])})
            obj = {"type": o["type"], "text": text(o["description"]) or o["type"]}
            if o.get("optional"):
                obj["optional"] = True
            if (o.get("count") or 0) > 1:
                obj["count"] = o["count"]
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
        # Gates the app cannot track. "loyaltyTab": the quest opens after N quests on one loyalty tab of its trader
        # are done (the wiki shows this as "LL<n> quests completed"; the feed has only a counter ID).
        # "dialogue": the quest opens after a talk with a trader.
        gates = []
        for o in t.get("otherRequirements") or []:
            if o.get("type") == "globalVariable":
                gates.append({"kind": "loyaltyTab", "counter": o.get("variableId"), "min": o.get("value")})
            elif o.get("type") == "dialogue":
                gates.append({"kind": "dialogue", "traders": o.get("traders") or []})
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
    out = {
        "built_at": time.strftime("%Y-%m-%d", time.gmtime()),
        "mode": "regular",
        "attribution": "Trader quests: tarkov.dev (json.tarkov.dev).",
        "traders": trader_out,
        "tasks": tasks,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"Wrote {OUT}: {len(tasks)} tasks, {sum(1 for t in tasks if not t['maps'])} with no map.")
    if unknown_maps:
        print("Maps not grouped (add them to MAP_NAMES if they are raid maps):", ", ".join(unknown_maps))


if __name__ == "__main__":
    main()
