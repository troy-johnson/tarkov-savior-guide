"""Build src/data/item-sources.json: how to get each item that a hideout level or a trader quest objective needs.

For each such item: trader barters that give it (trader, loyalty level, what you trade, quest that unlocks the
barter) and hideout crafts that make it (station, level, time, inputs, quest that unlocks the craft).
Sources: json.tarkov.dev regular/barters, crafts, tasks, tasks_en, hideout, hideout_en, items_en, traders, traders_en.
Quest objectives that accept many items ("any medical item") are skipped: only objectives with 3 or fewer items count.
Prices are in src/data/crafts-<mode>.json (scripts/build_crafts.py, which reads this file).

Run from the repo root:  python3 -I scripts/build_sources.py
"""
import json
import time
import urllib.request

UA = {"User-Agent": "tarkov-savior-guide-build/1.0"}
API = "https://json.tarkov.dev/regular"
OUT = "src/data/item-sources.json"


def get_json(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def main():
    barters = get_json(f"{API}/barters")["data"]
    crafts = get_json(f"{API}/crafts")["data"]
    tasks = get_json(f"{API}/tasks")["data"]["tasks"]
    tasks_en = get_json(f"{API}/tasks_en")["data"]
    hideout = get_json(f"{API}/hideout")["data"]
    hen = get_json(f"{API}/hideout_en")["data"]
    ien = get_json(f"{API}/items_en")["data"]
    traders = get_json(f"{API}/traders")["data"]
    ten = get_json(f"{API}/traders_en")["data"]

    item = lambda i: ien.get(f"{i} Name") or i
    trader = lambda i: ten.get(traders.get(i, {}).get("name", "")) or i
    quest = lambda i: (tasks_en.get(tasks[i]["name"]) if i in tasks else None) or None
    station = {s["id"]: hen.get(s["name"]) or s.get("normalizedName") for s in hideout.values()}
    cost = lambda reqs: [{"id": r["item"], "name": item(r["item"]), "count": r.get("count") or 1, **({"tool": True} if (r.get("attributes") or {}).get("tool") else {})}
                         for r in reqs]

    wanted = set()
    for s in hideout.values():
        for lv in s.get("levels", []):
            wanted.update(r["item"] for r in lv.get("itemRequirements", []))
    for t in tasks.values():
        for o in t.get("objectives", []):
            if o["type"] in ("giveItem", "findItem", "plantItem") and 0 < len(o.get("items") or []) <= 3:
                wanted.update(o["items"])

    out = {}
    for b in barters:
        got = b["offeredItem"]["item"]
        if got in wanted:
            out.setdefault(got, []).append({"kind": "barter", "trader": trader(b["trader"]), "tid": b["trader"], "level": b.get("minTraderLevel") or 1,
                                            "gives": b["offeredItem"].get("count") or 1, "cost": cost(b.get("requiredItems", [])),
                                            **({"quest": quest(b["taskUnlock"]), "qid": b["taskUnlock"]} if b.get("taskUnlock") else {})})
    for c in crafts:
        got = c["productItem"]["item"]
        if got in wanted:
            out.setdefault(got, []).append({"kind": "craft", "station": station.get(c["station"], c["station"]), "sid": c["station"], "level": c.get("level") or 1,
                                            "hours": round((c.get("duration") or 0) / 3600, 1), "gives": c["productItem"].get("count") or 1,
                                            "cost": cost(c.get("requiredItems", [])), **({"quest": quest(c["taskUnlock"]), "qid": c["taskUnlock"]} if c.get("taskUnlock") else {})})
    for rows in out.values():
        rows.sort(key=lambda r: (r["kind"], r["level"], len(r["cost"])))
    data = {"built_at": time.strftime("%Y-%m-%d", time.gmtime()), "attribution": "Barters and crafts: tarkov.dev (json.tarkov.dev).",
            "wanted": len(wanted), "items": out}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"Wrote {OUT}: {len(out)} of {len(wanted)} wanted items have a barter or craft")


if __name__ == "__main__":
    main()
