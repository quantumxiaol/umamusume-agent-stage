from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator

from .exporters import discover_frames, export_atlas
from .schemas import Direction, StrictModel

RUNTIME_STATES = ("stand", "walk", "idle")
RUNTIME_DIRECTIONS = tuple(direction.value for direction in Direction)


class RuntimeAtlas(StrictModel):
    image: str = "atlas.png"
    data: str = "atlas.json"


class RuntimeRender(StrictModel):
    frame_width: int = Field(gt=0)
    frame_height: int = Field(gt=0)
    anchor_x: int = Field(ge=0)
    anchor_y: int = Field(ge=0)
    scale: int = Field(default=3, ge=1, le=8)


class RuntimeMovement(StrictModel):
    speed_px_per_second: float = Field(default=96, gt=0)
    idle_after_ms: int = Field(default=1200, ge=0)


class RuntimeAnimation(StrictModel):
    fps: float = Field(gt=0, le=60)
    loop: bool
    directions: dict[Direction, list[str]] = Field(default_factory=dict)
    fallback: Literal["stand", "walk", "idle"] | None = None

    @model_validator(mode="after")
    def has_frames_or_fallback(self) -> RuntimeAnimation:
        if not self.directions and self.fallback is None:
            raise ValueError("animation requires directions or fallback")
        if self.directions and set(self.directions) != set(Direction):
            raise ValueError("animation directions must contain down, left, right and up")
        if any(not frames for frames in self.directions.values()):
            raise ValueError("animation direction frame lists must not be empty")
        return self


class ActorManifest(StrictModel):
    schema_version: Literal[1] = 1
    actor_id: str
    display_name: str
    outfit_id: str = "default"
    atlas: RuntimeAtlas = Field(default_factory=RuntimeAtlas)
    render: RuntimeRender
    movement: RuntimeMovement = Field(default_factory=RuntimeMovement)
    default_direction: Direction = Direction.DOWN
    animations: dict[Literal["stand", "walk", "idle"], RuntimeAnimation]

    @model_validator(mode="after")
    def valid_runtime_contract(self) -> ActorManifest:
        if set(self.animations) != set(RUNTIME_STATES):
            raise ValueError("animations must contain exactly stand, walk and idle")
        if self.animations["stand"].fallback is not None:
            raise ValueError("stand must contain real frames and cannot use fallback")
        for state, animation in self.animations.items():
            if animation.fallback == state:
                raise ValueError(f"{state} cannot fall back to itself")
        return self


def _validate_actor_id(value: str) -> str:
    normalized = value.strip().lower().replace(" ", "_")
    if not re.fullmatch(r"[a-z0-9_-]+", normalized):
        raise ValueError("actor_id must contain only lowercase letters, digits, _ or -")
    return normalized


def _group_frames(atlas_payload: dict[str, object]) -> dict[str, dict[str, list[str]]]:
    frames = atlas_payload.get("frames")
    if not isinstance(frames, dict) or not frames:
        raise ValueError("atlas payload has no frames")

    grouped: dict[str, dict[str, list[str]]] = {}
    for key in sorted(frames):
        parts = key.split("/")
        if len(parts) != 3:
            raise ValueError(f"runtime frame key must be motion/direction/index: {key}")
        motion, direction, _ = parts
        if direction not in RUNTIME_DIRECTIONS:
            raise ValueError(f"unsupported direction in frame key: {key}")
        grouped.setdefault(motion, {}).setdefault(direction, []).append(key)
    return grouped


def _complete_directions(
    grouped: dict[str, dict[str, list[str]]],
    motion: str,
) -> dict[Direction, list[str]] | None:
    frames = grouped.get(motion)
    if frames is None:
        return None
    missing = set(RUNTIME_DIRECTIONS) - set(frames)
    if missing:
        raise ValueError(f"motion {motion} is missing directions: {', '.join(sorted(missing))}")
    return {Direction(direction): frames[direction] for direction in RUNTIME_DIRECTIONS}


def _atlas_frame_size(atlas_payload: dict[str, object]) -> tuple[int, int]:
    frames = atlas_payload["frames"]
    assert isinstance(frames, dict)
    sizes: set[tuple[int, int]] = set()
    for entry in frames.values():
        if not isinstance(entry, dict) or not isinstance(entry.get("frame"), dict):
            raise TypeError("invalid atlas frame entry")
        rectangle = entry["frame"]
        sizes.add((int(rectangle["w"]), int(rectangle["h"])))
    if len(sizes) != 1:
        raise ValueError("runtime atlas frames must have one logical size")
    return sizes.pop()


def build_actor_manifest(
    atlas_payload: dict[str, object],
    *,
    actor_id: str,
    display_name: str | None = None,
    outfit_id: str = "default",
    atlas_image: str = "atlas.png",
    atlas_data: str = "atlas.json",
    speed_px_per_second: float = 96,
    idle_after_ms: int = 1200,
    scale: int = 3,
) -> ActorManifest:
    grouped = _group_frames(atlas_payload)
    stand = _complete_directions(grouped, "stand")
    source_idle = _complete_directions(grouped, "idle")
    source_walk = _complete_directions(grouped, "walk")

    # Older ChibiWeaver anchors were stored as one-frame `idle`. Promote their
    # first frame to the required stand state without pretending they animate.
    stand_source = stand or source_idle or source_walk
    if stand_source is None:
        raise ValueError("stand requires a four-direction stand, idle or walk source")
    stand_frames = {
        direction: [frames[0]]
        for direction, frames in stand_source.items()
    }

    source_idle_is_anchor = stand is None and source_idle is not None and all(
        len(frames) == 1 for frames in source_idle.values()
    )
    animations: dict[str, RuntimeAnimation] = {
        "stand": RuntimeAnimation(fps=1, loop=False, directions=stand_frames),
        "walk": (
            RuntimeAnimation(fps=8, loop=True, directions=source_walk)
            if source_walk
            else RuntimeAnimation(fps=8, loop=True, fallback="stand")
        ),
        "idle": (
            RuntimeAnimation(fps=2, loop=True, directions=source_idle)
            if source_idle and not source_idle_is_anchor
            else RuntimeAnimation(fps=2, loop=True, fallback="stand")
        ),
    }
    width, height = _atlas_frame_size(atlas_payload)
    normalized_id = _validate_actor_id(actor_id)
    return ActorManifest(
        actor_id=normalized_id,
        display_name=(display_name or normalized_id).strip(),
        outfit_id=outfit_id.strip() or "default",
        atlas=RuntimeAtlas(image=atlas_image, data=atlas_data),
        render=RuntimeRender(
            frame_width=width,
            frame_height=height,
            anchor_x=width // 2,
            anchor_y=max(0, height - 3),
            scale=scale,
        ),
        movement=RuntimeMovement(
            speed_px_per_second=speed_px_per_second,
            idle_after_ms=idle_after_ms,
        ),
        animations=animations,
    )


def export_actor_bundle(
    frames_root: str | Path,
    output_dir: str | Path,
    *,
    actor_id: str,
    display_name: str | None = None,
    outfit_id: str = "default",
    speed_px_per_second: float = 96,
    idle_after_ms: int = 1200,
    scale: int = 3,
) -> ActorManifest:
    root = Path(frames_root)
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    payload = export_atlas(
        discover_frames(root),
        root,
        output / "atlas.png",
        output / "atlas.json",
    )
    manifest = build_actor_manifest(
        payload,
        actor_id=actor_id,
        display_name=display_name,
        outfit_id=outfit_id,
        speed_px_per_second=speed_px_per_second,
        idle_after_ms=idle_after_ms,
        scale=scale,
    )
    (output / "actor.json").write_text(
        json.dumps(manifest.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return manifest
