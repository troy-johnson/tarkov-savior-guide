"""Build src/data/events.json: current and recent game events from the Escape from Tarkov Wiki "Events" page.

The wiki page lists events newest first, as "== <Name> (<date>) ==" sections with a "Gameplay Changes" list.
Editors keep live events above a banner that says "This section describes past events", and move an event below it
when it ends (edit history, for example "End of Season event end", 2026-12-07). This script reads that split:
sections above the banner are current, sections below it are past. It keeps the current events and the 6 newest past
events. Wiki text is CC BY-NC-SA: keep the attribution, non-commercial use only.

Run from the repo root:  python3 -I scripts/build_events.py
"""
import json
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
OUT = "src/data/events.json"
PAST_BANNER = "describes past events"
# Raid map names as the app uses them (src/lib/maps.ts), and wiki spellings that mean them.
MAPS = {
    "Customs": "Customs", "Factory": "Factory", "Woods": "Woods", "Lighthouse": "Lighthouse", "Shoreline": "Shoreline",
    "Reserve": "Reserve", "Interchange": "Interchange", "Streets of Tarkov": "Streets of Tarkov", "Streets": "Streets of Tarkov",
    "The Lab": "The Lab", "Labs": "The Lab", "Ground Zero": "Ground Zero", "Terminal": "Terminal",
    "The Labyrinth": "The Labyrinth", "Labyrinth": "The Labyrinth", "Icebreaker": "Icebreaker", "End of the Line": "End of the Line",
}


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def plain(text):
    """Wiki markup to plain text: links, bold, templates, and HTML tags."""
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"'{2,}", "", text).strip()


def parse_section(head, body):
    m = re.match(r"(.*?)\s*\(([^()]*\d{4})\)\s*$", head)
    name, date = (m.group(1), m.group(2)) if m else (head, "")
    modes = plain(" ".join(re.findall(r"'''(?:Only a|Not a)vailable in[^\n]*", body)))
    changes = []
    block = body.split("Gameplay Changes", 1)[1] if "Gameplay Changes" in body else ""
    for line in block.splitlines():
        lm = re.match(r"^(\*+)\s*(.*)", line)
        if lm and plain(lm.group(2)):
            changes.append({"level": len(lm.group(1)), "text": plain(lm.group(2))})
        elif line.startswith("=="):
            break
    linked = set(re.findall(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", block))
    maps = sorted({MAPS[x] for x in linked if x in MAPS})
    return {"name": plain(name), "date": date, "modes": modes, "maps": maps, "changes": changes[:14]}


def main():
    query = urllib.parse.urlencode({"action": "parse", "page": "Events", "prop": "wikitext", "format": "json"})
    text = get_json(f"{WIKI_API}?{query}")["parse"]["wikitext"]["*"]
    cut = text.find(PAST_BANNER)
    if cut < 0:
        raise SystemExit("The wiki Events page has no past-events banner; check the page layout before using this data.")
    heads = list(re.finditer(r"^==([^=].*?)==\s*$", text, re.M))
    current, past = [], []
    for i, h in enumerate(heads):
        body = text[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(text)]
        (current if h.start() < cut else past).append(parse_section(h.group(1).strip(), body))
    out = {
        "built_at": time.strftime("%Y-%m-%d", time.gmtime()),
        "source": "https://escapefromtarkov.fandom.com/wiki/Events",
        "attribution": "Events: Escape from Tarkov Wiki contributors (CC BY-NC-SA).",
        "current": current,
        "recent": past[:6],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Wrote {OUT}: {len(current)} current, newest past: {past[0]['name'] if past else 'none'}")


if __name__ == "__main__":
    main()
