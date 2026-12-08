"""Export the brain template as the image files the pages load (web/data/).

Source: the ICBM 152 Nonlinear Asymmetrical template, version 2009c
(MNI152NLin2009cAsym), 1 mm, from TemplateFlow: the T1- and T2-weighted
averages of 152 adults, the grey matter, white matter and CSF probability
maps, and the brain mask. build/sources.tsv lists the files and checksums.

The pages read volumes as mosaics: every axial slice laid out left to right,
top to bottom, in one image, which the browser decodes into numbers. In each
tile the left of the head is on the left and the front is at the top.

    t1-1mm.webp     T1, 1 mm (193 x 229 x 193), lossy greyscale; display only (page 2)
    scan-2mm.png    2 mm (96 x 114 x 96), lossless; red = T1, green = T2, blue = brain mask
    tissue-2mm.png  2 mm, lossless; red = grey matter, green = white matter, blue = CSF
    slice-1mm.png   one 1 mm axial slice (page 1), two tiles side by side:
                    (T1, T2, mask) then (grey matter, white matter, CSF)
    volumes.json    shapes, tile layout and the voxel-to-millimetre offsets

Run:  uv run --no-project --with nibabel --with pillow python build/build_volumes.py [DIR]
      DIR holds the downloaded source files; without it they are downloaded.
"""

import csv
import hashlib
import json
import sys
import tempfile
import urllib.request
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "web" / "data"
URL = "https://templateflow.s3.amazonaws.com/tpl-MNI152NLin2009cAsym/"
PREFIX = "tpl-MNI152NLin2009cAsym_res-01_"
ORIGIN = (-96, -132, -78)  # millimetre position of voxel (0, 0, 0); axes run left-right, back-front, bottom-top
SLICE_Z_MM = 8             # page 1's slice: through the ventricles and the deep grey matter


def sources(folder):
    paths = {}
    for row in csv.DictReader((HERE / "sources.tsv").open(), delimiter="\t"):
        path = folder / row["file"]
        if not path.exists():
            print("downloading", row["file"])
            urllib.request.urlretrieve(URL + row["file"], path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]:
            sys.exit(f"{path}: checksum does not match build/sources.tsv")
        paths[row["file"].removeprefix(PREFIX).removesuffix(".nii.gz")] = path
    return paths


def load(path):
    img = nib.load(path)
    assert nib.aff2axcodes(img.affine) == ("R", "A", "S") and tuple(img.affine[:3, 3]) == ORIGIN, path
    return np.asarray(img.dataobj, dtype=np.float32)


def to_bytes(vol, top):
    return np.clip(np.rint(vol / top * 255), 0, 255).astype(np.uint8)


def halve(vol):
    """2 mm from 1 mm: the mean of each 2 x 2 x 2 block (the last odd voxel is dropped)."""
    x, y, z = (n // 2 * 2 for n in vol.shape)
    v = vol[:x, :y, :z].astype(np.float32)
    return v.reshape(x // 2, 2, y // 2, 2, z // 2, 2).mean(axis=(1, 3, 5))


def tile(vol, k):
    """Axial slice k as an image array: rows front to back, columns left to right."""
    return vol[:, ::-1, k].swapaxes(0, 1)


def mosaic(vols, cols):
    """vols: one array (greyscale) or three (RGB) of the same shape."""
    nx, ny, nz = vols[0].shape
    rows = -(-nz // cols)
    sheet = np.zeros((rows * ny, cols * nx, len(vols)), np.uint8)
    for k in range(nz):
        r, c = divmod(k, cols)
        for ch, vol in enumerate(vols):
            sheet[r * ny:(r + 1) * ny, c * nx:(c + 1) * nx, ch] = tile(vol, k)
    return sheet[:, :, 0] if len(vols) == 1 else sheet


def main(folder):
    src = sources(folder)
    t1, t2 = load(src["T1w"]), load(src["T2w"])
    mask = load(src["desc-brain_mask"])
    gm, wm, csf = (load(src[f"label-{t}_probseg"]) for t in ("GM", "WM", "CSF"))

    # 8-bit greys: white at the 99.9th percentile of the head, so a few very bright voxels do not dim the rest
    t1b = to_bytes(t1, np.percentile(t1[t1 > 0], 99.9))
    t2b = to_bytes(t2, np.percentile(t2[t2 > 0], 99.9))
    maskb, gmb, wmb, csfb = (to_bytes(v, 1.0) for v in (mask, gm, wm, csf))

    OUT.mkdir(parents=True, exist_ok=True)
    cols1 = 14
    Image.fromarray(mosaic([t1b], cols1)).save(OUT / "t1-1mm.webp", quality=88, method=6)

    two = [np.rint(halve(v)).astype(np.uint8) for v in (t1b, t2b, maskb, gmb, wmb, csfb)]
    cols2 = 10
    Image.fromarray(mosaic(two[:3], cols2)).save(OUT / "scan-2mm.png", optimize=True)
    Image.fromarray(mosaic(two[3:], cols2)).save(OUT / "tissue-2mm.png", optimize=True)

    k = SLICE_Z_MM - ORIGIN[2]
    left = np.dstack([tile(v, k) for v in (t1b, t2b, maskb)])
    right = np.dstack([tile(v, k) for v in (gmb, wmb, csfb)])
    Image.fromarray(np.hstack([left, right])).save(OUT / "slice-1mm.png", optimize=True)

    meta = {
        "template": "MNI152NLin2009cAsym",
        "origin_mm": ORIGIN,
        "t1_1mm": {"file": "t1-1mm.webp", "shape": t1.shape, "voxel_mm": 1, "cols": cols1},
        "vol_2mm": {"scan": "scan-2mm.png", "tissue": "tissue-2mm.png", "shape": two[0].shape, "voxel_mm": 2, "cols": cols2},
        "slice_1mm": {"file": "slice-1mm.png", "shape": t1.shape[:2], "z_mm": SLICE_Z_MM},
    }
    (OUT / "volumes.json").write_text(json.dumps(meta, indent=2) + "\n")
    for p in sorted(OUT.iterdir()):
        print(f"{p.stat().st_size:>9,}  {p.name}")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        main(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as tmp:
            main(Path(tmp))
