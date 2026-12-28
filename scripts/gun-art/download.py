# Gets the item list and the pictures from tarkov.dev into the current folder. Safe to run again. Usage: download.py gun-parts.json
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

G = json.load(open(sys.argv[1]))


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path):
        return None
    for _ in range(3):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "tarkov-savior-guide-build/1.0"}), timeout=120).read()
            with open(path, "wb") as f:
                f.write(data)
            return None
        except Exception as e:
            err = f"{url}: {e}"
            time.sleep(2)
    return err


print(get("https://json.tarkov.dev/regular/items", "items.json") or "item list ok")
jobs = [(i, "512") for i in [*G["guns"], *G["parts"]]] + [(p, "8x") for p in G["presets"]]
with ThreadPoolExecutor(6) as pool:
    bad = [e for e in pool.map(lambda j: get(f"https://assets.tarkov.dev/{j[0]}-{j[1]}.webp", f"art/{j[0]}-{j[1]}.webp"), jobs) if e]
print(len(jobs), "pictures, failed:", len(bad), *bad[:10], sep="\n")
