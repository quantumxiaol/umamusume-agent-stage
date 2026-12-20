"""Import approved cast turnarounds from transparent multi-student sheets.

The input is artwork, never a palette-swapped reference actor. Keep only the
pixel-sized key poses in the repo. Do not require the art service at build time.
"""

import argparse
import warnings
from io import BytesIO
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from chibi_weaver.campus import OUTFITS, TOOL
from chibi_weaver.images import harden_alpha, open_rgba
from chibi_weaver.install import write_batch

from .animation import KEY_COLUMNS
from .design import designs, expressions
from .plan import Plan, grid, stem

ART = TOOL / "output/studio"


def cut_sprites(sheet: Image.Image, count: int, columns=6, threshold=110, *, source="sheet"):
    """Follow the alpha silhouettes. An outstretched hand can cross a cell edge."""
    if count < 1 or columns < 1:
        raise ValueError("Expected a positive number of cells")
    sheet = sheet.convert("RGBA")
    alpha = np.asarray(sheet)[:, :, 3]
    if alpha.min() >= threshold:
        raise ValueError("Expected a transparent PNG sheet")
    _, labels, boxes, _ = cv2.connectedComponentsWithStats((alpha >= threshold).astype(np.uint8))
    figures = []
    cell_width = sheet.width / columns
    unit = sheet.height / ((count + columns - 1) // columns)
    for i, (x, y, w, h, area) in enumerate(boxes[1:], 1):
        if area < unit * unit * 0.07:
            continue
        if h < unit * 0.60 or h > unit * 1.10 or w > sheet.width / columns * 1.15:
            raise ValueError(f"Check sprite near {x}, {y}, size {w}x{h}")
        if x == 0 or y == 0 or x + w >= sheet.width or y + h >= sheet.height:
            warnings.warn(f"Review {source} near {x}, {y} for clipping", stacklevel=2)
        tile = np.array(sheet.crop((x, y, x + w, y + h)), copy=True)
        tile[labels[y : y + h, x : x + w] != i] = 0
        row = int((y + h / 2) / unit)
        column = int((x + w / 2) / cell_width)
        figures.append((row, column, Image.fromarray(tile)))
    figures.sort(key=lambda f: f[:2])
    if len(figures) != count or any(f[:2] != divmod(i, columns) for i, f in enumerate(figures)):
        raise ValueError(f"Expected {count} separate sprites. Found {len(figures)}")
    return [figure[2] for figure in figures]


def fit(source: Image.Image, height: int):
    """Sample the artwork at its native in-game height and lock its baseline."""
    w, h = source.size
    width = max(1, min(58, round(height * w / h)))
    sampled = source.resize((width, height), Image.Resampling.LANCZOS)
    # Restore the contrast of fine outlines after reducing to game resolution.
    # Blur premultiplied colour so the silhouette never receives a black fringe.
    pixels = np.array(sampled, dtype=np.float32)
    alpha = pixels[:, :, 3:]
    rgb = pixels[:, :, :3]
    weights = cv2.GaussianBlur(alpha, (3, 3), 0.85)
    nearby = cv2.GaussianBlur(rgb * alpha, (3, 3), 0.85) / np.maximum(1, weights[:, :, None])
    rgb[:] = np.clip(rgb + 0.68 * (rgb - nearby), 0, 255)
    image = harden_alpha(Image.fromarray(pixels.astype(np.uint8)), 110)
    image = image.crop(image.getbbox())
    canvas = Image.new("RGBA", (64, 64))
    canvas.paste(image, ((64 - image.width) // 2, 61 - image.height))
    return canvas


def source_frames(source, start, group, outfit, face):
    columns, _ = grid(len(group))
    path = source / (stem(start, outfit, face) + ".png")
    try:
        photos = cut_sprites(open_rgba(path), len(group), columns, source=path.name)
    except ValueError as exc:
        raise ValueError(f"{path.name}: {exc}") from exc
    return dict(zip(group, photos, strict=True))


def ingest(plan: Plan, source: Path, output: Path, *, replace=False):
    """Cut every sheet before writing. The same plan gives the prompts and the cell order."""
    output = output.resolve()
    marks = expressions()
    files = {}
    silhouettes = {slot: {} for slot in OUTFITS}
    for start, group in plan.groups():
        sheets = {slug: Image.new("RGBA", (320, 128)) for slug in group}
        for j, outfit in enumerate(OUTFITS):
            for i, face in enumerate(KEY_COLUMNS):
                photos = source_frames(source, start, group, outfit, face)
                for slug, photo in photos.items():
                    if face == "down":
                        # Test before the individual heights can disguise a palette swap.
                        mask = fit(photo, 56).getchannel("A").tobytes()
                        other = silhouettes[outfit].setdefault(mask, slug)
                        if other != slug:
                            raise ValueError(f"Identical {outfit} silhouettes: {other}, {slug}")
                    height = marks[slug].height if slug in marks else 56
                    sheets[slug].paste(fit(photo, height), (64 * i, 64 * j))
        for slug, image in sheets.items():
            buf = BytesIO()
            image.save(buf, format="PNG", optimize=True)
            files[output / f"{slug}.png"] = buf.getvalue()
    if not replace and any(path.exists() for path in files):
        raise ValueError("Use --replace to overwrite existing turnarounds")
    output.mkdir(parents=True, exist_ok=True)
    return write_batch(output, files, apply=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ART)
    parser.add_argument("--output", type=Path, default=ART / "drawings")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    try:
        changed = ingest(
            Plan(slugs=list(designs())), args.source, args.output, replace=args.replace
        )
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(len(changed), "changed in", args.output)


if __name__ == "__main__":
    main()
