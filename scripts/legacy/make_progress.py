"""Build a progress import file from the 2026-12-08 in-game screenshots."""
import json
import sys

data = json.load(open(sys.argv[1]))
out_path = sys.argv[2]
NOTE = "From in-game screenshot 2026-12-08."

COMPLETE = {"tour", "falling-skies", "accidental-witness", "blue-fire", "the-labyrinth"}

# Active chapters: titles of the objectives that are still open in game.
# Every step before the first open step is done. Steps from the first open step on stay open.
OPEN = {
    "the-ticket": ["Collect the RFID card encryption device to activate Kruglov's keycard", "Use the Laboratory master pass to activate Kruglov's keycard",
                   "Activate the RFID card from the case", "(Optional) Access Kruglov's apartment on Streets of Tarkov"],
    "batya": ["Figure out how the cultists are connected to the General"],
    "the-unheard": ["Access A.P.'s corporate apartment", "Access the hidden room in A.P.'s apartment"],
    "they-are-already-here": ["Locate the place marked with the Eye of the World on Lighthouse",
                              "Locate the place marked with the Eye of the World on Woods",
                              "Locate the place marked with the Eye of the World on Shoreline"],
    "boreas": ["Locate the equipment under the cellular tower on Woods"],
}
# Cut point: first step in data order that is not done. Default: first open title.
CUT = {"the-ticket": "Collect the RFID card encryption device to activate Kruglov's keycard"}
# Steps before the cut that the screenshots do not confirm. Leave them open.
UNKNOWN = {
    "(Optional) Obtain Solar Power level 1", "(Optional) Obtain a Blank RFID keycard", "(Optional) Obtain Bitcoin Farm level 1",
    # Falling Skies: you kept the case, so the "gave the case to Prapor" path does not apply.
}
SKIP_PREFIX = "(Optional) If you gave the case to Prapor"

rows = []
summary = {}
for q in data["quests"]:
    steps = q["steps"]
    if q["id"] in COMPLETE:
        done = [s for s in steps if s["is_required"]]
    else:
        open_titles = OPEN[q["id"]]
        titles = [s["title"] for s in steps]
        missing = [t for t in open_titles if t not in titles]
        if missing:
            raise SystemExit(f"{q['id']}: no step titled {missing}")
        cut = titles.index(CUT[q["id"]]) if q["id"] in CUT else min(titles.index(t) for t in open_titles)
        done = [s for s in steps[:cut] if s["title"] not in open_titles and s["title"] not in UNKNOWN
                and not s["title"].startswith(SKIP_PREFIX) and not s.get("only_if_done")]
    if q["id"] == "the-unheard":
        done += [s for s in steps if s["title"] == "Investigate A.P.'s apartment"]
    for s in done:
        rows.append({"step_id": s["id"], "status": "done", "current_note": "", "updated_at": "2026-12-08T16:00:00.000Z"})
    req = [s for s in steps if s["is_required"]]
    summary[q["id"]] = f"{sum(1 for s in done if s['is_required'])}/{len(req)} required done"

# Mark the open objectives that the game lists as current.
for q in data["quests"]:
    for s in q["steps"]:
        if s["title"] in OPEN.get(q["id"], []):
            rows.append({"step_id": s["id"], "status": "in_progress", "current_note": NOTE, "updated_at": "2026-12-08T16:00:00.000Z"})

json.dump({"run_id": "shared-savior-run", "exported_at": "2026-12-08T16:00:00.000Z", "progress": rows}, open(out_path, "w"), indent=2)
for k, v in summary.items():
    print(f"{k:24} {v}")
print("rows:", len(rows))
