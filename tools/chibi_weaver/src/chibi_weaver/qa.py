from __future__ import annotations

from collections.abc import Iterable
from pathlib import Path
from statistics import mean

import numpy as np

from chibi_weaver.images import alpha_bbox, dominant_colors, open_rgba
from chibi_weaver.schemas import Direction, MotionSpec, RenderProfile


def inspect_frame(path: str | Path, profile: RenderProfile) -> dict[str, object]:
    return inspect_image(open_rgba(path), str(path), profile)


def inspect_image(image, path: str, profile: RenderProfile) -> dict:
    rgba = np.asarray(image)
    alpha = rgba[:, :, 3]
    bbox = alpha_bbox(image)
    unique_alpha = np.unique(alpha)
    palette_size = len(np.unique(rgba[alpha > 0, :3], axis=0)) if np.any(alpha > 0) else 0
    clipped = False
    bottom = None
    center_x = None
    if bbox:
        x0, y0, x1, y1 = bbox
        clipped = x0 == 0 or y0 == 0 or x1 == image.width or y1 == image.height
        bottom = y1
        center_x = (x0 + x1 - 1) / 2
    errors: list[str] = []
    if image.size != (profile.frame_width, profile.frame_height):
        errors.append("wrong_dimensions")
    if profile.mode == "pixel" and not set(unique_alpha.tolist()).issubset({0, 255}):
        errors.append("semi_transparent_pixels")
    if profile.palette_limit and palette_size > profile.palette_limit:
        errors.append("palette_limit_exceeded")
    if clipped:
        errors.append("sprite_touches_canvas_edge")
    if bbox is None:
        errors.append("empty_frame")
    return {
        "path": str(path),
        "size": list(image.size),
        "bbox": list(bbox) if bbox else None,
        "bottom": bottom,
        "center_x": center_x,
        "palette_size": palette_size,
        "alpha_values": unique_alpha.tolist(),
        "dominant_colors": dominant_colors(image, 8),
        "errors": errors,
        "passed": not errors,
    }


def inspect_frames(paths: Iterable[str | Path], profile: RenderProfile) -> dict[str, object]:
    frames = [inspect_frame(path, profile) for path in paths]
    return summarize(frames)


def summarize(frames: list[dict]) -> dict:
    bottoms = [frame["bottom"] for frame in frames if frame["bottom"] is not None]
    centers = [frame["center_x"] for frame in frames if frame["center_x"] is not None]
    errors: list[str] = []
    if not frames:
        errors.append("empty_frame_set")
    if bottoms and max(bottoms) - min(bottoms) > 1:
        errors.append("anchor_bottom_drift_gt_1px")
    if centers and max(centers) - min(centers) > 2:
        errors.append("horizontal_center_drift_gt_2px")
    if any(not frame["passed"] for frame in frames):
        errors.append("one_or_more_frames_failed")
    return {
        "passed": not errors,
        "frame_count": len(frames),
        "anchor_summary": {
            "bottom_min": min(bottoms) if bottoms else None,
            "bottom_max": max(bottoms) if bottoms else None,
            "center_mean": mean(centers) if centers else None,
        },
        "errors": errors,
        "frames": frames,
    }


CAMPUS = {"stand": 1, "idle": 2, "walk": 2}
BASE_KEYS = {
    f"{motion}/{direction.value}/{index:03d}"
    for motion, count in CAMPUS.items()
    for direction in Direction
    for index in range(count)
}


def check_keys(report: dict, actual: set[str], expected: set[str]) -> None:
    for name, keys in (("missing", expected - actual), ("unexpected", actual - expected)):
        if keys:
            report[name] = sorted(keys)
            report["errors"].append(name + "_frames")
    report["passed"] = not report["errors"]


def inspect_directory(
    root: Path, profile: RenderProfile, specs: list[MotionSpec], campus: bool
) -> dict:
    from .exporters import discover_frames, frame_key

    paths = discover_frames(root)
    report = inspect_frames(paths, profile)
    if specs or campus:
        expected = BASE_KEYS if campus else {key for spec in specs for key in spec.keys}
        if campus and (profile.frame_width, profile.frame_height) != (64, 64):
            report["errors"].append("campus_requires_64x64")
        if campus and any(f["bottom"] != 61 for f in report["frames"]):
            report["errors"].append("wrong_foot_anchor")
        check_keys(report, {frame_key(p, root) for p in paths}, expected)
    return report
