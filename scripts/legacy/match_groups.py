"""Match our steps to szepiz/tarkov-quest-data objectives and report the game sub-task (sourceQuestId) per step."""
import difflib
import json
import re
import sys

ours = json.load(open(sys.argv[1]))
ext = {c["id"]: c for c in json.load(open(sys.argv[2]))["chapters"]}
out_path = sys.argv[3]


def norm(s):
    s = s.lower().replace("(optional)", "")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


result = {}
for q in ours["quests"]:
    objs = [o for o in ext[q["id"]]["objectives"] if o.get("sourceQuestId")]
    used = set()
    pos = 0
    for s in q["steps"]:
        best, best_i, best_r = None, None, 0.0
        for i, o in enumerate(objs):
            if i in used:
                continue
            r = difflib.SequenceMatcher(None, norm(s["title"]), norm(o["description"])).ratio()
            r -= 0.002 * abs(i - pos)  # prefer objectives near the current position
            if r > best_r:
                best, best_i, best_r = o, i, r
        if best is not None and best_r >= 0.72:
            used.add(best_i)
            pos = best_i + 1
            result[s["id"]] = {"group": best["sourceQuestId"], "score": round(best_r, 2), "ext": best["description"]}
        else:
            result[s["id"]] = {"group": None, "score": round(best_r, 2), "ext": best["description"] if best else None}

json.dump(result, open(out_path, "w"), indent=1)
total = len(result)
matched = sum(1 for v in result.values() if v["group"])
print(f"matched {matched}/{total}")
for q in ours["quests"]:
    miss = [s["title"] for s in q["steps"] if not result[s["id"]]["group"]]
    print(f"{q['id']:24} unmatched {len(miss)}/{len(q['steps'])}: " + "; ".join(t[:45] for t in miss[:8]))
