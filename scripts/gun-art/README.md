# Gun pictures

The gun builder draws a gun from the tarkov.dev picture of each part. These scripts work out the size, the angle, and the joining points of each part, and write `src/data/gun-art.json`. The pictures stay on tarkov.dev. This folder holds only our own code, and the JSON holds only numbers.

Run it again after a patch adds guns or parts. It is not part of the nightly job. A part without a row is left out of the picture; the rest of the page still shows it.

```sh
python3 -m venv /tmp/gun-art-venv && /tmp/gun-art-venv/bin/pip install numpy scipy opencv-python-headless
scripts/gun-art/run.sh /tmp/gun-art /tmp/gun-art-venv/bin/python
```

The first run downloads about 400 MB to the work folder and uses all processor cores.

| Step | What it does |
| --- | --- |
| `download.py` | Gets the picture of each part (512 pixels) and each factory gun (up to 2,528 pixels). |
| `find.py` | Finds each part in the pictures of the factory guns that have it, with SIFT key points. This works for large parts. |
| `trees.mjs` | Writes which part is in which slot for each factory gun. |
| `sizes.py` | Solves one size for each part from all guns together. Parts that no factory gun has get a size from their name (inches, millimeters), a usual real size, or similar parts. |
| `place.py` | Solves the joining points: where a part is held, and where each of its slots holds a part. Unseen slots get a point from similar parts and the outline of the host. |
| `fit.py` | Fits the parts that `find.py` missed: moves and sizes each one until the drawing looks most like the factory picture. Then `sizes.py` and `place.py` run again with the result. |
| `score.py` | Compares the outline of each drawing with the factory picture, and makes `score.png` to check by eye. |
| `export.py` | Writes `src/data/gun-art.json`. |

Limits: small parts are shown by the game from above, so the drawing turns and flattens them. Parts that are in no factory gun have an approximate size and place.
