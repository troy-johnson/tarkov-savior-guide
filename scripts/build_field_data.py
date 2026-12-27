"""Build src/data/field-data.json: map projections, story pins, step images, guide text, and item icons.

Sources (fetched at build time):
- Map projections and image paths: tarkov.dev src/data/maps.json (MIT), https://github.com/the-hideout/tarkov-dev
- Story objective pins: szepiz/tarkov-quest-data api/firstparty/story-marks.json (CC0), at a fixed commit
  (scripts/szepiz.py). Its objective IDs are matched to our steps by title, through the objective wording in
  mapdata/story.json (from tarkov-data-overlay; used only to match, not copied). STORY_MARKS below holds the matches
  that were checked by hand. The Terminal electric panels (mapdata.json interactables) are pins of the pumping
  station step.
- Guide text, location images, item icons: Escape from Tarkov Wiki (CC BY-NC-SA),
  https://escapefromtarkov.fandom.com

Run from the repo root:  python3 -I scripts/build_field_data.py
"""
import difflib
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
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
TDEV_MAPS = "https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json"
# szepiz objective ID -> our step ID (or a list), for objectives whose title does not match a step (checked by hand on 2026-12-09
# against the szepiz chapter order, our step notes, and the wiki). An indented szepiz objective joins its parent's step
# without an entry here.
STORY_MARKS = {
    # The search happens at the outpost, so both steps get its pin.
    "68cd423a99a8769285aa4a30": ["batya--locate-the-gnezdo-outpost", "batya--search-the-gnezdo-outpost"],
    # Our step covers finding and handing over: the pins show where the item is.
    "67e560b517db48126aa3489b": "the-unheard--locate-rzhevsky-s-service-vehicle-and-obtain-his-personal-be",
    # Optional parts of "Locate the traces of the traitors" (same szepiz sub-task).
    "68dbed2b5268b9d311f2d2d2": "batya--locate-the-traces-of-the-traitors",
    "68dbed28d01c49f4ed397cea": "batya--locate-the-traces-of-the-traitors",
    "68dbed24038b894e38a30aa1": "batya--locate-the-traces-of-the-traitors",
    # Our data has no own step for the Shoreline circle; it is part of this step.
    "68fac653495c7aedaef6cd69": "batya--figure-out-how-the-cultists-are-connected-to-the-general",
    # The Ticket, "if you gave the case to Prapor" block.
    "the-ticket-opt-1": "the-ticket--if-you-gave-the-case-to-prapor-find-prapor-s-camp-and-get-th",
    "the-ticket-opt-4": "the-ticket--if-you-gave-the-case-to-prapor-bring-3-terragroup-blue-folde",
    "the-ticket-main-29": "the-ticket--if-you-gave-the-case-to-prapor-bring-3-terragroup-blue-folde",
    "the-ticket-opt-9": "the-ticket--if-you-gave-the-case-to-prapor-fire-a-yellow-flare-at-the-ul",
    # Boreas: our steps are coarser than the game's objectives.
    "69aaf8f00bd9f1f0803617c6": "boreas--read-the-paradigm-shipping-directive",
    "69b2b143b6449f7050b302ed": "boreas--arrange-transport-with-prapor",
    "wiki-boreas-r4c5j1": "boreas--optional-arrange-transport-with-the-btr-driver-instead",
    "wiki-boreas-1f52l8y": "boreas--optional-arrange-transport-with-the-btr-driver-instead",
    "wiki-boreas-7w3mam": "boreas--optional-arrange-transport-with-the-btr-driver-instead",
    "69ba8d651b499fbada0cd5ae": "boreas--board-the-icebreaker",
    "69d4f17c837544d785bbd4ac": "boreas--talk-to-the-scientist-and-obtain-the-engine-room-keycard",
    "69ba8edc64dd474d456ab839": "boreas--talk-to-the-scientist-and-obtain-the-engine-room-keycard",
    "69bab5121a15490f84594dcb": "boreas--talk-to-the-scientist-and-obtain-the-engine-room-keycard",
    "69ba8ef59b8dfa643e494308": "boreas--enter-the-superstructure-and-fight-wedge-s-squad-in-the-crew",
    "69bab557f31c7fb31a72591e": "boreas--break-the-chain-on-the-engine-room-roof-door",
    "69bbfae89ce356593c0e2f47": "boreas--break-the-chain-on-the-engine-room-roof-door",
    "69bbfae89ce356593c0e2f4c": "boreas--open-compartment-c-1",
    "69bbfe405997a15939caf7c4": "boreas--open-compartment-c-1",
    "69bbfeb12980c03df915aa69": "boreas--thaw-the-bridge-hatch",
    "69bbd7d580a1ca5ec83a0da5": "boreas--stash-the-local-network-hacking-device-in-the-lab-server-roo",
    "69ca6719ce155703cfb50cd7": "boreas--talk-to-the-scientist-and-the-btr-driver-to-evacuate-the-sci",
    "wiki-boreas-5zmovy": "boreas--talk-to-the-scientist-and-the-btr-driver-to-evacuate-the-sci",
}
# szepiz interactables (map, label) -> our step ID.
INTERACTABLE_STEPS = {
    ("Terminal", "Repair the Electric Panel"): "the-ticket--optional-figure-out-how-to-restore-power-to-the-pumping-stat",
}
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
    "Woods": "woods", "Icebreaker": "icebreaker", "End of the Line": "end-of-the-line",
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

    # Pins: szepiz story marks, matched to our steps (scripts/szepiz.py match_story).
    story = json.loads(get(szepiz.STORY_TEXT))
    marks = {m["objectiveId"]: m for m in json.loads(get(szepiz.STORY_MARKS))["marks"]}
    mapdata = json.loads(get(szepiz.MAPDATA))
    by_chapter = {}
    for s in steps:
        by_chapter.setdefault(s["quest_id"], []).append(s)
    chapters = [c for c in story["chapters"] if c["id"] in WIKI_PAGES]
    known = {o["id"] for c in chapters for o in c["objectives"]}
    for oid, sids in STORY_MARKS.items():
        for sid in [sids] if isinstance(sids, str) else sids:
            if oid not in known or sid not in {s["id"] for s in steps}:
                print(f"STORY_MARKS entry no longer matches: {oid} -> {sid}")
    found, how = szepiz.match_story(chapters, by_chapter, ratio, STORY_MARKS)
    pins = {}
    for sid, oids in found.items():
        pts = [p for oid in oids if oid in marks for p in szepiz.mark_pins(marks[oid]) if p["map"] in maps]
        if pts:
            pins[sid] = szepiz.dedupe_pins(pts)
    for (m, label), sid in INTERACTABLE_STEPS.items():
        pts = [{"map": m, "floor": i.get("floor"), "x": i["pts"][0]["x"], "z": i["pts"][0]["z"]}
               for i in mapdata.get("added", {}).get("interactables", []) if i["map"] == m and i["label"] == label and i.get("pts")]
        if pts:
            pins[sid] = szepiz.dedupe_pins(pins.get(sid, []) + pts)
    step_by_id = {s["id"]: s for s in steps}
    titles = {o["id"]: (c["id"], o["description"]) for c in chapters for o in c["objectives"]}
    unmatched = [oid for oid in marks if oid not in how]
    print(f"szepiz story marks {len(marks)}: matched {len(marks) - len(unmatched)} "
          f"(title {sum(1 for o in marks if how.get(o) == 'title')}, parent {sum(1 for o in marks if how.get(o) == 'parent')}, "
          f"by hand {sum(1 for o in marks if how.get(o) == 'manual')}); no step for {len(unmatched)}:")
    for oid in unmatched:
        print(f"  {titles.get(oid, ('?', oid))[0]}: {titles.get(oid, ('?', oid))[1]} ({oid})")
    raid_maps = set(maps)
    for sid, pts in pins.items():
        own = szepiz.step_maps(step_by_id[sid].get("map")) & raid_maps
        other = sorted({p["map"] for p in pts} - own)
        if own and other:
            print(f"  pin map differs from the step map: {sid} ({step_by_id[sid].get('map')}) has pins on {', '.join(other)}")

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
            "pins": f"Story pin positions: szepiz/tarkov-quest-data api/firstparty (CC0-1.0), commit {szepiz.REV[:7]} of {szepiz.REV_DATE}.",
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
