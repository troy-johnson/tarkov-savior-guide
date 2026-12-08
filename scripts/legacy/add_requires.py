"""Add dependency links to src/data/quests.json.

Rules:
- A "stage" is a run of consecutive steps that belong to one game sub-task. Game sub-task IDs come from
  szepiz/tarkov-quest-data (sourceQuestId), matched by match_groups.py. The Ticket has no game IDs in that
  source, so its stages are set by hand below, from the wiki and the 2026-12-08 screenshots.
- Steps in one stage can be done in any order. Each stage requires the required steps of the stage before it.
- Overrides: parallel stages seen in game, branch choices, cross-chapter links, shared steps, and the 8-of-9 evidence rule.
"""
import json
import re
import sys

quests_path, groups_path = sys.argv[1], sys.argv[2]
data = json.load(open(quests_path))
groups = json.load(open(groups_path))
Q = {q["id"]: q for q in data["quests"]}


def slug(s):
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))[:60]


def find(qid, title, nth=0):
    hits = [s for s in Q[qid]["steps"] if s["title"] == title]
    if len(hits) <= nth:
        raise SystemExit(f"{qid}: no step #{nth} titled {title!r}")
    return hits[nth]


def renumber(qid):
    for i, s in enumerate(Q[qid]["steps"], 1):
        s["sort_order"] = i


# ---------- data edits needed by the links ----------
fs = Q["falling-skies"]["steps"]
keep = find("falling-skies", "Keep the armored case")
keep["title"] = keep["details"] = "Keep the armored case"
if not any(s["title"] == "Give the armored case to Prapor" for s in fs):
    give = dict(keep, id="falling-skies--give-the-armored-case-to-prapor", title="Give the armored case to Prapor",
                details="Give the armored case to Prapor", is_required=False,
                notes="BRANCH. Does NOT lock Savior. The Ticket then adds a Lighthouse/Lightkeeper recovery path. Mark only one of the two case choices.")
    fs.insert(fs.index(keep) + 1, give)
keep["notes"] = "BRANCH. Keeping costs -0.7 Prapor rep. Mark only one of the two case choices."
renumber("falling-skies")
give = find("falling-skies", "Give the armored case to Prapor")

tk = Q["the-ticket"]["steps"]
# The Prapor recovery path is required when it applies. Put it before "Unlock the armored case".
prapor = [s for s in tk if s["title"].startswith("(Optional) If you gave the case to Prapor")]
for s in prapor:
    s["title"] = s["details"] = s["title"].replace("(Optional) ", "")
    s["id"] = f"the-ticket--{slug(s['title'])}"
    s["is_required"] = True
    tk.remove(s)
unlock = find("the-ticket", "Unlock the armored case")
idx = tk.index(unlock)
tk[idx:idx] = prapor
renumber("the-ticket")

# ---------- stages ----------
TICKET_STAGES = [
    ["Obtain the Experimental signal jammer", ("(Optional) Gain access to The Lab", 0), "(Optional) Obtain the TerraGroup Labs access keycard"],
    ["Obtain the Laboratory master pass", ("(Optional) Gain access to The Lab", 1), "Obtain an RFID card encryption device"],
    ["Hand over 40 Physical Bitcoins to Mechanic", "(Optional) Obtain Bitcoin Farm level 1",
     "(Optional) Obtain 40 Physical Bitcoins to pay for Elektronik's services"],
    # Seen together in game on 2026-12-08.
    ["Collect the RFID card encryption device to activate Kruglov's keycard", "(Optional) Gain access to Streets of Tarkov",
     "(Optional) Access Kruglov's apartment on Streets of Tarkov", "Use the Laboratory master pass to activate Kruglov's keycard",
     "Activate the RFID card from the case", "(Optional) Obtain Solar Power level 1", "(Optional) Obtain a Blank RFID keycard"],
    ["Obtain Intelligence Center level 3", "(Optional) Obtain Folder with intelligence on Norvinsk region facilities",
     "Obtain Transcript of conversation with Ms. A."],
    ["Deliver 8 of the 9 major TerraGroup evidence to Mr. Kerman", "(Optional) Deliver the 36 minor TerraGroup evidence to Mr. Kerman"],
    ["Complete Fence's assignments", "Keep the standing with Fence above 4.0", "Extract through the Friendship Bridge (Co-Op) on Woods",
     "Extract through the Scav Lands (Co-Op) on Reserve",
     "(Optional) PvE: Eliminate 5 PMCs on Interchange in one raid without killing Scavs",
     "(Optional) PvE: Eliminate 5 PMCs on Shoreline in one raid without killing Scavs", "Reach 0.4 standing with BTR Driver"],
    [s["title"] for s in prapor],
]
stage_of = {}
for i, titles in enumerate(TICKET_STAGES):
    for t in titles:
        title, nth = t if isinstance(t, tuple) else (t, 0)
        stage_of[find("the-ticket", title, nth)["id"]] = f"ticket-stage-{i}"
# All optional Terminal steps after "Escape from Tarkov" form one stage.
esc = find("the-ticket", "Escape from Tarkov")
for s in tk[tk.index(esc) + 1:]:
    stage_of[s["id"]] = "ticket-terminal-optional"
# Falling Skies: the two case choices are one stage.
stage_of[keep["id"]] = stage_of[give["id"]] = "fs-case-choice"


def stage_key(qid, steps, i):
    s = steps[i]
    if s["id"] in stage_of:
        return stage_of[s["id"]]
    g = groups.get(s["id"], {}).get("group") if qid != "the-ticket" else None
    if g:
        return g
    # An unmatched optional step joins the stage of the step before it (it is a sub-objective).
    if not s["is_required"] and i > 0:
        return stage_key(qid, steps, i - 1)
    return s["id"]


def runs_of(qid):
    steps = Q[qid]["steps"]
    runs, prev = [], None
    for i, s in enumerate(steps):
        k = stage_key(qid, steps, i)
        if k != prev:
            runs.append([])
            prev = k
        runs[-1].append(s)
    return runs


def required_ids(run):
    return [s["id"] for s in run if s["is_required"]]


# Pairs (first-step title of stage A, first-step title of stage B): B runs in parallel with A (seen in game).
# Steps that only apply after a branch choice (set before the links are built).
CONDITIONAL = {s["id"] for s in prapor}

PARALLEL = {
    "the-unheard": [("Access A.P.'s corporate apartment", "Access the hidden room in A.P.'s apartment")],
    "they-are-already-here": [("Locate the place marked with the Eye of the World on Lighthouse",
                               "Locate the place marked with the Eye of the World on Woods")],
}

for q in data["quests"]:
    qid = q["id"]
    runs = runs_of(qid)
    preds = []
    run_preds = []
    for i, run in enumerate(runs):
        if i > 0:
            req = required_ids(runs[i - 1])
            # A stage that may not apply (branch) cannot be the only link back: keep the links before it too.
            conditional = any(s.get("only_if_done") or s["id"] in CONDITIONAL for s in runs[i - 1])
            preds = (req + run_preds[i - 1]) if (req and conditional) else (req if req else run_preds[i - 1])
        run_preds.append(list(preds))
    for a_title, b_title in PARALLEL.get(qid, []):
        ia = next(i for i, r in enumerate(runs) if r[0]["title"] == a_title)
        ib = next(i for i, r in enumerate(runs) if r[0]["title"] == b_title)
        assert ib == ia + 1, (qid, ia, ib)
        run_preds[ib] = run_preds[ia]
        if ib + 1 < len(runs):
            run_preds[ib + 1] = required_ids(runs[ia]) + required_ids(runs[ib])
    for run, p in zip(runs, run_preds):
        for s in run:
            s["requires"] = list(p)
            s.pop("requires_min", None)
            s.pop("skip_if_done", None)
            s.pop("only_if_done", None)
            s.pop("linked_step_ids", None)
            s.pop("major_evidence", None)

# ---------- cross-chapter and special links ----------
# Falling Skies needs Tour complete (chapter requirement in szepiz/tarkov-quest-data).
tour_last = required_ids(runs_of("tour")[-1])
for s in runs_of("falling-skies")[0]:
    s["requires"] = tour_last

# Case choice: one excludes the other.
keep["skip_if_done"] = [give["id"]]
give["skip_if_done"] = [keep["id"]]

# The Ticket needs the Falling Skies case choice.
for s in runs_of("the-ticket")[0]:
    s["requires_min"] = {"min": 1, "step_ids": [keep["id"], give["id"]]}
for s in prapor:
    s["only_if_done"] = [give["id"]]

# Shared step: the Lab hacking device stash counts for Blue Fire and Boreas.
bf_stash = find("blue-fire", "Stash the local network hacking device in the server room in The Lab")
bo_stash = find("boreas", "Stash the local network hacking device in The Lab server room")
bf_stash["linked_step_ids"] = [bo_stash["id"]]
bo_stash["linked_step_ids"] = [bf_stash["id"]]

# Major evidence: Savior needs 8 of 9.
EVIDENCE = [
    ("accidental-witness", "Locate and obtain Kozlov's evidence"),
    ("batya", "Wait for Lightkeeper to prepare the documents on The Unheard"),
    ("blue-fire", "Obtain the Item #1156 specification"),
    ("boreas", "Ask Mechanic to decode the hard drives"),
    ("the-labyrinth", "Read the Labyrinth facility research report"),
    ("the-unheard", "Study the TerraGroup documentation in A.P.'s office"),
    ("the-unheard", "Locate and obtain the documents on the Blue Ice fuel catalyst research"),
    ("they-are-already-here", "Read the ARRS station specifications"),
    ("the-ticket", "Obtain Transcript of conversation with Ms. A."),
]
ev_ids = []
for qid, title in EVIDENCE:
    s = find(qid, title)
    s["major_evidence"] = True
    ev_ids.append(s["id"])
deliver = find("the-ticket", "Deliver 8 of the 9 major TerraGroup evidence to Mr. Kerman")
deliver["requires_min"] = {"min": 8, "step_ids": ev_ids}
# No single evidence item is required: any 8 of the 9 will do.
deliver["requires"] = [r for r in deliver["requires"] if r not in ev_ids]
transcript = find("the-ticket", "Obtain Transcript of conversation with Ms. A.")
transcript["is_required"] = False
transcript["notes"] = transcript["notes"].replace("MAJOR EVIDENCE for The Ticket (Savior needs 8 of 9).", "").strip() + \
    " Counts toward the 8 of 9 major evidence. Not required on its own."

# Check: every referenced ID exists.
all_ids = {s["id"] for q in data["quests"] for s in q["steps"]}
assert len(all_ids) == sum(len(q["steps"]) for q in data["quests"]), "duplicate IDs"
for q in data["quests"]:
    for s in q["steps"]:
        refs = s["requires"] + s.get("requires_min", {}).get("step_ids", []) + s.get("skip_if_done", []) \
            + s.get("only_if_done", []) + s.get("linked_step_ids", [])
        missing = [r for r in refs if r not in all_ids]
        assert not missing, (s["id"], missing)

data["verified_on"] = "2026-12-08"
json.dump(data, open(quests_path, "w"), indent=2, ensure_ascii=False)
for q in data["quests"]:
    runs = runs_of(q["id"])
    print(f"{q['id']:24} steps {len(q['steps']):3}  stages {len(runs):3}  parallel stages {sum(1 for r in runs if len(required_ids(r)) > 1):3}")
