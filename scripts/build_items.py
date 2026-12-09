"""Build the Items tab data from json.tarkov.dev (the app loads these files only on that tab):

- src/data/items-index.json: every item that is not a preset: name, short name, inventory slots, whether it can be
  sold on the flea market, and what needs it (trader quest objectives that name 3 items or fewer, and hideout levels).
- src/data/prices-regular.json and prices-pve.json: flea 24-hour average and last low price, and the best price a
  trader pays (with the trader). Prices change all the time; the nightly refresh keeps them at most a day old.

Sources: regular/items and pve/items (17 MB each, read at build time only), items_en, tasks and tasks_en (regular and
pve: a quest need that is in one mode only carries "only"), hideout,
hideout_en, traders, traders_en. tarkov.dev states no licence for the data beyond its code; robots.txt says use=reference.

Run from the repo root:  python3 -I scripts/build_items.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev"
MONEY = {"5449016a4bdc2d6f028b456f", "5696686a4bdc2da3298b456a", "569668774bdc2da2298b4568"}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def write(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


def main():
    built = time.strftime("%Y-%m-%d", time.gmtime())
    en = get_json(f"{API}/regular/items_en")["data"]
    hideout = get_json(f"{API}/regular/hideout")["data"]
    hen = get_json(f"{API}/regular/hideout_en")["data"]
    traders = get_json(f"{API}/regular/traders")["data"]
    ten = get_json(f"{API}/regular/traders_en")["data"]
    trader_ids = sorted(traders)
    trader_names = [ten.get(traders[t]["name"]) or traders[t].get("normalizedName") for t in trader_ids]

    # What needs each item. "task" entries carry the task ID so the app can drop quests a player has done;
    # "hideout" entries carry the station ID and level so it can drop levels a player has built.
    def task_needs(mode):
        tasks = get_json(f"{API}/{mode}/tasks")["data"]["tasks"]
        tasks_en = get_json(f"{API}/{mode}/tasks_en")["data"]
        out = {}
        for t in tasks.values():
            name = tasks_en.get(t["name"]) or t.get("normalizedName")
            for o in t.get("objectives", []):
                items = o.get("items") or []
                if o["type"] in ("giveItem", "findItem", "plantItem") and 0 < len(items) <= 3:
                    for i in items:
                        out.setdefault(i, []).append({"task": t["id"], "name": name, "count": o.get("count") or 1,
                                                      "fir": bool(o.get("foundInRaid")), "hand": o["type"] != "findItem"})
        # A quest that asks you to find an item and then hand it over counts once: keep the hand-in.
        for i, rows in out.items():
            handed = {r["task"] for r in rows if r["hand"]}
            out[i] = [{k: v for k, v in r.items() if k != "hand"} for r in rows if r["hand"] or r["task"] not in handed]
        return out

    # Quest needs of both modes. A need in one mode only carries "only": "regular" or "pve" (Seasonal uses PvP).
    pvp_needs, pve_needs = task_needs("regular"), task_needs("pve")
    needed = {}
    for i in list(pvp_needs) + [i for i in pve_needs if i not in pvp_needs]:
        a, b = pvp_needs.get(i, []), pve_needs.get(i, [])
        rows = [r if r in b else {**r, "only": "regular"} for r in a] + [{**r, "only": "pve"} for r in b if r not in a]
        needed[i] = rows
    for s in hideout.values():
        for lv in s.get("levels", []):
            for r in lv.get("itemRequirements", []):
                if r["item"] in MONEY:
                    continue
                needed.setdefault(r["item"], []).append({"station": s["id"], "level": lv["level"], "name": f"{hen.get(s['name'], s['name'])} {lv['level']}",
                                                         "count": r.get("count") or 1, "fir": bool((r.get("attributes") or {}).get("foundInRaid"))})

    for mode in ("regular", "pve"):
        items = get_json(f"{API}/{mode}/items")["data"]["items"]
        if mode == "regular":
            index = {}
            for k, v in items.items():
                if "preset" in v.get("types", []):
                    continue
                index[k] = [en.get(f"{k} Name") or k, en.get(f"{k} ShortName") or "", (v.get("width") or 1) * (v.get("height") or 1),
                            0 if "noFlea" in v.get("types", []) else 1]
            write("src/data/items-index.json", {"built_at": built, "attribution": "Items: tarkov.dev (json.tarkov.dev).",
                                                "items": index, "needed": {k: v for k, v in needed.items() if k in index}})
        prices = {}
        for k, v in items.items():
            if "preset" in v.get("types", []):
                continue
            sells = [s for s in v.get("sellToTrader") or [] if s.get("priceRUB")]
            best = max(sells, key=lambda s: s["priceRUB"]) if sells else None
            avg, low = v.get("avg24hPrice") or 0, v.get("lastLowPrice") or 0
            if avg or low or best:
                prices[k] = [avg, low, best["priceRUB"] if best else 0, trader_ids.index(best["trader"]) if best and best["trader"] in trader_ids else -1]
        write(f"src/data/prices-{mode}.json", {"built_at": built, "updated_at": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
                                               "traders": trader_names, "prices": prices})
        print(f"{mode}: {len(prices)} items with a price")
    print(f"Index: {len(index)} items, {len(needed)} needed by quests or hideout")


if __name__ == "__main__":
    main()
