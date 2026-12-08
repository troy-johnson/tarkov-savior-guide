"""Build src/data/field-data.json: map projections, story pins, step images, guide text, and item icons.

Sources (fetched at build time):
- Map projections and image paths: tarkov.dev src/data/maps.json (MIT), https://github.com/the-hideout/tarkov-dev
- Story objective pins: szepiz/tarkov-quest-data mapdata/story.json (pins are CC0),
  https://github.com/szepiz/tarkov-quest-data
- Guide text, location images, item icons: Escape from Tarkov Wiki (CC BY-NC-SA),
  https://escapefromtarkov.fandom.com

Run from the repo root:  python3 -I scripts/build_field_data.py
"""
import difflib
import json
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
TDEV_MAPS = "https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json"
SZEPIZ_STORY = "https://raw.githubusercontent.com/szepiz/tarkov-quest-data/main/mapdata/story.json"
WIKI_PAGES = {
    "tour": "Tour", "falling-skies": "Falling_Skies", "accidental-witness": "Accidental_Witness", "batya": "Batya",
    "blue-fire": "Blue_Fire", "boreas": "Boreas", "the-unheard": "The_Unheard",
    "they-are-already-here": "They_Are_Already_Here", "the-labyrinth": "The_Labyrinth_(story_chapter)",
    "the-ticket": "The_Ticket",
}
# Our map names -> tarkov.dev map keys.
MAP_KEYS = {
    "Ground Zero": "ground-zero", "Customs": "customs", "Factory": "factory", "Interchange": "interchange",
    "The Lab": "the-lab", "Lighthouse": "lighthouse", "Reserve": "reserve", "Shoreline": "shoreline",
    "Streets of Tarkov": "streets-of-tarkov", "Terminal": "terminal", "The Labyrinth": "the-labyrinth",
    "Woods": "woods", "Icebreaker": "icebreaker",
}


def get(url, params=None):
    if params:
        url = url + "?" + urllib.parse.urlencode(params)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read().decode("utf-8")
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))


def wiki(params):
    return json.loads(get(WIKI_API, dict(params, format="json")))


def norm(s):
    s = s.lower().replace("(optional)", "")
    s = re.sub(r"\[\[([^|\]]*\|)?([^\]]*)\]\]", r"\2", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def ratio(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def strip_wiki(text):
    text = re.sub(r"\{\|.*?\|\}", "", text, flags=re.S)  # tables
    text = re.sub(r"<gallery.*?</gallery>", "", text, flags=re.S)
    text = re.sub(r"<li[^>]*>|</li>", "", text)
    for _ in range(3):
        text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(File|Image):[^\]]*\]\]", "", text)
    text = re.sub(r"\[\[([^|\]]*\|)?([^\]]*)\]\]", r"\2", text)
    text = re.sub(r"\[https?://\S+ ([^\]]*)\]", r"\1", text)
    text = re.sub(r"'{2,}", "", text)
    text = re.sub(r"<[^>]+>", "", text)
    lines = [l.strip(" *:") for l in text.splitlines()]
    return "\n".join(l for l in lines if l and not l.startswith(("!", "|", "{", "}", "=")))


def image_urls(files):
    """File names -> direct image URLs (batched imageinfo queries)."""
    out = {}
    files = list(dict.fromkeys(f for f in files if f))
    for i in range(0, len(files), 40):
        batch = files[i:i + 40]
        res = wiki({"action": "query", "titles": "|".join("File:" + f for f in batch), "prop": "imageinfo",
                    "iiprop": "url", "iiurlwidth": 480})
        norm_map = {n["to"]: n["from"] for n in res["query"].get("normalized", [])}
        for page in res["query"]["pages"].values():
            info = (page.get("imageinfo") or [None])[0]
            if not info:
                continue
            title = norm_map.get(page["title"], page["title"])
            name = title.split(":", 1)[1]
            out[name] = {"full": info["url"], "thumb": info.get("thumburl", info["url"])}
            out[name.replace(" ", "_")] = out[name]
    return out


def guide_sections(wikitext):
    """Guide sections: header (objective titles joined by '/') -> {text, files:[(file, caption)]}."""
    m = re.search(r"^==\s*Guide\s*==\s*$(.*?)(?=^==[^=]|\Z)", wikitext, flags=re.S | re.M)
    body = m.group(1) if m else ""
    sections = []
    for sm in re.finditer(r"^(={3,4})\s*(.*?)\s*\1\s*$(.*?)(?=^={2,4}[^=]|\Z)", body, flags=re.S | re.M):
        header, content = sm.group(2), sm.group(3)
        files = []
        for gm in re.finditer(r"<gallery[^>]*>(.*?)</gallery>", content, flags=re.S):
            for line in gm.group(1).splitlines():
                line = line.strip()
                if not line or line.startswith("<"):
                    continue
                parts = line.split("|")
                f = re.sub(r"^(File|Image):", "", parts[0]).strip()
                cap = strip_wiki(parts[-1]) if len(parts) > 1 else ""
                files.append((f, cap))
        for fm in re.finditer(r"\[\[(?:File|Image):([^|\]]+)(?:\|[^\]]*)?\]\]", content):
            if "icon" not in fm.group(1).lower():
                files.append((fm.group(1).strip(), ""))
        sections.append({"header": strip_wiki(header) or header, "titles": [t.strip() for t in strip_wiki(header).split("/")],
                         "text": strip_wiki(content), "files": files})
    return sections


ITEM_CLEAN = [
    (r"^\d[\d,.]*\s+", ""), (r"^FIR\s+", ""), (r"\s*\((consumed|one use|task inventory|quest item[^)]*|radio start)\)", ""),
    (r"\s+level \d+.*$", ""),
]


def item_names(label):
    names = []
    label = re.sub(r"\s*\([^)]*\)", "", label)  # drop notes in parentheses first
    for part in re.split(r"\s+OR\s+|,\s+", label):
        n = part.strip()
        for pat, rep in ITEM_CLEAN:
            n = re.sub(pat, rep, n, flags=re.I).strip()
        if n and not re.search(r"roubles|usd|eur|intelligence center|solar power|level", n, flags=re.I):
            names.append(n)
    return names


def item_icons(names):
    """Item name -> icon file, from the item page infobox (icon= or image=)."""
    out = {}
    names = list(dict.fromkeys(names))
    for i in range(0, len(names), 25):
        batch = names[i:i + 25]
        res = wiki({"action": "query", "titles": "|".join(batch), "prop": "revisions", "rvprop": "content",
                    "rvslots": "main", "redirects": 1})
        q = res["query"]
        alias = {}
        for n in q.get("normalized", []) + q.get("redirects", []):
            alias[n["to"]] = alias.get(n["from"], n["from"])
        for page in q["pages"].values():
            revs = page.get("revisions")
            if not revs:
                continue
            text = revs[0]["slots"]["main"]["*"]
            m = re.search(r"\|\s*icon\s*=\s*([^\n|]+)", text) or re.search(r"\|\s*image\s*=\s*([^\n|]+)", text)
            if m:
                f = re.sub(r"^(File|Image):", "", m.group(1).strip())
                out[alias.get(page["title"], page["title"])] = f
                out[page["title"]] = f
    return out


def main():
    quests = json.load(open("src/data/quests.json"))
    steps = [dict(s, quest_id=q["id"]) for q in quests["quests"] for s in q["steps"]]

    # Maps
    tdev = json.loads(get(TDEV_MAPS))
    maps = {}
    for name, key in MAP_KEYS.items():
        entry = next((m for g in tdev for m in g["maps"] if m.get("key") == key and m.get("projection") == "interactive"), None)
        if not entry:
            continue
        maps[name] = {
            "key": key,
            "transform": entry["transform"],
            "rotation": entry.get("coordinateRotation", 0),
            "bounds": entry.get("svgBounds") or entry["bounds"],
            "svg": entry.get("svgPath"),
            "tiles": entry.get("tilePath"),
            "minZoom": entry.get("minZoom"),
            "maxZoom": entry.get("maxZoom"),
        }

    # Pins: match our steps to szepiz objectives (same chapter) by title.
    story = json.loads(get(SZEPIZ_STORY))
    chapters = {c["id"]: c for c in story["chapters"]}
    pins = {}
    for qid in WIKI_PAGES:
        objs = [o for o in chapters.get(qid, {}).get("objectives", []) if o.get("points")]
        for s in [s for s in steps if s["quest_id"] == qid]:
            best = max(objs, key=lambda o: ratio(s["title"], o["description"]), default=None)
            if best and ratio(s["title"], best["description"]) >= 0.8:
                pins[s["id"]] = [{"map": p["map"], "floor": p.get("floor"), "x": pt["x"], "z": pt["z"]}
                                 for p in best["points"] for pt in p.get("pts", [])[:1] if p.get("map") in maps]

    # Guide text and images per step.
    guide = {}
    all_files = []
    for qid, page in WIKI_PAGES.items():
        text = wiki({"action": "parse", "page": page, "prop": "wikitext"})["parse"]["wikitext"]["*"]
        sections = guide_sections(text)
        for s in [s for s in steps if s["quest_id"] == qid]:
            best, score = None, 0.0
            for sec in sections:
                r = max((ratio(s["title"], t) for t in sec["titles"]), default=0)
                if r > score:
                    best, score = sec, r
            if best and score >= 0.78:
                guide[s["id"]] = {"section": best["header"], "text": best["text"][:1500], "files": best["files"][:8],
                                  "url": f"https://escapefromtarkov.fandom.com/wiki/{page}#" + urllib.parse.quote(best["header"].replace(" ", "_"))}
                all_files += [f for f, _ in best["files"][:8]]

    # Item icons
    labels = {l for s in steps for l in s["required_items"] + s["items_to_obtain"]}
    names = {l: item_names(l) for l in labels}
    icon_files = item_icons([n for ns in names.values() for n in ns])
    # Fallback: many quest items use the file name "<Item> icon.png" and have no icon= in the infobox.
    all_names = [n for ns in names.values() for n in ns]
    missing = [n for n in all_names if n not in icon_files]
    candidates = {n: [f"{n} icon.png", f"{n} Icon.png", f"{n}.png"] for n in missing}
    found = image_urls([c for cs in candidates.values() for c in cs])
    for n, cs in candidates.items():
        hit = next((c for c in cs if c in found), None)
        if hit:
            icon_files[n] = hit
    all_files += list(icon_files.values())
    urls = image_urls(all_files)

    items = {}
    for label, ns in names.items():
        found = [{"name": n, "icon": urls.get(icon_files.get(n, ""), {}).get("thumb"),
                  "wiki": "https://escapefromtarkov.fandom.com/wiki/" + urllib.parse.quote(n.replace(" ", "_"))} for n in ns]
        items[label] = found

    out_steps = {}
    for s in steps:
        g = guide.get(s["id"])
        entry = {}
        if s["id"] in pins and pins[s["id"]]:
            entry["pins"] = pins[s["id"]]
        if g:
            entry["guide"] = {"section": g["section"], "text": g["text"], "url": g["url"],
                              "images": [dict(urls[f], caption=c) for f, c in g["files"] if f in urls]}
        if entry:
            out_steps[s["id"]] = entry

    out = {
        "built_at": time.strftime("%Y-%m-%d"),
        "attribution": {
            "maps": "Map images and projections: tarkov.dev (map images CC BY-NC-SA 4.0, code MIT).",
            "pins": "Story pin positions: szepiz/tarkov-quest-data (CC0).",
            "wiki": "Guide text, location images, and item icons: Escape from Tarkov Wiki contributors, CC BY-NC-SA (fandom.com/licensing).",
        },
        "maps": maps,
        "steps": out_steps,
        "items": items,
    }
    json.dump(out, open("src/data/field-data.json", "w"), indent=1, ensure_ascii=False)
    n_pin = sum(1 for v in out_steps.values() if "pins" in v)
    n_guide = sum(1 for v in out_steps.values() if "guide" in v)
    n_img = sum(1 for v in out_steps.values() if v.get("guide", {}).get("images"))
    n_icon = sum(1 for v in items.values() for i in v if i["icon"])
    print(f"maps {len(maps)}; steps with pins {n_pin}, guide {n_guide}, images {n_img}; item icons {n_icon}/{sum(len(v) for v in items.values())}")


if __name__ == "__main__":
    main()
