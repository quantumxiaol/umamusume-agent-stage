"""Campus-only checks. Generic ActorBundle fallback remains available outside Stage."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from .images import open_rgba
from .qa import BASE_KEYS, CAMPUS, inspect_image, summarize
from .runtime import ActorManifest
from .schemas import Direction, RenderProfile, load_yaml_model

TOOL = Path(__file__).resolve().parents[2]
STAGE = TOOL.parents[1]
PROFILE = load_yaml_model(TOOL / "profiles/pixel_64.yaml", RenderProfile)
OUTFITS = ("uniform", "race-outfit")


def read_base(directory: Path) -> dict[str, Image.Image]:
    """Check the exact three files read by the game and by the tooling."""
    actor = ActorManifest.model_validate_json((directory / "actor.json").read_bytes())
    if (actor.atlas.image, actor.atlas.data) != ("atlas.png", "atlas.json"):
        raise ValueError("Stage requires atlas.png and atlas.json")
    r = actor.render
    if (r.frame_width, r.frame_height, r.anchor_x, r.anchor_y) != (64, 64, 32, 61):
        raise ValueError("Expected 64x64 anchored at (32,61)")
    for action, n in CAMPUS.items():
        anim = actor.animations[action]
        for d in Direction:
            if anim.fallback or anim.directions.get(d) != [
                f"{action}/{d}/{i:03d}" for i in range(n)
            ]:
                raise ValueError(f"Missing or misordered {action}/{d}")
    atlas = json.loads((directory / "atlas.json").read_text(encoding="utf8"))
    frames = atlas["frames"]
    if set(frames) != BASE_KEYS:
        raise ValueError(f"Unexpected frame set: {sorted(set(frames) ^ BASE_KEYS)}")
    image = open_rgba(directory / "atlas.png")
    if image.size != (320, 256) or atlas["meta"]["size"] != {"w": 320, "h": 256}:
        raise ValueError("Stage portraits need a 5 x 4 atlas (320 x 256)")
    used = set()
    result = {}
    for key, entry in frames.items():
        frame = entry["frame"]
        x, y = frame["x"], frame["y"]
        if (frame["w"], frame["h"]) != (64, 64) or entry.get("rotated") or entry.get("trimmed"):
            raise ValueError(f"{key}: expected untrimmed 64x64 cell")
        if (x, y) in used or x not in range(0, 320, 64) or y not in range(0, 256, 64):
            raise ValueError(f"{key}: overlapping or invalid cell")
        if key == "idle/down/000" and (x, y) != (0, 0):
            raise ValueError("idle/down/000 must occupy (0,0)")
        used.add((x, y))
        result[key] = image.crop((x, y, x + 64, y + 64))
    return result


def check_base(directory: Path) -> tuple[dict, dict[str, Image.Image]]:
    frames = read_base(directory)
    details = [inspect_image(im, k, PROFILE) for k, im in frames.items()]
    report = summarize(details)
    for f in details:
        key = f["path"]
        if f["errors"]:
            report["errors"].append(f"{key}: {f['errors']}")
        if f["bottom"] != 61 or abs((f["center_x"] or 0) - 31.5) > 2:
            report["errors"].append(f"{key}: anchor outside tolerance")
    notes = []
    for action in ("idle", "walk"):
        for d in Direction:
            a, b = [frames[f"{action}/{d}/{i:03d}"] for i in range(2)]
            diff = np.abs(np.asarray(a, dtype=int) - np.asarray(b, dtype=int))
            if not diff.any():
                notes.append(f"{action}/{d}: identical frames")
            if a.getbbox() and b.getbbox() and abs(a.getbbox()[1] - b.getbbox()[1]) > 3:
                notes.append(f"{action}/{d}: check head height")
    report["warnings"] = notes
    report["passed"] = not report["errors"]
    report.pop("frames")
    return report, frames


def identity_distance(a: dict, b: dict) -> float:
    """Coarse palette comparison. Never treat it as proof of character identity."""

    def histogram(frames):
        colors = Counter()
        for d in Direction:
            head = frames[f"stand/{d}/000"].crop((0, 7, 64, 30))
            for count, (r, g, blue, alpha) in head.getcolors(4096):
                if alpha:
                    colors[r // 48, g // 48, blue // 48] += count
        return colors

    left, right = histogram(a), histogram(b)
    return round(1 - sum(min(left[c] / left.total(), right[c] / right.total()) for c in left), 3)


def silhouette_groups(poses: dict[str, Image.Image]) -> dict:
    """Compare uncoloured arms and torso, ignoring head shape and lateral shifts."""
    groups = {}
    for slug, frame in poses.items():
        mask = frame.getchannel("A").crop((0, 33, 64, 49))
        shape = mask.crop(mask.getbbox())
        groups.setdefault((shape.size, shape.tobytes()), []).append(slug)
    return {
        "students": len(poses),
        "distinct": len(groups),
        "review": [sorted(ids) for ids in groups.values() if len(ids) > 1],
    }


# Alternate appearances of the player, never additional residents.
TRAINERS = {"trainer-man": "男训练员", "trainer-woman": "女训练员"}


def staff_names(root: Path) -> dict[str, str]:
    path = root / "src/game/staff.json"
    return json.loads(path.read_bytes()) if path.exists() else {}


def audit(root: Path, slug: str | None = None) -> dict:
    names = json.loads((root / "src/game/students.json").read_text(encoding="utf8"))
    single = ["trainer", *TRAINERS, *staff_names(root)]
    folder = root / "content/characters"
    if slug and slug not in single and slug not in names:
        raise ValueError(f"Unknown character {slug}")
    results = {}
    distances = {}
    portraits = {slot: {} for slot in OUTFITS}
    for who in [slug] if slug else [*names, *single]:
        poses = []
        for key in [who] if who in single else [who + "-" + o for o in OUTFITS]:
            try:
                report, frames = check_base(folder / key)
                results[key] = report
                if report["passed"]:
                    poses.append(frames)
            except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
                results[key] = {"passed": False, "errors": [str(error)]}
        if len(poses) == 2:
            distances[who] = identity_distance(*poses)
            for slot, look in zip(OUTFITS, poses, strict=True):
                portraits[slot][who] = look["idle/down/000"]
    extra = (
        sorted(p.name for p in folder.iterdir() if p.is_dir() and p.name not in results)
        if not slug
        else []
    )
    from .motions import specs, validate_sheet

    motion_count = 0
    available = specs(root)
    for clip in sorted((root / "src/art/motions").glob("*/*.png")):
        key = clip.parent.name
        if key not in results:
            if not slug:
                extra.append(clip.relative_to(root).as_posix())
            continue
        motion_count += 1
        try:
            warnings = validate_sheet(open_rgba(clip), available[clip.stem])
            results[key].setdefault("warnings", []).extend(warnings)
        except (KeyError, ValueError, OSError) as error:
            results[key]["passed"] = False
            results[key]["errors"].append(f"{clip.name}: {error}")
    return {
        "passed": not extra and all(r["passed"] for r in results.values()),
        "bundles": results,
        "motion_count": motion_count,
        "unexpected": extra,
        "head_palette_distance": distances,
        "silhouettes": {k: silhouette_groups(v) for k, v in portraits.items()},
        "review_outfits": [k for k, v in distances.items() if v > 0.55],
    }


def preview(directories: list[Path], output: Path) -> None:
    """Synchronized four-facing flipbook. Each row shows a single outfit and action."""
    poses = [(p.name, read_base(p)) for p in directories]
    pages = []
    for tick in range(8):
        page = Image.new("RGB", (272, len(poses) * 3 * 78), "#e1ebed")
        draw = ImageDraw.Draw(page)
        for index, (name, images) in enumerate(poses):
            for row, (motion, count) in enumerate(CAMPUS.items()):
                top = (index * 3 + row) * 78
                draw.rectangle((0, top, 271, top + 13), fill="#253941")
                draw.text((5, top), f"{name} / {motion}", fill="white")
                phase = (tick // 4 if motion == "idle" else tick) % count
                for col, d in enumerate(Direction):
                    sprite = images[f"{motion}/{d}/{phase:03d}"]
                    page.paste(sprite, (col * 68 + 2, top + 14), sprite)
        pages.append(page.resize((page.width * 2, page.height * 2), Image.Resampling.NEAREST))
    output.parent.mkdir(parents=True, exist_ok=True)
    pages[0].save(
        output, format="GIF", save_all=True, append_images=pages[1:], duration=125, loop=0
    )
