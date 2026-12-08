"""One-time build: old tarkov_savior_quests.json + 2026-12 corrections -> src/data/quests.json."""
import json
import re
import sys

src_path, out_path = sys.argv[1], sys.argv[2]
old = {q["quest_id"]: q["steps"] for q in json.load(open(src_path))}

FANDOM = "https://escapefromtarkov.fandom.com/wiki"
TRADERS = {"Prapor", "Therapist", "Skier", "Mechanic", "Ragman", "Jaeger", "Fence", "Lightkeeper", "BTR Driver", "Peacekeeper", "Ref"}
HIDEOUT = {"Intelligence Center", "Workbench", "Solar Power", "Bitcoin Farm"}
RAID_MAPS = ["Ground Zero", "Customs", "Factory", "Interchange", "The Lab", "Labs", "Lighthouse", "Reserve", "Shoreline",
             "Streets of Tarkov", "Terminal", "The Labyrinth", "Woods", "Icebreaker"]


def infer_type(title, mapname, time_gate):
    t = title.lower()
    if time_gate:
        return "wait"
    if mapname in HIDEOUT:
        return "hideout"
    if mapname in TRADERS or any(x.strip() in TRADERS for x in mapname.split(",")):
        return "handover" if t.startswith("hand over") or "bring " in t else "trader"
    if any(m in mapname for m in RAID_MAPS):
        return "raid"
    if t.startswith("hand over"):
        return "handover"
    if t.startswith("read") or t.startswith("study"):
        return "intel"
    if t.startswith("reach") or t.startswith("eliminate") or t.startswith("obtain intelligence"):
        return "raid" if t.startswith("eliminate") else "hideout"
    return "trader"


def slug(s):
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))[:60]


def S(title, map="", type=None, req=None, wait="", need=(), get=(), notes=""):
    """Author a step by hand."""
    optional = title.startswith("(Optional)")
    return {
        "title": title,
        "map": map,
        "step_type": type or infer_type(title, map, wait),
        "is_required": (not optional) if req is None else req,
        "time_gate": wait,
        "required_items": list(need),
        "items_to_obtain": list(get),
        "notes": notes,
    }


def from_old(qid):
    out = []
    for s in old[qid]:
        m = s["map_or_module"].replace("Wooeds", "Woods")
        if m == "Labs":
            m = "The Lab"
        out.append(S(s["step"], m, wait=s["time_gate"], need=s["required_items"], get=s["items_to_obtain"], notes=s["notes"]))
    return out


def patch(steps, match, **changes):
    """Apply changes to every step whose title contains `match`. Fail loudly if none match."""
    hits = [s for s in steps if match in s["title"]]
    if not hits:
        raise SystemExit(f"patch: no step matches {match!r}")
    for s in hits:
        for k, v in changes.items():
            if k == "add_notes":
                s["notes"] = (s["notes"] + " " + v).strip()
            else:
                s[k] = v
        if "map" in changes or "time_gate" in changes:
            s["step_type"] = changes.get("step_type") or infer_type(s["title"], s["map"], s["time_gate"])
    return hits


def insert_after(steps, match, new_steps):
    idx = next(i for i, s in enumerate(steps) if match in s["title"])
    steps[idx + 1:idx + 1] = new_steps


MAJOR = "MAJOR EVIDENCE for The Ticket (Savior needs 8 of 9)."

# ---------------- Tour ----------------
tour = from_old("tour")
patch(tour, "Escape Ground Zero", notes="Extract through Klimov Street.")
for m in ["Interchange", "Customs", "Factory", "Woods", "Shoreline"]:
    patch(tour, f"Survive and extract from {m}", title=f"Survive and extract from {m}, or visit it 3 times",
          notes="The 'visit 3 times' option came in patch 1.0.4.0.")
patch(tour, "Hand over 20,000 USD to Mechanic", title="Hand over 8,000 USD to Mechanic", required_items=["8,000 USD"],
      notes="Unlocks Lighthouse.")
patch(tour, "(Optional) Collect the required 20,000 USD", title="(Optional) Collect the required 8,000 USD", map="Mechanic")
patch(tour, "(Optional) Find any 5 items in raid from the building", map="Any map")
patch(tour, "(Optional) Find any 2 weapons in raid", map="Any map")
patch(tour, "(Optional) Find 5 PMC dogtags in raid", map="Any map")
patch(tour, "(Optional) Obtain a keycard or access codes", map="The Lab")
patch(tour, "Search the top management offices", add_notes="Office O21.")
patch(tour, "Locate the escape path through the drainage", add_notes="Sewage Conduit extract.")

# ---------------- Falling Skies ----------------
fs = from_old("falling-skies")
patch(fs, "Locate the fallen plane", notes="East side of Woods.")
patch(fs, "Retrieve the flash drive from one of the G-Wagon", notes="G-Wagon near the Tunnel extract. Must be found in raid.")
patch(fs, "Wait for information from Prapor")[0]["time_gate"] = "30 min"
patch(fs, "Retrieve the plane's flight recorder", items_to_obtain=["Flight recorder"], notes="Must be found in raid.")
patch(fs, "Leave the flight recorder", notes="Destroyed room of the island house.", required_items=["Flight recorder"])
for t in ["Hand over 3 found in raid Rechargeable", "Hand over 5 found in raid Printed", "Hand over 2 found in raid Toolsets"]:
    patch(fs, t, map="Prapor")
patch(fs, "Hand over 2 found in raid Toolsets", required_items=["2 FIR Toolset"])
patch(fs, "Hand over the flight crew's transcript", notes="Chairman's house on Shoreline. Must be found in raid. Reward 300k RUB.")
patch(fs, "Hand over Elektronik's secure flash drive", notes="Chairman's house on Shoreline. Must be found in raid.")
fs[[i for i, s in enumerate(fs) if s["title"] == "Wait for information from Prapor"][-1]]["map"] = "Prapor"
patch(fs, "Retrieve the armored case", map="Woods", items_to_obtain=["Armored case"],
      notes="Behind the plane cockpit on Woods. Must be found in raid.")
patch(fs, "(Optional) Find any additional clues", map="Woods", items_to_obtain=["Note from Mr. Kerman"])
patch(fs, "Keep the armored case", step_type="trader",
      notes="BRANCH. Keeping costs -0.7 Prapor rep. Giving it to Prapor does NOT lock Savior: The Ticket adds a Lighthouse/Lightkeeper recovery path. The choice also changes the Boreas transport cost.")

# ---------------- Accidental Witness ----------------
aw = from_old("accidental-witness")
patch(aw, "Figure out where Kozlov lived", notes="White car with writing, dorm courtyard.")
patch(aw, "Locate Kozlov's hideout", notes="Shoreline west village, house 3.")
patch(aw, "Locate and obtain Kozlov's evidence", items_to_obtain=["Audio tape with incriminating evidence"],
      notes=f"Flower bed at Kozlov's hideout. {MAJOR}")
patch(aw, "Locate Anastasia's apartment", notes="Chekannaya 13, 2nd floor mailbox.")
patch(aw, "Search the ambush spot", notes="Bicycle next to the dorms.")

# ---------------- Batya ----------------
ba = from_old("batya")
patch(ba, "Locate the traces of the BEAR special squad", map="Customs, Woods, Reserve, or Lighthouse",
      notes="Start: Customs Scav base mattress, Reserve radome, Shoreline bunker, or the rock at the Woods USEC camp.")
patch(ba, "(Optional) Locate and obtain a keepsake", map="Woods")
patch(ba, "Locate the Carousel outpost", notes="ULTRA mall, across from the IDEA checkout.")
patch(ba, "Locate the Gnezdo outpost", notes="East of ULTRA.")
patch(ba, "Locate the ambush spot", notes="Near the ZB-016 extract.")
patch(ba, "Contact the Bogatyr squad", notes="Radio frequency 35.70, code 27.893.2000.")
patch(ba, "Gain access to Lightkeeper",
      notes="'To the Light' chain was reworked in 1.1.5.0: needs Lighthouse unlocked, LL3 with all traders except Fence and Ref, Fence rep >= 2.0, then ask Mechanic.")
patch(ba, "Wait for Voevoda to reach out", time_gate="6-12 h", notes="Wiki value; story timers were cut in 1.0.4.0.")
for t in ["Reach the Light Machine", "Reach the Assault Rifles", "Reach the Stress", "Reach the Strength"]:
    patch(ba, t, map="", step_type="hideout")
patch(ba, "Eliminate any 15 targets without dying", map="Any map", step_type="raid")
patch(ba, "Eliminate 4 PMC operatives without dying", map="Any map", step_type="raid")
patch(ba, "Locate the traces of the traitors", notes="Lighthouse BEAR camp. Prapor's camp area moved in the 1.1.5.0 Lighthouse rework.")
patch(ba, "Figure out how the cultists are connected", map="Shoreline, Woods, Customs, or Reserve",
      notes="Photo: Shoreline island house. Note: Prapor's men left orders in the cultist circles (Customs, Reserve, Woods).")
insert_after(ba, "Figure out how the cultists are connected", [
    S("(Optional) Investigate the cultist circle on Customs", "Customs"),
    S("(Optional) Investigate the cultist circle on Reserve", "Reserve"),
    S("(Optional) Investigate the cultist circle on Woods", "Woods"),
])
patch(ba, "Talk to Lightkeeper", notes=f"Pick up the report in a new raid, in Lightkeeper's locked area on a red crate. {MAJOR}")
patch(ba, "Wait for Lightkeeper to prepare the documents", time_gate="6 h", map="Lightkeeper")

# ---------------- Blue Fire (rewritten; old data was a copy of Batya) ----------------
bf = [
    S("Read the EMERCOM leaflet or the Note by Item #1156", "Woods, Interchange, or The Labyrinth", "intel",
      notes="Start: Woods EMERCOM container, Interchange tents, ULTRA EMERCOM unit, or The Labyrinth."),
    S("Talk to Mechanic about the EMP blast", "Mechanic"),
    S("(Optional) Gain access to Mechanic", "Mechanic"),
    S("Locate and obtain the unknown device fragment", "Streets of Tarkov",
      need=["Car dealership closed section key OR Mysterious room marked key"], get=["Unknown device fragment"],
      notes="LexOs closed section (claymores) or the Chekannaya 13 marked room. Must be found in raid."),
    S("Hand over the device fragment to Mechanic", "Mechanic", "handover", need=["Unknown device fragment"]),
    S("Stash the local network hacking device in the server room in The Lab", "The Lab",
      need=["Local network hacking device"], notes="Mechanic mails the device. Completes automatically if done in Boreas."),
    S("Talk to Mechanic", "Mechanic"),
    S("Keep the fragment of Item #1156, or hand it to Mechanic", "Mechanic",
      notes="BRANCH. Keep = 'Better Served' achievement. Hand over = 1,500,000 RUB. The wiki lists no effect on the endings."),
    S("Find a lead on Item #1156", "Ground Zero, Lighthouse, or The Lab", get=["Note mentioning Item #1156"],
      notes="Ground Zero level 21+ office 4 (science office key), Lighthouse north chalet, or Lab office O22. Must be found in raid."),
    S("Investigate the Rus Post office", "Streets of Tarkov",
      get=["Rus Post audio tape 11.05 / 001", "Rus Post audio tape 11.05 / 002", "Rus Post audio tape 11.05 / 003"],
      notes="Listen to all 3 tapes. Must be found in raid."),
    S("Locate the Rus Post car", "Streets of Tarkov", need=["Rus Post car key"],
      notes="The key always spawns by the back-right wheel."),
    S("Obtain the Item #1156 specification", "Streets of Tarkov", get=["Item #1156 specification"],
      notes=f"Back of the Rus Post car. Must be found in raid. {MAJOR}"),
]

# ---------------- Boreas (new in 1.0.5.0, 25 May 2026) ----------------
bo = [
    S("Find the Paradigm Shipping poster, or check the distress signal on the radio", "Intelligence Center", "hideout",
      need=["Intelligence Center level 3 (radio start)"], notes="Chapter added in 1.0.5.0. Icebreaker is a PvE location for 1-3 players."),
    S("Ask Mechanic about the distress signal", "Mechanic"),
    S("Locate the equipment under the cellular tower on Woods", "Woods",
      notes="North-west part of Woods, near the Scav bunker."),
    S("Repair the equipment under the cellular tower on Woods", "Woods", need=["Toolset (consumed)"]),
    S("Report to Mechanic", "Mechanic"),
    S("Read the Paradigm Shipping directive", "Lighthouse", get=["Paradigm Shipping directive"],
      notes="Freight yard warehouse. Must be found in raid."),
    S("Tell Mechanic about the directive", "Mechanic"),
    S("Arrange transport with Prapor", "Prapor", "handover", need=["AMG-10 fluid (quest item, from Reserve)"],
      notes="Gave case to Prapor: AMG-10 only. Kept case: also 3 FIR Military power filters. Falling Skies not done: 30 kills on Reserve + yellow flare at the Woods transit on Reserve + AMG-10."),
    S("(Optional) Arrange transport with the BTR Driver instead", "BTR Driver",
      notes="The Price of Independence done: go to the Hideout, then the BTR. Choose Your Friends Wisely done: 200 7.62x54R BT gzh + burn Skier's docs on Customs + 15 kills at smuggler bases. Neither: 10 kills at smuggler bases."),
    S("Board the Icebreaker", "Icebreaker", need=["Sudak-Tudak marine repair kit (one use)"],
      notes="Transit from Shoreline or Lighthouse. Kit required since 1.1.5.0; first kit from Ragman's 'Pay the Fare!'. Leaving needs a green flare and about 2,500 EUR."),
    S("Talk to the scientist and obtain the engine room keycard", "Icebreaker", get=["Engine room keycard"],
      notes="Medical room, level 1."),
    S("Break the chain on the engine room roof door", "Icebreaker", need=["SZ-1 explosive charge"],
      notes="Buy the SZ-1 from Prapor LL1."),
    S("Enter the superstructure and fight Wedge's squad in the crew quarters", "Icebreaker"),
    S("Ask Mechanic for help with the door code", "Mechanic"),
    S("Stash the local network hacking device in The Lab server room", "The Lab", need=["Local network hacking device"],
      notes="Completes automatically if done in Blue Fire."),
    S("Open compartment C-1", "Icebreaker", need=["C-1 keycard"], notes="Door code 3-1-2-2-2-0."),
    S("Thaw the bridge hatch", "Icebreaker", need=["BBQ-S43 gas torch"], notes="Torch is in the kitchen, level 3."),
    S("Obtain the 3 hard drives from compartment C-1", "Icebreaker", get=["3 Icebreaker hard drives"],
      notes="Must be found in raid."),
    S("Rescue the icebreaker captain", "Icebreaker"),
    S("Ask Mechanic to decode the hard drives", "Mechanic", "handover",
      need=["3 FIR Ultralink satellite module", "4 FIR Memento server RAM module", "2 FIR IBX Gigachad crypto processor"],
      get=["Icebreaker archive data"], notes=f"Archive data arrives by mail. {MAJOR} Boreas is the 9th item, so it is optional if you have the other 8."),
    S("Complete 'Hangover' and eliminate 20 targets on Icebreaker", "Icebreaker"),
    S("Hand over evacuation supplies to the BTR Driver", "BTR Driver", "handover",
      need=["5 respirators or gas masks", "2 class 5+ plates for Kirasa-N", "1 Kirasa-N"]),
    S("Talk to the scientist and the BTR Driver to evacuate the scientist", "BTR Driver"),
]

# ---------------- The Unheard ----------------
un = from_old("the-unheard")
patch(un, "Learn more about TerraGroup's activities", notes="Start: Note with ramblings about the Purification (Streets TerraGroup security post/office or Ground Zero level 21+ office 4).")
patch(un, "Locate and obtain the documents on the Blue Ice", items_to_obtain=["Fuel catalyst test report", "Burnt document"],
      notes=f"TerraGroup storage room. {MAJOR}")
patch(un, "Wait for the news from Elektronik", time_gate="6-12 h", map="Mechanic", notes="About 1.5 h if you already met Kerman.")
patch(un, "Integrate the tech files", notes="Craft the Reprogrammed keycard (Green). Blue and Red are decoys.")
patch(un, "Study the TerraGroup documentation", items_to_obtain=["Document mentioning the Warden"],
      notes=f"Hidden room, Cardinal apartment 1. {MAJOR}")
patch(un, "Learn more about the \"fuel\"", map="Factory")
patch(un, "Read the transcript of Rzhevsky's", map="Intelligence Center")

# ---------------- They Are Already Here ----------------
ta = from_old("they-are-already-here")
patch(ta, "Locate a place connected to the Eye", notes="Start: Note about the Eye of the World (Customs 314, Reserve marked rooms, Woods marked circle, or Shoreline island house).")
patch(ta, "Locate and neutralize 2 Cultist priests", title="Locate and neutralize 1 Cultist priest",
      notes="Reduced from 2 to 1 in patch 1.0.4.0.")
patch(ta, "(Optional) Obtain the key to the apartment", map="Lighthouse", items_to_obtain=["Cult victim's apartment key"])
patch(ta, "(Optional) Gain access to Mechanic", map="Mechanic")
patch(ta, "Investigate the cultists' house marked", map="Woods", required_items=[], notes="Dilapidated village.")
patch(ta, "Repair the Sordi tower", required_items=["Toolset (consumed)"])
patch(ta, "Restore the ARRS station to backup settings",
      notes="WARNING: do this BEFORE you collect the flash drive, or you lose the ARRS major evidence. Button under the table. Only 1 player per raid.")
patch(ta, "Collect the flash drive from the ARRS station", notes="Only AFTER the backup-settings restore.")
patch(ta, "Read the ARRS station specifications", map="Mechanic", step_type="intel",
      notes=f"Arrives by mail; read in the Handbook. {MAJOR}")

# ---------------- The Labyrinth ----------------
la = from_old("the-labyrinth")
patch(la, "(Optional) Ask Therapist", map="Therapist")
patch(la, "Wait for Jaeger to gather the keycards", time_gate="12-24 h", map="Jaeger",
      notes="Jaeger mails 2 Labrys access keycards; more by barter.")
for s in la:
    if s["map"] == "Shoreline" and not any(k in s["title"] for k in ["entrance", "research report"]):
        s["map"] = "The Labyrinth"
patch(la, "Figure out what happened to the BEAR squad", required_items=["Knossos LLC facility key", "Labrys access keycard"],
      notes="Transit is in the Shoreline resort west wing basement.")
patch(la, "(Optional) Locate the entrance to the underground", map="Shoreline")
patch(la, "Read the Labyrinth facility research report", notes=f"Shoreline pier drain pipe. {MAJOR}")
patch(la, "Hand over the audio tape to Jaeger", notes="Reward 500k RUB and an AXMC.")

# ---------------- The Ticket ----------------
tk = from_old("the-ticket")
patch(tk, "Wait for Mr. Kerman to reach out", time_gate="2-6 h")
patch(tk, "Wait for a response from Mechanic", time_gate="6-12 h")
patch(tk, "Wait for Mr. Kerman's trusted contact", time_gate="12-24 h", map="Fence")
patch(tk, "Unlock the armored case", step_type="hideout")
patch(tk, "Obtain the \"Ticket\"", map="Workbench")
patch(tk, "Read the instructions from the armored case", map="Workbench", step_type="intel",
      items_to_obtain=["Kruglov's RFID keycard", "RFID card manual"])
patch(tk, "Accept Mr. Kerman's offer", notes="POINT OF NO RETURN. Refusing sends you to the Survivor ending.")
patch(tk, "(Optional) Obtain a Blank RFID keycard", map="Any map")
patch(tk, "(Optional) Gain access to The Lab", map="The Lab")
patch(tk, "(Optional) Obtain the TerraGroup Labs access keycard", map="Any map")
patch(tk, "Activate the RFID card from the case", map="Intelligence Center", step_type="hideout")
patch(tk, "Obtain the Laboratory master pass", notes="Safe in Kruglov's office R22. Black keycard needs 2+ uses. Must be found in raid; move it to the quest inventory.")
patch(tk, "Obtain an RFID card encryption device", notes="Designed to fail. Spend 30+ min total in The Lab, then Kerman contacts you.")
patch(tk, "(Optional) Obtain 40 Physical Bitcoins", map="Any map")
patch(tk, "Collect the RFID card encryption device", notes="Elektronik's apartment, under the living room coffee table. Must be found in raid.")
patch(tk, "Agree to find dirt on TerraGroup", notes="POINT OF NO RETURN. Refusing sends you to the Fallen ending.")
patch(tk, "Obtain Folder with intelligence on Norvinsk", is_required=False,
      title="(Optional) Obtain Folder with intelligence on Norvinsk region facilities",
      notes="NOT VERIFIED: this step is not in the current wiki text for The Ticket (checked 2026-12-07).")
patch(tk, "Obtain Transcript of conversation with Ms. A.", required_items=["TerraGroup Labs keycard (Black)"],
      notes=f"Cardinal apartment bedroom safe. Black keycard use is not consumed. {MAJOR}")
patch(tk, "Deliver the 8 major TerraGroup evidence", title="Deliver 8 of the 9 major TerraGroup evidence to Mr. Kerman",
      required_items=["Intelligence Center level 3"],
      notes="Handing in 2 or fewer leads to the Debtor ending. Missed the ARRS evidence? The Ticket adds a 'second chance from Mr. Kerman' step (wiki has no detail).")
patch(tk, "(Optional) Deliver the 32 minor", title="(Optional) Deliver the 36 minor TerraGroup evidence to Mr. Kerman",
      notes="Deliver minor evidence BEFORE you confirm the major evidence. It cannot be handed in after.")
patch(tk, "Confirm with Mr. Kerman", items_to_obtain=["Secure container Alpha-1 with TerraGroup evidence"])
patch(tk, "Keep the standing with Fence above 4.0", notes="Do not kill Scavs or the Goons during Fence's assignments.")
patch(tk, "Extract through the Friendship Bridge", notes="PvP only.")
patch(tk, "Extract through the Scav Lands", notes="PvP only.")
insert_after(tk, "Extract through the Scav Lands", [
    S("(Optional) PvE: Eliminate 5 PMCs on Interchange in one raid without killing Scavs", "Interchange",
      notes="PvE replacement for the Woods co-op extract."),
    S("(Optional) PvE: Eliminate 5 PMCs on Shoreline in one raid without killing Scavs", "Shoreline",
      notes="PvE replacement for the Reserve co-op extract."),
])
patch(tk, "Reach 0.4 standing with BTR Driver",
      notes="Complete 'The Price of Independence'. Completing 'Choose Your Friends Wisely' ENDS the Savior route.")
insert_after(tk, "Reach 0.4 standing with BTR Driver", [
    S("Tell Fence the assignment is complete", "Fence", get=["Flash drive with Mr. Kerman's hash codes"]),
    S("Obtain Solar Power level 1", "Solar Power", "hideout"),
    S("Craft the Reprogrammed RFID keycard with Mr. Kerman's hash codes", "Intelligence Center", "hideout",
      need=["Flash drive with Mr. Kerman's hash codes", "Solar Power level 1"]),
])
swipes = patch(tk, "Swipe the keycard at the intercom reader")
swipes[0]["notes"] = "Intercom at the south-east watchtower."
swipes[-1]["required_items"] = ["Reprogrammed RFID keycard with Mr. Kerman's hash codes", "Secure container Alpha-1 (task inventory)"]
swipes[-1]["notes"] = "Between 21:00 and 06:00. Take the left road; do not draw a weapon or leave the road."
patch(tk, "(Optional) Drain the water in the pumping station",
      notes="Repair the electrical panels first; a Toolset gives a guaranteed repair (3 spawn on the map).")
patch(tk, "(Optional) Reach the evacuation area at the pier", notes="3 minutes from opening the pier door to the Zubr Boat extract.")
patch(tk, "Escape from Tarkov", notes="Dying on Terminal reverts you to before Terminal; Kerman mails a new Alpha-1.")
insert_after(tk, "Unlock the armored case", [
    S("(Optional) If you gave the case to Prapor: find Prapor's camp and get the Note from Prapor's men", "Lighthouse",
      notes="Prapor's camp moved in the 1.1.5.0 Lighthouse rework."),
    S("(Optional) If you gave the case to Prapor: bring 3 TerraGroup Blue Folders to Lightkeeper", "Lightkeeper",
      need=["3 TerraGroup 'Blue Folders' materials"]),
    S("(Optional) If you gave the case to Prapor: fire a yellow flare at the ULTRA main entrance", "Interchange",
      need=["Yellow signal flare"]),
    S("(Optional) If you gave the case to Prapor: eliminate 15 targets on Interchange in one raid", "Interchange",
      notes="Lightkeeper then returns the case. You need an empty special slot."),
])

# In game (2026-12-08), "Activate the RFID card from the case" is open together with the encryption device
# and master pass objectives. Move it, with its optional helpers, after "Use the Laboratory master pass".
_move = [s for s in tk if s["title"] in ("Activate the RFID card from the case", "(Optional) Obtain Solar Power level 1",
                                          "(Optional) Obtain a Blank RFID keycard")]
assert len(_move) == 3
for s in _move:
    tk.remove(s)
_move[0]["notes"] = "Craft at Intelligence Center level 1. In game this stays open until you have the encryption device and the master pass."
insert_after(tk, "Use the Laboratory master pass to activate Kruglov's keycard", _move)

chapters = [
    ("tour", "Tour", tour, "Unlock the traders and maps, find the Terminal intercom, and reach The Lab."),
    ("falling-skies", "Falling Skies", fs, "Recover the plane's flight data and the armored case. Keep it or give it to Prapor."),
    ("accidental-witness", "Accidental Witness", aw, "Follow Kozlov's trail across Customs, Streets, and Shoreline to the incriminating audio tape."),
    ("batya", "Batya", ba, "Track the Bogatyr BEAR squad, contact Voevoda, and get the agent network report through Lightkeeper."),
    ("blue-fire", "Blue Fire", bf, "Trace Item #1156 through Mechanic, The Lab server room, and the Rus Post office on Streets."),
    ("boreas", "Boreas", bo, "Board the Icebreaker, rescue the crew, and decode the archive data. Added in 1.0.5.0."),
    ("the-unheard", "The Unheard", un, "Follow A.P. and the Blue Ice catalyst across The Lab, Factory, Shoreline, and Streets."),
    ("they-are-already-here", "They Are Already Here", ta, "Follow the Eye of the World and reset ARRS Station 14-4 KORD on Interchange."),
    ("the-labyrinth", "The Labyrinth", la, "Enter the facility under the Shoreline resort and recover the research report."),
    ("the-ticket", "The Ticket", tk, "Work with Kerman, hand in the evidence, finish Fence's tasks, and escape through the Terminal."),
]
pages = {"the-labyrinth": "The_Labyrinth_(story_chapter)"}

quests = []
for order, (qid, title, steps, summary) in enumerate(chapters, 1):
    seen = {}
    for i, s in enumerate(steps, 1):
        base = f"{qid}--{slug(s['title'])}"
        seen[base] = seen.get(base, 0) + 1
        s["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"
        s["sort_order"] = i
        s["details"] = s["title"]
    quests.append({
        "id": qid, "title": title, "storyline": "Storyline", "sort_order": order, "summary": summary,
        "source_urls": [f"{FANDOM}/{pages.get(qid, title.replace(' ', '_'))}"],
        "steps": [{k: s[k] for k in ["id", "sort_order", "title", "details", "step_type", "map", "is_required",
                                      "time_gate", "required_items", "items_to_obtain", "notes"]} for s in steps],
    })

json.dump({"verified_on": "2026-12-08", "game_patch": "1.3.5.1", "quests": quests}, open(out_path, "w"), indent=2, ensure_ascii=False)
for q in quests:
    print(q["id"], len(q["steps"]), sum(s["is_required"] for s in q["steps"]))
