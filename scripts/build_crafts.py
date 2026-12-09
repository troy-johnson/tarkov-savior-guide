"""Build src/data/crafts-regular.json and crafts-pve.json: every hideout craft with its station, level, time, inputs,
output, and quest unlock, plus the prices of the items that the crafts and the How to get barters use.

The app works out the profit per hour of each craft (Hideout profit tab) and the cost of each barter or craft in
How to get. Prices per item: base price (for the flea market fee), flea 24 h average and last low, the best price a
trader pays, and the cheapest cash price a trader sells for (with the trader and the loyalty level).
The flea market fee rates come from the same items file.

Sources: json.tarkov.dev <mode>/crafts, <mode>/items (17 MB, read at build time only), regular/items_en,
regular/hideout, regular/hideout_en, regular/tasks, regular/tasks_en, regular/traders, regular/traders_en.
Barters: the items in src/data/item-sources.json (run scripts/build_sources.py first).

Run from the repo root:  python3 -I scripts/build_crafts.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev"
SOURCES = "src/data/item-sources.json"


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
    tasks = get_json(f"{API}/regular/tasks")["data"]["tasks"]
    tasks_en = get_json(f"{API}/regular/tasks_en")["data"]
    traders = get_json(f"{API}/regular/traders")["data"]
    ten = get_json(f"{API}/regular/traders_en")["data"]
    trader_ids = sorted(traders)
    trader_names = [ten.get(traders[t]["name"]) or traders[t].get("normalizedName") for t in trader_ids]
    station_name = {s["id"]: hen.get(s["name"]) or s.get("normalizedName") for s in hideout.values()}
    with open(SOURCES, encoding="utf-8") as f:
        sources = json.load(f)["items"]
    barter_items = set(sources)
    for rows in sources.values():
        barter_items.update(c["id"] for r in rows for c in r["cost"])

    for mode in ("regular", "pve"):
        crafts = get_json(f"{API}/{mode}/crafts")["data"]
        data = get_json(f"{API}/{mode}/items")["data"]
        items, flea = data["items"], data["fleaMarket"]
        out_crafts = []
        used = set(barter_items)
        for c in crafts:
            # Crafts that use quest items make quest items: they are not for profit and the sources do not price them.
            if c.get("requiredQuestItems") or c["productItem"]["item"] not in items:
                continue
            row = {"s": c["station"], "l": c.get("level") or 1, "t": c.get("duration") or 0,
                   "in": [[r["item"], r.get("count") or 1] + ([1] if (r.get("attributes") or {}).get("tool") else []) for r in c.get("requiredItems", [])],
                   "out": [c["productItem"]["item"], c["productItem"].get("count") or 1]}
            if c.get("taskUnlock"):
                t = tasks.get(c["taskUnlock"])
                row["q"] = [c["taskUnlock"], (tasks_en.get(t["name"]) if t else None) or c["taskUnlock"]]
            if c.get("gameEditions"):
                row["ed"] = 1
            out_crafts.append(row)
            used.add(row["out"][0])
            used.update(r[0] for r in row["in"])

        # [name, base price, flea 24 h average, flea last low, best trader sell price, trader index (-1 if none),
        #  cheapest trader cash price (0 if none), trader index, loyalty level, 1 if it cannot be sold on the flea market]
        prices = {}
        for k in sorted(used):
            v = items.get(k)
            if not v:
                continue
            sells = [s for s in v.get("sellToTrader") or [] if s.get("priceRUB")]
            best = max(sells, key=lambda s: s["priceRUB"]) if sells else None
            buys = [b for b in v.get("buyFromTrader") or [] if b.get("priceRUB") and not b.get("taskUnlock")]
            cheap = min(buys, key=lambda b: (b["priceRUB"], b.get("minTraderLevel") or 1)) if buys else None
            idx = lambda t: trader_ids.index(t) if t in trader_ids else -1
            prices[k] = [en.get(f"{k} Name") or v.get("normalizedName") or k, v.get("basePrice") or 0,
                         v.get("avg24hPrice") or 0, v.get("lastLowPrice") or 0,
                         best["priceRUB"] if best else 0, idx(best["trader"]) if best else -1,
                         cheap["priceRUB"] if cheap else 0, idx(cheap["trader"]) if cheap else -1, (cheap.get("minTraderLevel") or 1) if cheap else 0,
                         1 if "noFlea" in v.get("types", []) else 0]
        stations = sorted({c["s"] for c in out_crafts}, key=lambda s: station_name.get(s, s))
        write(f"src/data/crafts-{mode}.json", {
            "built_at": built, "updated_at": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
            "attribution": "Crafts, barters, and prices: tarkov.dev (json.tarkov.dev).",
            "fee": [flea.get("sellOfferFeeRate") or 0, flea.get("sellRequirementFeeRate") or 0],
            "traders": trader_names, "traderIds": trader_ids,
            "stations": {s: station_name.get(s, s) for s in stations},
            "crafts": out_crafts, "items": prices,
        })
        print(f"{mode}: {len(out_crafts)} crafts, {len(prices)} priced items")


if __name__ == "__main__":
    main()
