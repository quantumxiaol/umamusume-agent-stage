from __future__ import annotations

import json
import math
from collections.abc import Iterable
from pathlib import Path

import imageio.v3 as iio
from PIL import Image

from chibi_weaver.images import encode_sheet, open_rgba


def discover_frames(root: str | Path) -> list[Path]:
    return sorted(path for path in Path(root).rglob("*.png") if path.is_file())


def frame_key(path: Path, root: Path) -> str:
    return path.relative_to(root).with_suffix("").as_posix()


def export_atlas(
    frame_paths: Iterable[str | Path],
    root: str | Path,
    atlas_path: str | Path,
    json_path: str | Path,
    columns: int | None = None,
) -> dict[str, object]:
    paths = [Path(path) for path in frame_paths]
    if not paths:
        raise ValueError("no frames supplied")
    root_path = Path(root)
    images = [open_rgba(path) for path in paths]
    sizes = {image.size for image in images}
    if len(sizes) != 1:
        raise ValueError("all atlas frames must have equal dimensions")
    width, height = images[0].size
    columns = columns or math.ceil(math.sqrt(len(images)))
    rows = math.ceil(len(images) / columns)
    atlas = Image.new("RGBA", (width * columns, height * rows), (0, 0, 0, 0))
    frames: dict[str, object] = {}
    for index, (path, image) in enumerate(zip(paths, images, strict=True)):
        x = (index % columns) * width
        y = (index // columns) * height
        atlas.alpha_composite(image, (x, y))
        key = frame_key(path, root_path)
        frames[key] = {
            "frame": {"x": x, "y": y, "w": width, "h": height},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": width, "h": height},
            "sourceSize": {"w": width, "h": height},
        }
    atlas_target = Path(atlas_path)
    atlas_target.parent.mkdir(parents=True, exist_ok=True)
    if atlas_target.suffix.lower() == ".png":
        atlas_target.write_bytes(encode_sheet(atlas))
    else:
        atlas.save(atlas_target)
    payload: dict[str, object] = {
        "frames": frames,
        "meta": {
            "app": "chibi-weaver",
            "version": "1.0",
            "image": atlas_target.name,
            "format": "RGBA8888",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": "1",
        },
    }
    json_target = Path(json_path)
    json_target.parent.mkdir(parents=True, exist_ok=True)
    json_target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload


def export_gif(frame_paths: Iterable[str | Path], output: str | Path, fps: float = 8) -> Path:
    paths = [Path(path) for path in frame_paths]
    if not paths:
        raise ValueError("no frames supplied")
    frames = [iio.imread(path) for path in paths]
    target = Path(output)
    target.parent.mkdir(parents=True, exist_ok=True)
    iio.imwrite(target, frames, extension=".gif", duration=1000 / fps, loop=0)
    return target
