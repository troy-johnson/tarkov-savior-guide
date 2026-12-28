"""Build src/data/gun-parts.json and gun-offers-<mode>.json for the gun builder (#/guns).

gun-parts.json: every gun and every part that fits one, with stats, slots, and conflicts. The same for all game modes.
gun-offers-<mode>.json: where to buy each gun, preset, part, and round: trader cash offers, flea price, barters, and crafts.
Modes: regular (PvP), pve, and seasonal (Seasonal).

Sources: json.tarkov.dev <mode>/items, <mode>/barters, <mode>/crafts, regular/items_en, regular/traders,
regular/traders_en, regular/tasks, regular/tasks_en.

Run from the repo root:  python3 -I scripts/build_guns.py
"""
import json
import re
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev"
MODES = {"regular": "regular", "pve": "pve", "seasonal": "pvp-season"}
SIGHT = {"55818ad54bdc2ddc698b4569": 1, "55818acf4bdc2dde698b456b": 1,  # Reflex and compact reflex.
         "55818add4bdc2d5b648b456f": 2, "55818ae44bdc2dde698b456c": 2,  # Assault scope and scope.
         "55818aeb4bdc2ddc698b456a": 3}  # Night and thermal.
SILENCER = "550aa4cd4bdc2dd8348b456c"
PLATE = "644120aa86ffbe10ee032b6f"
EURO = "569668774bdc2da2298b4568"
NOT_PARTS = re.compile(r"^(patron|cartridges|camora)")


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


def values(x):
    return x if isinstance(x, list) else list(x.values())


def prop(item):
    return item.get("properties") or {}


def num(x):
    return round(x or 0, 4)


def main():
    built = time.strftime("%Y-%m-%d", time.gmtime())
    updated = time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())
    en = get_json(f"{API}/regular/items_en")["data"]
    feeds = {m: get_json(f"{API}/{path}/items")["data"] for m, path in MODES.items()}
    # The Seasonal feed has the newest guns; the other feeds add what it does not have.
    items, cats = {}, {}
    for m in ("regular", "pve", "seasonal"):
        items.update({i["id"]: i for i in values(feeds[m]["items"])})
        cats.update({c["id"]: c for c in values(feeds[m]["itemCategories"])})
    kind = lambda i: prop(i).get("propertiesType")
    guns = [i for i in items.values() if kind(i) == "ItemPropertiesWeapon" and prop(i).get("slots") is not None and prop(i).get("defaultPreset") in items]

    lists, list_at = [], {}
    parts = {}

    def slots_of(item):
        out = []
        for s in prop(item).get("slots") or []:
            if NOT_PARTS.match(s["nameId"]):
                continue
            allowed = tuple(sorted({a for a in (s.get("filters") or {}).get("allowedItems") or [] if a in items}))
            if allowed not in list_at:
                list_at[allowed] = len(lists)
                lists.append(allowed)
            out.append([s["nameId"], list_at[allowed]] + ([1] if s.get("required") else []))
            for a in allowed:
                add(a)
        return out

    def add(k):
        if k in parts:
            return
        i = items[k]
        p = prop(i)
        parts[k] = row = {"n": en.get(f"{k} ShortName") or k, "f": en.get(f"{k} Name") or k, "w": num(i.get("weight"))}
        if p.get("ergonomics"):
            row["e"] = num(p["ergonomics"])
        if p.get("recoilModifier"):
            row["r"] = num(p["recoilModifier"])
        sight = next((SIGHT[c] for c in i.get("categories") or [] if c in SIGHT), 0)
        if sight:
            row["o"] = sight
            zooms = sorted({z for m in p.get("zoomLevels") or [] for z in m})
            if zooms:
                row["z"] = [zooms[0], zooms[-1]] if zooms[0] != zooms[-1] else zooms[:1]
        if SILENCER in (i.get("categories") or []):
            row["q"] = 1
        if kind(i) == "ItemPropertiesMagazine":
            row["c"] = p.get("capacity") or 0
        slots = slots_of(i)
        if slots:
            row["s"] = slots

    out_guns, presets, ammo = {}, {}, {}
    for g in guns:
        p = prop(g)
        k = g["id"]
        stock = items[p["defaultPreset"]]
        rounds = [a for a in p.get("allowedAmmo") or [] if a in items]
        for a in rounds:
            q = prop(items[a])
            ammo[a] = [en.get(f"{a} ShortName") or a, q.get("penetrationPower") or 0, q.get("damage") or 0, q.get("projectileCount") or 1, num(items[a].get("weight")),
                       num(q.get("recoilModifier")), q.get("armorDamage") or 0, num(q.get("penetrationPowerDeviation"))]
        cat = next((cats[c]["normalizedName"] for c in g.get("categories") or [] if c in cats), "")
        load = p.get("defaultAmmo") if p.get("defaultAmmo") in ammo else (rounds[0] if rounds else None)
        out_guns[k] = {"n": en.get(f"{k} ShortName") or k, "f": en.get(f"{k} Name") or k, "k": cat, "cal": (p.get("caliber") or "").replace("Caliber", ""),
                       "w": num(g.get("weight")), "e": num(p.get("ergonomics")), "v": p.get("recoilVertical") or 0, "h": p.get("recoilHorizontal") or 0,
                       "rpm": p.get("fireRate") or 0, "auto": 1 if "fullauto" in (p.get("fireModes") or []) else 0,
                       "s": slots_of(g), "a": rounds, "aw": ammo[load][4] if load else 0, "d": p["defaultPreset"],
                       "ss": [num(prop(stock).get("ergonomics")), prop(stock).get("recoilVertical") or 0]}
    for i in items.values():
        base = prop(i).get("baseItem")
        if kind(i) == "ItemPropertiesPreset" and base in out_guns:
            inside = [[c["item"], c.get("count") or 1] for c in i.get("containsItems") or [] if c["item"] in parts and c["item"] != base]
            presets[i["id"]] = [base, en.get(f"{i['id']} Name") or i["id"], inside]

    # Each conflict one time. A conflict that names a gun stays with that gun's ID.
    used = set(parts) | set(out_guns)
    pairs = sorted({tuple(sorted((k, c))) for k in used for c in items[k].get("conflictingItems") or [] if c in used and c != k})
    ids = sorted(used)
    at = {k: n for n, k in enumerate(ids)}
    against = {}
    for a, b in pairs:
        against.setdefault(at[a], []).append(at[b])

    # The middle armor of each class, for the time to kill: name, durability, destructibility, and blunt throughput.
    materials = feeds["seasonal"]["armorMaterials"]
    armor = {"chest": {}, "head": {}}

    def sample(where, cls, i, p, material):
        if cls and cls >= 3:
            soft = materials[material]["destructibility"]
            armor[where].setdefault(cls, []).append((p["durability"] / soft, en.get(f"{i['id']} Name") or i["id"], p["durability"], soft, p["bluntThroughput"]))
    for i in items.values():
        p = prop(i)
        if kind(i) == "ItemPropertiesArmorAttachment" and PLATE in (i.get("categories") or []) and "side" not in i["normalizedName"]:
            sample("chest", p.get("class"), i, p, p["material"])
        if kind(i) == "ItemPropertiesHelmet":
            for s in p.get("armorSlots") or []:
                if "top" in s["nameId"].lower() and s.get("armorMaterial"):
                    sample("head", s.get("class"), i, s, s["armorMaterial"])
    armor = {w: {c: list(sorted(rows)[len(rows) // 2][1:]) for c, rows in sorted(by.items())} for w, by in armor.items()}
    assert set(armor["chest"]) >= {3, 4, 5, 6} and set(armor["head"]) >= {3, 4}, armor

    write("src/data/gun-parts.json", {
        "built_at": built, "attribution": "Guns, parts, and offers: tarkov.dev (json.tarkov.dev).",
        "ids": ids, "guns": out_guns, "parts": parts, "presets": presets, "ammo": ammo, "armor": armor,
        "lists": [[at[k] for k in x] for x in lists], "conflicts": [[a, *b] for a, b in sorted(against.items())],
    })
    print(f"gun-parts: {len(out_guns)} guns, {len(parts)} parts, {len(presets)} presets, {len(ammo)} rounds, {len(pairs)} conflicts")

    traders = get_json(f"{API}/regular/traders")["data"]
    traders = traders.get("traders", traders) if isinstance(traders, dict) else traders
    ten = get_json(f"{API}/regular/traders_en")["data"]
    trader_ids = sorted(t["id"] for t in values(traders))
    by_id = {t["id"]: t for t in values(traders)}
    tasks = {t["id"]: t for t in values(get_json(f"{API}/regular/tasks")["data"]["tasks"])}
    tasks_en = get_json(f"{API}/regular/tasks_en")["data"]
    want = used | set(presets) | set(ammo)
    pvp = {i["id"]: i for i in values(feeds["regular"]["items"])}
    flea_price = lambda i: (i.get("avg24hPrice") or i.get("lastLowPrice") or 0) if i else 0

    for mode, path in MODES.items():
        feed = {i["id"]: i for i in values(feeds[mode]["items"])}
        flea_level = feeds[mode]["fleaMarket"].get("minPlayerLevel") or 1
        # The Seasonal flea market trades only in euros, and the feed gives those prices in euros.
        euro = min((b["priceRUB"] for b in feed[EURO].get("buyFromTrader") or [] if b.get("priceRUB")), default=feed[EURO]["basePrice"])
        rate = euro if feeds[mode]["fleaMarket"].get("allowedCurrencies") == ["EUR"] else 1
        made = set()
        for name, key in (("barters", "offeredItem"), ("crafts", "productItem")):
            data = get_json(f"{API}/{path}/{name}")["data"]
            made.update((x.get(key) or {}).get("item") for x in values(data.get(name, data) if isinstance(data, dict) else data))
        offers, quests = {}, {}
        for k in sorted(want & set(feed)):
            i = feed[k]
            # [trader index, loyalty level, roubles, quest ID if one unlocks the offer]
            cash = []
            for b in i.get("buyFromTrader") or []:
                if not b.get("priceRUB") or b["trader"] not in trader_ids:
                    continue
                q = b.get("taskUnlock")
                cash.append([trader_ids.index(b["trader"]), b.get("minTraderLevel") or 1, b["priceRUB"]] + ([q] if q else []))
                if q:
                    t = tasks.get(q)
                    quests[q] = (tasks_en.get(t["name"]) if t else None) or q
            row = {}
            if cash:
                row["t"] = sorted(cash, key=lambda c: (c[1], c[2]))
            if "noFlea" not in (i.get("types") or []):
                # [price, player level]. A price from PvP when this mode has none.
                row["f"] = [round(flea_price(i) * rate) or flea_price(pvp.get(k)) or i.get("basePrice") or 0, max(flea_level, i.get("minLevelForFlea") or 0)]
            elif k in made:
                row["b"] = i.get("basePrice") or 0
            if row:
                offers[k] = row
        write(f"src/data/gun-offers-{mode}.json", {
            "built_at": built, "updated_at": updated, "traders": [ten.get(by_id[t]["name"]) or by_id[t].get("normalizedName") for t in trader_ids],
            "traderIds": trader_ids, "quests": quests, "offers": offers,
        })
        print(f"{mode}: {len(offers)} items with an offer, {sum('t' in o for o in offers.values())} from traders, {len(quests)} unlock quests")


if __name__ == "__main__":
    main()
