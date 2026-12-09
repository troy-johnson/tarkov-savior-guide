"""Keep a daily flea price history for the price charts on the Items and Profit tabs.

tarkov.dev keeps at most 30 days of history in its live API, and json.tarkov.dev has no history. This script runs
after build_items.py in the nightly refresh. It adds one file per day per game mode with the flea 24 h average of
every item in src/data/prices-<mode>.json, and keeps the last KEEP_DAYS days:

- public/history/<mode>/index.json: {"ids": [...], "dates": [...]}. The id list only grows, so old day files stay valid.
- public/history/<mode>/<date>.json: {"d": date, "p": [price per id position, 0 when there is no price]}.

The app loads these files only when a chart opens. Prices: tarkov.dev (json.tarkov.dev).

Run from the repo root:
    python3 -I scripts/build_price_history.py              # today's prices from src/data/prices-<mode>.json
    python3 -I scripts/build_price_history.py --seed-git   # also add the days found in the git history of those files
"""

import json
import os
import subprocess
import sys

KEEP_DAYS = 84
OUT = "public/history"


def write(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    os.replace(tmp, path)


def add_day(mode, prices_file):
    """Add (or replace) the day of `prices_file`. Returns the date."""
    day = prices_file.get("updated_at", prices_file.get("built_at", ""))[:10]
    if len(day) != 10:
        raise SystemExit(f"{mode}: the price file has no date")
    folder = f"{OUT}/{mode}"
    os.makedirs(folder, exist_ok=True)
    index_path = f"{folder}/index.json"
    index = json.load(open(index_path)) if os.path.exists(index_path) else {"ids": [], "dates": []}
    pos = {k: i for i, k in enumerate(index["ids"])}
    for k in sorted(prices_file["prices"]):
        if k not in pos:
            pos[k] = len(index["ids"])
            index["ids"].append(k)
    p = [0] * len(index["ids"])
    for k, v in prices_file["prices"].items():
        p[pos[k]] = int(v[0] or 0)
    while p and not p[-1]:
        p.pop()
    write(f"{folder}/{day}.json", {"d": day, "p": p})
    dates = sorted(set(index["dates"]) | {day})
    for old in dates[:-KEEP_DAYS]:
        try:
            os.remove(f"{folder}/{old}.json")
        except FileNotFoundError:
            pass
    index["dates"] = dates[-KEEP_DAYS:]
    write(index_path, index)
    return day


def git_versions(path):
    """Every committed version of a file, oldest first."""
    log = subprocess.run(["git", "log", "--format=%H", "--follow", "--", path], capture_output=True, text=True).stdout.split()
    for sha in reversed(log):
        blob = subprocess.run(["git", "show", f"{sha}:{path}"], capture_output=True, text=True).stdout
        if blob:
            yield json.loads(blob)


def main():
    for mode in ("regular", "pve"):
        path = f"src/data/prices-{mode}.json"
        if "--seed-git" in sys.argv:
            for old in git_versions(path):
                print(f"{mode}: seeded {add_day(mode, old)} from git")
        day = add_day(mode, json.load(open(path)))
        index = json.load(open(f"{OUT}/{mode}/index.json"))
        print(f"{mode}: {day}, {len(index['ids'])} items, {len(index['dates'])} days kept")


if __name__ == "__main__":
    main()
