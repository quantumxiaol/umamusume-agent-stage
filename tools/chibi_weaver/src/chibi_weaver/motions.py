"""Optional, independently loadable campus motion sheets."""

from __future__ import annotations

import json
from io import BytesIO
from pathlib import Path

from PIL import Image

from .campus import PROFILE, STAGE
from .images import open_rgba
from .install import write_batch
from .qa import inspect_image
from .schemas import MotionSpec


def specs(root: Path = STAGE) -> dict[str, MotionSpec]:
    data = json.loads((root / "src/art/motions.json").read_bytes())
    return {name: MotionSpec(motion_id=name, **fields) for name, fields in data.items()}


def compose(spec: MotionSpec, frames: dict[str, Image.Image]) -> Image.Image:
    if set(frames) != set(spec.keys):
        raise ValueError(
            f"Invalid keys for {spec.motion_id}: {sorted(set(spec.keys) ^ set(frames))}"
        )
    width = len(spec.directions)
    sheet = Image.new("RGBA", (width * 64, 64 * spec.frame_count))
    for i, key in enumerate(spec.keys):
        if frames[key].size != (64, 64):
            raise ValueError(f"{key}: expected 64x64")
        sheet.paste(frames[key], ((i % width) * 64, (i // width) * 64))
    return sheet


def encode_sheet(sheet: Image.Image) -> bytes:
    """Index exact RGBA values when they fit in a PNG palette. No second quantization."""
    colors = sheet.getcolors(256)
    if colors is not None:
        table = {rgba: i for i, (_, rgba) in enumerate(colors)}
        indices = bytes(table[pixel] for pixel in sheet.get_flattened_data())
        indexed = Image.frombytes("P", sheet.size, indices)
        indexed.putpalette(bytes(c for rgba in table for c in rgba[:3]))
        indexed.info["transparency"] = bytes(rgba[3] for rgba in table)
        sheet = indexed
    output = BytesIO()
    sheet.save(output, format="PNG", optimize=True)
    return output.getvalue()


def validate_sheet(sheet: Image.Image, spec: MotionSpec) -> list[str]:
    width = len(spec.directions)
    if sheet.size != (width * 64, spec.frame_count * 64):
        raise ValueError(f"Wrong sheet size for {spec.motion_id}: {sheet.size}")
    warnings = []
    for column, direction in enumerate(spec.directions):
        frames = []
        centers = []
        for row in range(spec.frame_count):
            x, y = column * 64, row * 64
            im = sheet.crop((x, y, x + 64, y + 64))
            key = spec.keys[row * width + column]
            result = inspect_image(im, key, PROFILE)
            if result["errors"] or result["bottom"] != 61:
                raise ValueError(
                    f"{key}: {result['errors']} bottom={result['bottom']} (expected 61)"
                )
            centers.append(result["center_x"])
            frames.append(im.tobytes())
        if any(abs(x - 31.5) > 2 for x in centers):
            raise ValueError(f"{spec.motion_id}/{direction}: off center")
        if max(centers) - min(centers) > 2:
            raise ValueError(f"{spec.motion_id}/{direction}: horizontal jitter over two pixels")
        if len(set(frames)) == 1 and len(frames) > 1:
            warnings.append(f"{spec.motion_id}/{direction}: frozen motion")
    return warnings


def install_motion(
    root: Path, bundle: str, motion: str, source: Path, apply=False, replace=False
) -> dict:
    data = specs(root)
    if motion not in data:
        raise ValueError(f"Unknown motion {motion}")
    spec = data[motion]
    if (
        bundle in ("", ".", "..")
        or Path(bundle).name != bundle
        or not (root / "content/characters" / bundle / "actor.json").is_file()
    ):
        raise ValueError(f"Unknown bundle {bundle}")
    target = root / "src/art/motions" / bundle / (motion + ".png")
    if target.exists() and not replace:
        raise ValueError("Use --replace to replace this motion")
    if source.is_dir():
        frames = {
            p.relative_to(source).with_suffix("").as_posix(): open_rgba(p)
            for p in (source / motion).rglob("*.png")
        }
        sheet = compose(spec, frames)
        payload = encode_sheet(sheet)
    else:
        with Image.open(source) as image:
            if image.format != "PNG":
                raise ValueError("Expected a PNG")
            sheet = image.convert("RGBA")
        payload = source.read_bytes()
    warnings = validate_sheet(sheet, spec)
    return {
        "warnings": warnings,
        "applied": apply,
        "files": write_batch(root, {target: payload}, apply),
    }
