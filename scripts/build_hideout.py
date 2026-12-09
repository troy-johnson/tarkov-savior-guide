"""Build src/data/hideout.json: every hideout station and level with its item, station, trader, and skill requirements.

Sources (fetched at build time): json.tarkov.dev regular/hideout and hideout_en (station names), regular/items_en
(item names), regular/traders and traders_en (trader names), regular/crafts (crafts each level unlocks).
The app loads this file only on the Hideout tab. Item icons follow https://assets.tarkov.dev/<item id>-icon.webp.

Run from the repo root:  python3 -I scripts/build_hideout.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev/regular"
OUT = "src/data/hideout.json"
ROUBLES, DOLLARS, EUROS = "5449016a4bdc2d6f028b456f", "5696686a4bdc2da3298b456a", "569668774bdc2da2298b4568"


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def main():
    hideout = get_json(f"{API}/hideout")["data"]
    hen = get_json(f"{API}/hideout_en")["data"]
    ien = get_json(f"{API}/items_en")["data"]
    traders = get_json(f"{API}/traders")["data"]
    ten = get_json(f"{API}/traders_en")["data"]
    crafts = get_json(f"{API}/crafts")["data"]
    crafts = crafts.get("crafts", crafts) if isinstance(crafts, dict) else crafts
    craft_list = list(crafts.values()) if isinstance(crafts, dict) else crafts

    item = lambda i: ien.get(f"{i} Name") or i
    trader = lambda i: ten.get(traders.get(i, {}).get("name", "")) or traders.get(i, {}).get("normalizedName") or i
    stations = []
    for s in hideout.values():
        levels = []
        for lv in s.get("levels", []):
            unlocks = sorted({item(c["rewardItems"][0]["item"]) for c in craft_list
                              if c.get("station") == s["id"] and c.get("level") == lv["level"] and c.get("rewardItems")})
            levels.append({
                "level": lv["level"],
                "time": lv.get("constructionTime") or 0,
                "items": [{"id": r["item"], "name": item(r["item"]), "count": r.get("count") or 1,
                           "fir": bool((r.get("attributes") or {}).get("foundInRaid")),
                           "money": r["item"] in (ROUBLES, DOLLARS, EUROS)}
                          for r in lv.get("itemRequirements", [])],
                "stations": [{"id": r["station"], "level": r["level"]} for r in lv.get("stationLevelRequirements", []) if r["station"] != s["id"]],
                "traders": [{"id": r["trader"], "name": trader(r["trader"]), "level": r["value"]}
                            for r in lv.get("traderRequirements", []) if r.get("requirementType", "level") == "level"],
                "skills": [{"name": hen.get(r.get("skill"), r.get("skill")), "level": r.get("level")} for r in lv.get("skillRequirements", [])],
                "crafts": unlocks[:12],
            })
        stations.append({"id": s["id"], "name": hen.get(s["name"]) or s.get("normalizedName"), "slug": s.get("normalizedName"), "levels": levels})
    stations.sort(key=lambda s: s["name"])
    out = {"built_at": time.strftime("%Y-%m-%d", time.gmtime()), "attribution": "Hideout: tarkov.dev (json.tarkov.dev).", "stations": stations}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"Wrote {OUT}: {len(stations)} stations, {sum(len(s['levels']) for s in stations)} levels")


if __name__ == "__main__":
    main()
