"""Build src/data/images.json: URLs and credits for the game images (docs/design-system.md, "Imagery").

The file holds only URLs, file names, and uploader names. It never holds the images: the browser loads them from
the source, and the "Show game images" setting can turn all of them off.

Sources (fetched at build time):
- tarkov.dev (json.tarkov.dev regular/items, tasks, traders, maps): item, task, and trader image links follow
  `https://assets.tarkov.dev/<id>...`, so the app builds them from the ID. This file keeps only the records whose link
  does not follow that rule. Boss portraits come from maps `mobs[].imagePortraitLink` (only the mobs in map-intel.json).
- Escape from Tarkov Wiki (CC BY-NC-SA; the wiki marks some game screenshots "Copyright Game"): the infobox image
  of each map page (map banners) and of each story chapter page (chapter banners), and the first column of each
  map's Extractions table (extract photos). The uploader of each file comes from `imageinfo`.
- `names`: lower-case item name -> item ID, for the items that the Bring and Keys cards name (keys on the maps, items
  that quests ask you to bring, story step items, extract items). Names and IDs from src/data/items-index.json.

Wiki thumbnails are stored as [path, cache key, uploader]; the app builds
`https://static.wikia.nocookie.net/escapefromtarkov_gamepedia/images/<path>/revision/latest/scale-to-width-down/<w>?cb=<key>`
and the file page `https://escapefromtarkov.fandom.com/wiki/File:<file name>`.

Run from the repo root:  python3 -I scripts/build_images.py
"""
import datetime
import json
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0 (images; github.com/troy-johnson/tarkov-savior-guide)"}
API = "https://json.tarkov.dev/regular"
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
ASSETS = "https://assets.tarkov.dev/"
THUMB = re.compile(r"^https://static\.wikia\.nocookie\.net/escapefromtarkov_gamepedia/images/(.+?)/revision/latest(?:/[^?]*)?(?:\?cb=(\d+))?")
# Wiki page titles that differ from the app name.
CHAPTER_PAGE = {"the-labyrinth": "The Labyrinth (story chapter)"}
MAP_PAGE = {"The Labyrinth": "The Labyrinth"}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def wiki(params):
    q = urllib.parse.urlencode({**params, "format": "json"})
    r = get_json(f"{WIKI_API}?{q}")
    time.sleep(1)
    return r


def wiki_pages(titles):
    """Title -> wikitext, following redirects, 50 titles per request."""
    out, titles = {}, sorted(set(titles))
    for i in range(0, len(titles), 50):
        r = wiki({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "redirects": 1,
                  "titles": "|".join(titles[i:i + 50])})["query"]
        back = {n["to"]: n["from"] for n in r.get("normalized", [])}
        red = {x["to"]: x["from"] for x in r.get("redirects", [])}
        for page in r["pages"].values():
            if "revisions" in page:
                asked = red.get(page["title"], page["title"])
                out[back.get(asked, asked)] = page["revisions"][0]["slots"]["main"]["*"]
    return out


def file_info(files, width):
    """File name -> [path, cache key, uploader] (batched imageinfo queries)."""
    out, files = {}, list(dict.fromkeys(f for f in files if f))
    for i in range(0, len(files), 40):
        batch = files[i:i + 40]
        r = wiki({"action": "query", "titles": "|".join("File:" + f for f in batch), "prop": "imageinfo",
                  "iiprop": "url|user", "iiurlwidth": width})["query"]
        back = {n["to"]: n["from"] for n in r.get("normalized", [])}
        for page in r["pages"].values():
            info = (page.get("imageinfo") or [None])[0]
            m = THUMB.match(info["url"]) if info else None
            if not m:
                continue
            name = back.get(page["title"], page["title"]).split(":", 1)[1]
            out[name] = [m.group(1), m.group(2) or "", info.get("user", "")]
    return out


def values(x):
    return list(x.values()) if isinstance(x, dict) else x


def norm(name):
    """Extract names: lower case, no "(co-op)" or "(flare)", no punctuation (same idea as build_map_intel.py)."""
    n = re.sub(r"\s*\((co-?op|flare)\)", "", name.lower())
    return re.sub(r"[^a-z0-9]+", " ", n).strip()


def infobox_image(text):
    m = re.search(r"^\|\s*image\s*=\s*([^\n|]+?)\s*$", text, re.M)
    return m.group(1).strip() if m else None


def extract_files(text):
    """Extractions table rows: (name, file of the first column)."""
    i = text.find("==Extraction")
    if i < 0:
        return []
    tab = text[i:text.find("|}", i)]
    rows = []
    for row in tab.split("\n|-")[1:]:
        f = re.search(r"^!\s*\[\[File:([^|\]]+)", row.strip(), re.M)
        n = re.search(r'^!\s*style="[^"]*"\s*\|\s*(.+)$', row, re.M) or re.search(r"^!(?!\s*\[\[File)\s*(.+)$", row, re.M)
        if f and n:
            name = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", n.group(1))
            name = re.sub(r"<[^>]+>|'{2,}", "", name).split("Note:")[0].strip()
            rows.append((name, f.group(1).strip()))
    return rows


def main():
    intel = json.load(open("src/data/map-intel.json"))["maps"]
    quests = json.load(open("src/data/quests.json"))["quests"]
    index = json.load(open("src/data/items-index.json"))["items"]

    # tarkov.dev: only the records that break the ID rule.
    items = get_json(f"{API}/items")["data"]["items"]
    item_base = {}
    for it in values(items):
        i, link = it["id"], it.get("image512pxLink") or ""
        if link != f"{ASSETS}{i}-512.webp":
            m = re.match(rf"^{re.escape(ASSETS)}(.+)-512\.webp$", link)
            item_base[i] = m.group(1) if m else ""
    tasks = get_json(f"{API}/tasks")["data"]["tasks"]
    task_link = {t["id"]: t.get("taskImageLink") or "" for t in values(tasks) if t.get("taskImageLink") != f"{ASSETS}{t['id']}.webp"}
    traders = get_json(f"{API}/traders")["data"]
    trader_link = {t["id"]: t.get("imageLink") or "" for t in values(traders) if t.get("imageLink") != f"{ASSETS}{t['id']}.webp"}
    mobs = get_json(f"{API}/maps")["data"]["mobs"]
    used = {b["mob"] for m in intel.values() for mode in m.get("bosses", {}).values() for b in mode}
    bosses = {k: v["imagePortraitLink"] for k, v in sorted(mobs.items()) if k in used and v.get("imagePortraitLink")}

    # Wiki: map banners, extract photos, chapter banners.
    map_titles = {m: MAP_PAGE.get(m, m) for m in intel}
    chapter_titles = {q["id"]: CHAPTER_PAGE.get(q["id"], q["title"]) for q in quests}
    pages = wiki_pages(list(map_titles.values()) + list(chapter_titles.values()))
    banner_file, chapter_file, extract_file = {}, {}, {}
    for m, t in map_titles.items():
        text = pages.get(t, "")
        if f := infobox_image(text):
            banner_file[m] = f
        known = {norm(x["name"]): x["name"] for x in intel[m].get("extracts", [])}
        known.update({norm(x["name"]): x["name"] for x in intel[m].get("transits", []) if x.get("name")})
        for name, f in extract_files(text):
            if norm(name) in known:
                extract_file.setdefault(m, {})[known[norm(name)]] = f
    for cid, t in chapter_titles.items():
        if f := infobox_image(pages.get(t, "")):
            chapter_file[cid] = f
    big = file_info(list(banner_file.values()) + list(chapter_file.values()), 640)
    small = file_info([f for d in extract_file.values() for f in d.values()], 240)
    maps_out = {m: big[f] for m, f in banner_file.items() if f in big}
    chapters_out = {c: big[f] for c, f in chapter_file.items() if f in big}
    extracts_out = {m: {n: small[f] for n, f in sorted(d.items()) if f in small} for m, d in sorted(extract_file.items())}

    # Item names that the Bring and Keys cards show -> ID.
    by_name = {}
    for iid, row in index.items():
        by_name.setdefault(row[0].lower(), iid)
    wanted = set()
    loot = json.load(open("src/data/map-loot.json"))["maps"]
    for m in loot.values():
        wanted.update(lock["key"] for lock in m.get("locks", []))
        wanted.update((m.get("keys") or {}).keys())
    tt = json.load(open("src/data/trader-tasks.json"))
    for t in tt["tasks"]:
        for k in t.get("keys") or []:
            wanted.update(k["names"])
        for o in t["objectives"]:
            wanted.update(o.get("bring") or [])
    for q in quests:
        for s in q["steps"]:
            wanted.update(s.get("required_items") or [])
    for m in intel.values():
        for n in m.get("extractNeeds") or []:
            wanted.update(n.get("bring") or [])
    names = {n.lower(): by_name[n.lower()] for n in sorted(wanted) if n.lower() in by_name}

    out = {
        "built_at": datetime.date.today().isoformat(),
        "attribution": "Art © Battlestate Games and its licensors. Image links: tarkov.dev (json.tarkov.dev) and the Escape from Tarkov Wiki "
                       "(CC BY-NC-SA; uploader per file). Exfil is not affiliated with Battlestate Games.",
        "items": dict(sorted(item_base.items())), "tasks": task_link, "traders": trader_link, "bosses": bosses,
        "maps": dict(sorted(maps_out.items())), "chapters": chapters_out, "extracts": extracts_out, "names": names,
    }
    with open("src/data/images.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    n_x = sum(len(d) for d in extracts_out.values())
    print(f"items off-rule {len(item_base)}, tasks {len(task_link)}, traders {len(trader_link)}, bosses {len(bosses)}; "
          f"map banners {len(maps_out)}/{len(intel)}, chapter banners {len(chapters_out)}/{len(quests)}, extract photos {n_x}; "
          f"item names {len(names)}/{len(wanted)}")
    missing = [m for m in intel if m not in maps_out]
    if missing:
        print("no map banner:", ", ".join(missing))


if __name__ == "__main__":
    main()
