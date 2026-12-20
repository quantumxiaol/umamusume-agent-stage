"""Import approved cast turnarounds from transparent multi-student sheets.

The input is artwork, never a palette-swapped reference actor. Keep only the
pixel-sized key poses in the repo. Do not require the art service at build time.
"""

import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from chibi_weaver.campus import OUTFITS, TOOL
from chibi_weaver.images import harden_alpha, open_rgba
from chibi_weaver.schemas import Direction
from pixel_student import designs, expressions

ART = TOOL / "output/studio"
KEYS = TOOL / "drawings"


def cut_sprites(sheet: Image.Image, count: int, columns=6, threshold=110):
    """Follow the alpha silhouettes. An outstretched hand can cross a cell edge."""
    alpha = np.asarray(sheet)[:, :, 3]
    _, labels, boxes, _ = cv2.connectedComponentsWithStats((alpha >= threshold).astype(np.uint8))
    figures = []
    unit = sheet.height / ((count + columns - 1) // columns)
    for i, (x, y, w, h, area) in enumerate(boxes[1:], 1):
        if area < unit * unit * 0.07:
            continue
        if h < unit * 0.60 or h > unit * 1.10 or w > sheet.width / columns * 1.15:
            raise ValueError(f"Check sprite near {x}, {y}, size {w}x{h}")
        tile = np.array(sheet.crop((x, y, x + w, y + h)), copy=True)
        tile[labels[y : y + h, x : x + w] != i] = 0
        figures.append((int((y + h / 2) / unit), x + w / 2, Image.fromarray(tile)))
    figures.sort(key=lambda f: f[:2])
    if len(figures) != count or any(f[0] != i // columns for i, f in enumerate(figures)):
        raise ValueError(f"Expected {count} separate sprites. Found {len(figures)}")
    return [figure[2] for figure in figures]


def fit(source: Image.Image, height: int):
    """Sample the artwork at its native in-game height and lock its baseline."""
    w, h = source.size
    width = min(58, round(height * w / h))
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


def batch(folder: Path, start: int, outfit: str, face: str, count: int):
    if face == Direction.DOWN:
        stem = f"block{start:02}" if outfit == "uniform" else f"wardrobe{start}"
    else:
        stem = f"{outfit}-{face}{start}"
    try:
        return cut_sprites(open_rgba(folder / f"{stem}.png"), count)
    except ValueError as exc:
        raise ValueError(f"{stem}: {exc}") from exc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ART)
    parser.add_argument("--output", type=Path, default=ART / "drawings")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    slugs = list(designs())
    files = {}
    for start in range(0, len(slugs), 24):
        group = slugs[start : start + 24]
        for j, outfit in enumerate(OUTFITS):
            for i, face in enumerate([*Direction, "rest"]):
                photos = batch(args.source, start, outfit, face, len(group))
                for name, photo in zip(group, photos, strict=True):
                    frame = fit(photo, expressions()[name].height)
                    if name not in files:
                        files[name] = Image.new("RGBA", (320, 128))
                    files[name].paste(frame, (64 * i, 64 * j))
    args.output.mkdir(parents=True, exist_ok=True)
    if not args.replace and any((args.output / f"{s}.png").exists() for s in files):
        parser.error("Use --replace to overwrite existing turnarounds")
    for slug, sheet in files.items():
        sheet.save(args.output / f"{slug}.png", optimize=True)


if __name__ == "__main__":
    main()
