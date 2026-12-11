"""Build src/data/circle-regular.json and circle-pve.json: the data for the Cultist Circle calculator (#/circle).

Per item: name, base value, flea 24 h average (0 when the flea price is not reliable), cheapest trader
cash price (with the trader and loyalty level), and the grid size. The circle adds up the base values of up to
5 items (EFT Wiki, Hideout page, "Cultist Circle" section). tarkov.dev "basePrice" is the game's base value
(credits table, with the handbook price as fallback, plus built-in armor plates).

The file also lists the items that start a special ritual ("Unique Sacrifices" and "Repeatable Sacrifices" tables
on the same wiki page). The app keeps them out of the automatic combination.

Sources: json.tarkov.dev <mode>/items (17 MB, read at build time only), regular/items_en, regular/traders,
regular/traders_en; EFT Wiki api.php (page "Hideout", CC BY-NC-SA 3.0).

Run from the repo root:  python3 -I scripts/build_circle.py
"""
import json
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev"
WIKI = "https://escapefromtarkov.fandom.com/api.php"
# A flea price counts only when there were offers in the last 24 h and at least this many offers at the last scan.
# Items with one odd offer (for example 111 ₽ for a 5,640 ₽ handguard) would top the list otherwise.
MIN_OFFERS = 3
# Items with a base value below this are never worth a slot, so the file leaves them out to stay small.
MIN_BASE = 1000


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


def wiki_page(title):
    q = urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext|revid", "format": "json", "formatversion": "2"})
    d = get_json(f"{WIKI}?{q}")["parse"]
    return d["wikitext"], d["revid"]


def link_names(cell):
    """Item names in a wiki table cell: the shown text of each [[link]] that is not a file."""
    out = []
    for m in re.finditer(r"\[\[([^\[\]]+)\]\]", cell):
        target = m.group(1)
        if target.lower().startswith("file:"):
            continue
        out.append(target.split("|")[-1].strip())
    return out


def special_rituals(text):
    """Rows of the "Unique Sacrifices" and "Repeatable Sacrifices" tables: (inputs, duration, outcome, repeatable)."""
    rows = []
    for title, repeat in (("Unique Sacrifices", False), ("Repeatable Sacrifices", True)):
        start = text.find(f"={title}=")
        if start < 0:
            raise SystemExit(f"wiki: no '{title}' section")
        table = text[start:text.find("|}", start)]
        for row in table.split("|-")[1:]:
            cells = [c.strip() for c in re.split(r"\n!", "\n" + row.strip()) if c.strip()]
            if len(cells) < 5:
                continue
            outcome = re.sub(r"\[\[(?:[^\[\]|]*\|)?([^\[\]]*)\]\]", r"\1", re.sub(r"\[\[File:[^\]]*\]\]", "", cells[4]))
            outcome = re.sub(r"<br\s*/?>", " ", outcome)
            outcome = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", outcome)).strip()
            rows.append((link_names(cells[0]), cells[2], outcome, repeat))
    return rows


def main():
    built = time.strftime("%Y-%m-%d", time.gmtime())
    en = get_json(f"{API}/regular/items_en")["data"]
    traders = get_json(f"{API}/regular/traders")["data"]
    ten = get_json(f"{API}/regular/traders_en")["data"]
    trader_ids = sorted(traders)
    trader_names = [ten.get(traders[t]["name"]) or traders[t].get("normalizedName") for t in trader_ids]

    text, revid = wiki_page("Hideout")
    by_name = {}
    for k, v in en.items():
        if k.endswith(" Name"):
            by_name.setdefault(v.lower(), k[:-5])
    rituals = special_rituals(text)
    special = {}
    missing = set()
    for names, dur, outcome, repeat in rituals:
        label = " + ".join(names)
        for n in names:
            iid = by_name.get(n.lower())
            if not iid:
                missing.add(n)
                continue
            special.setdefault(iid, []).append([label, dur, outcome, 1 if repeat else 0])
    if len(rituals) < 20 or len(special) < 20:
        raise SystemExit(f"wiki parse looks broken: {len(rituals)} rituals, {len(special)} items")
    if missing:
        print("wiki ritual items with no tarkov.dev match:", ", ".join(sorted(missing)))

    for mode in ("regular", "pve"):
        items = get_json(f"{API}/{mode}/items")["data"]["items"]
        # [name, base value, flea 24 h average (0 if none), cheapest trader cash price (0 if none),
        #  trader index (-1 if none), loyalty level, width, height]
        out = {}
        for k in sorted(items):
            v = items[k]
            types = v.get("types") or []
            base = v.get("basePrice") or 0
            if "preset" in types or "quest" in types or base < MIN_BASE:
                continue
            flea = v.get("avg24hPrice") or 0
            if "noFlea" in types or not v.get("low24hPrice") or (v.get("lastOfferCount") or 0) < MIN_OFFERS:
                flea = 0
            buys = [b for b in v.get("buyFromTrader") or [] if b.get("priceRUB") and not b.get("taskUnlock")]
            cheap = min(buys, key=lambda b: (b["priceRUB"], b.get("minTraderLevel") or 1)) if buys else None
            tidx = trader_ids.index(cheap["trader"]) if cheap and cheap["trader"] in trader_ids else -1
            out[k] = [en.get(f"{k} Name") or v.get("normalizedName") or k, base, flea,
                      cheap["priceRUB"] if cheap else 0, tidx, (cheap.get("minTraderLevel") or 1) if cheap else 0,
                      v.get("width") or 1, v.get("height") or 1]
        write(f"src/data/circle-{mode}.json", {
            "built_at": built, "updated_at": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
            "attribution": "Base values and prices: tarkov.dev (json.tarkov.dev). Rules and special rituals: Escape from Tarkov Wiki, page Hideout (CC BY-NC-SA 3.0).",
            "wiki_revid": revid, "traders": trader_names,
            "special": {k: v for k, v in sorted(special.items())}, "items": out,
        })
        print(f"{mode}: {len(out)} items, {len(special)} ritual items")


if __name__ == "__main__":
    main()
