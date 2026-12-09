"""Slice reviewed raw sheets into app frames and rebuild the registry.

usage: exercise-art/.venv/bin/python exercise-art/compose.py <key> [<key> ...]
  (first time: python3 -m venv exercise-art/.venv && exercise-art/.venv/bin/pip install pillow)

For each key: reads exercise-art/sheets/<key>.png (2x2: start, middle, end,
empty), crops every cell with ONE shared box and ONE scale so the figure stays
the same size across slides, writes client/public/exercise-art/<key>/<n>.png
(480x400, cream panel, nearest-neighbour, 96 colours, matching the PT sprites).
Then rewrites shared/exercise-art.json from specs.json + whatever frames exist
on disk. Keys with no frames are left out of the registry (the app shows no
image for them). Review frames before committing; see POINT-ONE.md.
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "exercise-art"
PUB = ROOT / "client" / "public" / "exercise-art"
REG = ROOT / "shared" / "exercise-art.json"
W, H, BG = 480, 400, (255, 248, 235)
CAPTIONS = ["Start", "Middle", "End", "Finish"]


def cells(sheet):
    w, h = sheet.size
    return [sheet.crop((c % 2 * w // 2, c // 2 * h // 2, (c % 2 + 1) * w // 2, (c // 2 + 1) * h // 2)) for c in range(4)]


def ink_box(im):
    # Character and props are darker than the cream background.
    return im.convert("L").point(lambda v: 255 if v < 215 else 0).getbbox()


def compose(key):
    sheet = Image.open(ART / "sheets" / f"{key}.png").convert("RGB")
    cs = [c for c in cells(sheet)[:3]]
    boxes = [ink_box(c) for c in cs]
    keep = [(c, b) for c, b in zip(cs, boxes) if b and (b[2] - b[0]) * (b[3] - b[1]) > 2000]
    if len(keep) < 2:
        raise SystemExit(f"{key}: fewer than two usable cells")
    pad = 14
    x0 = max(0, min(b[0] for _, b in keep) - pad); y0 = max(0, min(b[1] for _, b in keep) - pad)
    cw, ch = keep[0][0].size
    x1 = min(cw, max(b[2] for _, b in keep) + pad); y1 = min(ch, max(b[3] for _, b in keep) + pad)
    scale = min((W - 24) / (x1 - x0), (H - 24) / (y1 - y0))
    size = (round((x1 - x0) * scale), round((y1 - y0) * scale))
    out = PUB / key
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.png"):
        old.unlink()
    for i, (c, _) in enumerate(keep, 1):
        im = c.crop((x0, y0, x1, y1))
        # Flood the generator's off-cream background to the exact panel colour
        # from every edge; outlined shapes (white sneakers) are not reached.
        for x in range(0, im.width, 8):
            for y in (0, im.height - 1):
                if sum(abs(a - b) for a, b in zip(im.getpixel((x, y)), BG)) < 30:
                    ImageDraw.floodfill(im, (x, y), BG, thresh=24)
        for y in range(0, im.height, 8):
            for x in (0, im.width - 1):
                if sum(abs(a - b) for a, b in zip(im.getpixel((x, y)), BG)) < 30:
                    ImageDraw.floodfill(im, (x, y), BG, thresh=24)
        im = im.resize(size, Image.Resampling.NEAREST)
        frame = Image.new("RGB", (W, H), BG)
        frame.paste(im, ((W - size[0]) // 2, (H - size[1]) // 2))
        frame = frame.quantize(colors=96).convert("RGB")
        # snap near-cream (quantize drift, enclosed pockets like inside a rack) to exact BG
        frame.putdata([BG if sum(abs(a - b) for a, b in zip(px, BG)) < 12 else px for px in frame.getdata()])
        frame.save(out / f"{i}.png", optimize=True)
    print(f"{key}: {len(keep)} frames")


def rebuild_registry():
    specs = json.loads((ART / "specs.json").read_text())
    exercises = []
    for s in specs:
        files = sorted((PUB / s["key"]).glob("*.png"), key=lambda p: int(p.stem)) if (PUB / s["key"]).exists() else []
        if not files:
            continue
        exercises.append({
            "key": s["key"], "label": s["label"], "aliases": s["aliases"],
            "frames": [{"file": f.name, "caption": CAPTIONS[i] if len(files) > 2 or i == 0 else "End"} for i, f in enumerate(files)],
        })
    REG.write_text(json.dumps({"basePath": "/exercise-art", "exercises": exercises}, indent=2, ensure_ascii=False) + "\n")
    print(f"registry: {len(exercises)} exercises")


if __name__ == "__main__":
    for k in sys.argv[1:]:
        compose(k)
    rebuild_registry()
