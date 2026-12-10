"""Build src/data/prestige.json (prestige levels per game mode) and src/data/achievements.json (all achievements).

Sources (fetched at build time): json.tarkov.dev <mode>/tasks (it holds "achievements" and "prestige" next to the
tasks) and <mode>/tasks_en (names), regular/items_en (item names), regular/hideout and hideout_en (station names).
The GraphQL API has the same data in its "achievements" and "prestige" queries, but it was down on 2026-12-09.
Achievement icons follow https://assets.tarkov.dev/achievement-<id>-icon.webp, so the file does not store them.

Run from the repo root:  python3 -I scripts/build_prestige.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev"
MODES = ("regular", "pve")
OUT_PRESTIGE = "src/data/prestige.json"
OUT_ACH = "src/data/achievements.json"
ATTRIBUTION = "Prestige and achievements: tarkov.dev (json.tarkov.dev)."


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def tr(en, key, fallback=None):
    v = en.get(key) if key else None
    return v if v else (fallback if fallback is not None else key)


def condition(c, en, item, station, task):
    t = c.get("type")
    if t == "playerLevel":
        return {"kind": "level", "level": c.get("playerLevel") or c.get("count")}
    if t == "taskStatus":
        return {"kind": "task", "id": c["task"], "name": task(c["task"])}
    if t == "skill":
        return {"kind": "skill", "name": tr(en, c.get("skill"), c.get("skill")), "level": c.get("level")}
    if t == "hideoutStation":
        return {"kind": "station", "id": c["station"], "name": station(c["station"]), "level": c.get("stationLevel") or c.get("count")}
    if t == "haveItem":
        ids = c.get("items") or []
        return {"kind": "item", "id": ids[0] if ids else "", "name": " or ".join(item(i) for i in ids), "count": c.get("count") or 1,
                **({"fir": True} if c.get("foundInRaid") else {})}
    return {"kind": "other", "text": tr(en, c.get("description"), t) or t}


def prestige_level(p, en, item, station, task):
    r = p.get("rewards") or {}
    grid = next((s for s in p.get("transferSettings") or [] if "gridWidth" in s), None)
    rate = next((s.get("transferRate") for s in p.get("transferSettings") or [] if s.get("skillType") == "skills"), None)
    return {
        "level": p["prestigeLevel"],
        "name": tr(en, p.get("name"), f"Prestige {p['prestigeLevel']}"),
        "conditions": [condition(c, en, item, station, task) for c in p.get("conditions") or [] if not c.get("optional")],
        "rewards": {
            "items": [{"id": i["item"], "name": item(i["item"]), "count": i.get("count") or 1} for i in r.get("items") or []],
            "skills": [{"name": tr(en, s.get("skill"), s.get("skill")), "level": s.get("level")} for s in r.get("skillLevelReward") or []],
            "cosmetics": [{"name": tr(en, x.get("name"), x.get("name")), "type": tr(en, x.get("customizationTypeName"), x.get("customizationType"))}
                          for x in r.get("customization") or []],
        },
        "carry": {"grid": [grid["gridWidth"], grid["gridHeight"]] if grid else None, "skillRate": rate},
    }


def achievement(a, en):
    return {
        "id": a["id"],
        "name": tr(en, a.get("name"), a.get("normalizedName")),
        "description": tr(en, a.get("description"), ""),
        "hidden": bool(a.get("hidden")),
        "side": (a.get("normalizedSide") or "all").lower(),
        "rarity": (a.get("normalizedRarity") or "common").lower(),
        "pct": a.get("playersCompletedPercent"),
    }


def main():
    ien = get_json(f"{API}/regular/items_en")["data"]
    hideout = get_json(f"{API}/regular/hideout")["data"]
    hen = get_json(f"{API}/regular/hideout_en")["data"]
    item = lambda i: ien.get(f"{i} Name") or i
    station = lambda i: hen.get((hideout.get(i) or {}).get("name", "")) or (hideout.get(i) or {}).get("normalizedName") or i

    prestige, achievements = {}, None
    for mode in MODES:
        data = get_json(f"{API}/{mode}/tasks")["data"]
        en = get_json(f"{API}/{mode}/tasks_en")["data"]
        tasks = data.get("tasks") or {}
        task = lambda i, tasks=tasks, en=en: tr(en, (tasks.get(i) or {}).get("name"), i)
        levels = sorted((prestige_level(p, en, item, station, task) for p in data.get("prestige") or []), key=lambda x: x["level"])
        if not levels:
            raise SystemExit(f"No prestige levels in {mode}/tasks")
        prestige[mode] = levels
        if mode == "regular":
            ach = data.get("achievements") or {}
            ach = list(ach.values()) if isinstance(ach, dict) else ach
            achievements = sorted((achievement(a, en) for a in ach), key=lambda a: (-(a["pct"] or 0), a["name"]))
    if not achievements or len(achievements) < 50:
        raise SystemExit(f"Too few achievements: {len(achievements or [])}")

    built = time.strftime("%Y-%m-%d", time.gmtime())
    with open(OUT_PRESTIGE, "w", encoding="utf-8") as f:
        json.dump({"built_at": built, "attribution": ATTRIBUTION, "modes": prestige}, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    with open(OUT_ACH, "w", encoding="utf-8") as f:
        json.dump({"built_at": built, "attribution": ATTRIBUTION, "achievements": achievements}, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"Wrote {OUT_PRESTIGE}: " + ", ".join(f"{m} {len(v)} levels" for m, v in prestige.items()))
    print(f"Wrote {OUT_ACH}: {len(achievements)} achievements, {sum(a['hidden'] for a in achievements)} hidden")


if __name__ == "__main__":
    main()
