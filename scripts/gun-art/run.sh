#!/bin/sh
# Usage: scripts/gun-art/run.sh <work folder> <python with numpy, scipy, and opencv>
set -e
here=$(cd "$(dirname "$0")" && pwd)
data="$here/../../src/data"
mkdir -p "$1/art" && cd "$1"
rm -f fitted.json fit-part.jsonl
"$2" -I "$here/download.py" "$data/gun-parts.json"
"$2" -I "$here/find.py" "$data/gun-parts.json"
node "$here/trees.mjs"
"$2" -I "$here/sizes.py" "$data/gun-parts.json"
"$2" -I "$here/place.py" "$data/gun-parts.json"
"$2" -I "$here/fit.py" "$data/gun-parts.json"
"$2" -I "$here/sizes.py" "$data/gun-parts.json"
"$2" -I "$here/place.py" "$data/gun-parts.json"
"$2" -I "$here/score.py" "$data/gun-parts.json"
"$2" -I "$here/export.py" "$data/gun-parts.json" "$data/gun-art.json"
