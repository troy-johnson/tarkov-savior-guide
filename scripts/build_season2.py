"""Build src/data/season2.json: the Season 2 ("UNTAR Control") modifiers from the Escape from Tarkov Wiki.

The wiki page "Season 2: UNTAR Control" has three tables under "Seasonal Modifiers": Global Modifiers (no points),
Personal Positive Modifiers (they cost points, shown as -1 to -8), and Personal Negative Modifiers (they give points,
+1 to +8). Each row is: icon, name, effect, and (personal tables) points and notes. Nikita Buyanov posted the
official sheet on X on 19 November 2026 and again on 25 December 2026 (https://x.com/nikgeneburn/status/2136418974850035845);
The patch 1.4.0.0 notes (https://telegra.ph/Patch-1400-12-26-2) name the global modifiers but give no point values.

The script stops, and keeps the old JSON, when the parse looks broken: the counts are not 6 / 31 / 25, a name or an
effect is empty, or a point value has the wrong sign. When a name or a point value only differs from CROSS_CHECK (a
second, independent list of names and points taken from a summary of the official sheet), it prints a warning that
lists the differences and still writes the wiki values. Update CROSS_CHECK by hand when BSG changes a value. Wiki text is CC BY-NC-SA: keep the attribution, non-commercial use only.

Run from the repo root:  python3 -I scripts/build_season2.py
"""
import json
import os
import re
import time
import urllib.parse
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
WIKI_API = "https://escapefromtarkov.fandom.com/api.php"
PAGE = "Season_2:_UNTAR_Control"
OUT = "src/data/season2.json"
EXPECTED = {"global": 6, "positive": 31, "negative": 25}
SECTIONS = {"Global Modifiers": "global", "Personal Positive Modifiers": "positive", "Personal Negative Modifiers": "negative"}

# Wiki spellings that differ from the official sheet. "Reps Builders" builds with Ref's currency (GP coins and Lega
# Medals), and the sheet writes "UNTAR" and "PMCs" in capitals.
NAME_FIX = {"Reps Builders": "Ref's Builders", "Untar Control": "UNTAR Control", "Smart Pmcs": "Smart PMCs"}
# The last two are wiki errors against the sheet of 25 December 2026. Remove them when the wiki is right, or when BSG
# changes the values.
TEXT_FIX = {
    "Liga Medals": "Lega Medals",
    "This skills progression": "This skill's progression",
    "Health Regeneration (+1) effect for 500 seconds": "Health Regeneration (+1) effect for 600 seconds",
    "The three items are determined on character creation": "The four items are determined on character creation",
}

# Names and points from a second source (tarkov101.com/perks, which says it checked the in-game character screen on
# 26 December 2026). BSG changed seven point values at launch, so the sheet of 25 December is out of date. Only the
# names and numbers are used, as a check; no text is copied from it.
CROSS_CHECK = {
    "global": {n: 0 for n in ["UNTAR Control", "Tough Times", "Peace Market", "No Insurance", "Supply Shortage", "Smart PMCs"]},
    "positive": {
        "Lockpicker": -1, "Introvert": -1, "Tap, Rack, Roll": -1, "Juice Time": -1, "Diet": -1, "Lucky": -1,
        "Enhanced Secure Container": -2, "Fast Crafting": -2, "Ref's Builders": -2, "Kleptomaniac": -2, "Friend's Extract": -2,
        "Heavyweight": -2, "Sailor's Nostalgia": -2, "Street Tax": -2, "The Tarkov Shooter": -2, "Hypodipsia": -2,
        "Polyphagia": -2, "Sturdy Bones": -2, "Cold-Blooded": -2, "Advanced Hideout": -4, "Peacekeeper's Insurance": -3,
        "Safecracker": -4, "Bushborne": -4, "Sprinter": -4, "Prodigy": -3, "Marathon Runner": -5, "Youth": -6,
        "Hercules": -6, "Thrombophilia": -6, "Average": -8, "Kappa Protocol": -8,
    },
    "negative": {
        "Schizo": 2, "No Repairs": 2, "Loose Tongue": 2, "Three-Fingered": 2, "No Love from Fence": 2, "Zero to Hero": 2,
        "Extrovert": 1, "Shaky Aim": 3, "No Scav Runs": 3, "Coagulopathy": 3, "Deadline": 3, "Well That Hurt!": 1,
        "Polydipsia": 1, "Chronic Fatigue Syndrome": 1, "Third Leg": 1, "Unlucky": 1, "Hemophilia": 2, "Osteoporosis": 2,
        "Dr. Jekyll": 2, "Allergic": 2, "Exhaustion": 4, "Personality Vacuum": 5, "Broken Secure Container": 6,
        "Incompetent": 8, "No Flea Market": 8,
    },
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
    """Wiki markup to plain text. <br/> and list items become line breaks; files (icons) are dropped."""
    # A file link keeps its caption (the last part) unless that part is only a size.
    text = re.sub(r"\[\[File:[^\]]*?([^|\]]*)\]\]", lambda m: "" if re.fullmatch(r"\d+(x\d+)?px|.*\.\w{3,4}", m.group(1)) else m.group(1), text)
    text = re.sub(r"<br\s*/?>", "\n", text)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"'{2,}", "", text)
    lines = [re.sub(r"^\*+\s*", "", ln).strip() for ln in text.replace("\u2019", "'").splitlines()]
    out = "\n".join(ln for ln in lines if ln)
    for a, b in TEXT_FIX.items():
        out = out.replace(a, b)
    return out


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-")


def parse_rows(table):
    """Rows of one wikitable as lists of raw cells. A cell starts with "|" at the start of a line; it can go on over
    more lines (the notes cells hold lists)."""
    rows = []
    for chunk in re.split(r"^\|-\s*$", table, flags=re.M)[1:]:
        cells = []
        for line in chunk.splitlines():
            if line.startswith("|}"):
                break
            if line.startswith("!"):
                cells = None
                break
            if line.startswith("|"):
                cells.append(line[1:])
            elif cells:
                cells[-1] += "\n" + line
        if cells:
            rows.append(cells)
    return rows


def parse_modifiers(wikitext):
    """All modifiers on the page, in wiki order: {id, name, kind, points, effect, note}."""
    out = []
    heads = list(re.finditer(r"^=+\s*(.*?)\s*=+\s*$", wikitext, re.M))
    for i, h in enumerate(heads):
        kind = SECTIONS.get(h.group(1))
        if not kind:
            continue
        body = wikitext[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(wikitext)]
        m = re.search(r"\{\|.*?^\|\}", body, re.S | re.M)
        if not m:
            raise ValueError(f"No table under {h.group(1)}")
        for cells in parse_rows(m.group(0)):
            name = plain(cells[1])
            name = NAME_FIX.get(name, name)
            points = 0
            if kind != "global":
                pm = re.search(r"[+-]?\d+", plain(cells[3]))
                if not pm:
                    raise ValueError(f"No points for {name}")
                points = int(pm.group(0))
            note = plain(cells[4]) if kind != "global" and len(cells) > 4 else ""
            out.append({"id": slug(name), "name": name, "kind": kind, "points": points, "effect": plain(cells[2]), "note": note})
    return out


def check(mods):
    """Signs that the parse is broken: wrong counts, empty names or effects, wrong point signs, duplicate ids.
    The build stops on any of these and keeps the old JSON."""
    problems = []
    for kind, n in EXPECTED.items():
        got = [m for m in mods if m["kind"] == kind]
        if len(got) != n:
            problems.append(f"{kind}: {len(got)} modifiers, expected {n}")
        for m in got:
            if not m["name"] or not m["id"]:
                problems.append(f"{kind}: a modifier has no name")
            if not m["effect"]:
                problems.append(f"{kind}: {m['name']} has no effect text")
            if (kind == "global" and m["points"] != 0) or (kind == "positive" and m["points"] >= 0) or (kind == "negative" and m["points"] <= 0):
                problems.append(f"{kind}: {m['name']} has {m['points']} points, wrong sign for its table")
    ids = [m["id"] for m in mods]
    if len(set(ids)) != len(ids):
        problems.append("duplicate ids")
    return problems


def differences(mods):
    """Names and points that differ from CROSS_CHECK. BSG can change values, so these are only
    warnings: the build still writes the wiki values."""
    diffs = []
    for kind in EXPECTED:
        got = [m for m in mods if m["kind"] == kind]
        want = CROSS_CHECK[kind]
        for name in sorted(set(want) - {m["name"] for m in got}):
            diffs.append(f"{kind}: {name} is not on the wiki page")
        for m in got:
            if m["name"] not in want:
                diffs.append(f"{kind}: {m['name']} is new (not in the cross-check list)")
            elif want[m["name"]] != m["points"]:
                diffs.append(f"{kind}: {m['name']} has {m['points']} points, cross-check says {want[m['name']]}")
    return diffs


def main():
    query = urllib.parse.urlencode({"action": "parse", "page": PAGE, "prop": "wikitext", "format": "json"})
    mods = parse_modifiers(get_json(f"{WIKI_API}?{query}")["parse"]["wikitext"]["*"])
    problems = check(mods)
    if problems:
        raise SystemExit("Season 2 data check failed; kept the old " + OUT + ":\n  " + "\n  ".join(problems))
    diffs = differences(mods)
    if diffs:
        # "::warning::" shows the message on the GitHub Actions run page.
        print(f"::warning::Season 2 values differ from CROSS_CHECK in scripts/build_season2.py ({len(diffs)}). "
              "Writing the wiki values. Check them, then update CROSS_CHECK:\n  " + "\n  ".join(diffs))
    out = {
        "built_at": time.strftime("%Y-%m-%d", time.gmtime()),
        "source": "https://escapefromtarkov.fandom.com/wiki/Season_2:_UNTAR_Control",
        "attribution": "Season 2 modifiers: Escape from Tarkov Wiki contributors (CC BY-NC-SA).",
        "official": "Launch values of 26 December 2026. They differ from Nikita Buyanov's sheet of 25 December. The character screen in game is final.",
        "modifiers": mods,
    }
    # Write a temp file, then rename, so a failed write never leaves a half file.
    with open(OUT + ".tmp", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    os.replace(OUT + ".tmp", OUT)
    counts = ", ".join(f"{sum(m['kind'] == k for m in mods)} {k}" for k in EXPECTED)
    print(f"Wrote {OUT}: {counts}")


if __name__ == "__main__":
    main()
