from __future__ import annotations

from enum import StrEnum
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Direction(StrEnum):
    DOWN = "down"
    LEFT = "left"
    RIGHT = "right"
    UP = "up"


class SkinSpec(StrictModel):
    palette: str | None = None
    color: str | None = None


class EarAccessory(StrictModel):
    type: str
    side: Literal["character_left", "character_right", "both", "none"] = "none"
    palette: str | None = None
    color: str | None = None


class EarsSpec(StrictModel):
    shape: str
    palette: str | None = None
    outer_color: str | None = None
    inner_color: str | None = None
    accessory: str | EarAccessory | None = None


class HairSpec(StrictModel):
    style: str
    palette: str | None = None
    base: str | None = None
    highlight: str | None = None
    front_streak: str | None = None


class EyesSpec(StrictModel):
    style: str = "round_soft"
    palette: str | None = None
    iris: str | None = None


class OutfitSpec(StrictModel):
    outfit_id: str | None = None
    top: str
    bottom: str
    tights: str | None = None
    shoes: str | None = None
    palette: dict[str, str] = Field(default_factory=dict)
    silhouette_notes: list[str] = Field(default_factory=list)
    signature_details: list[str] = Field(default_factory=list)


class TailSpec(StrictModel):
    style: str
    palette: str | None = None
    color: str | None = None
    tip_color: str | None = None


class ReferenceImage(StrictModel):
    path: str
    role: Literal[
        "identity",
        "uniform",
        "race_outfit",
        "turnaround",
        "pose",
        "style",
    ]
    notes: str | None = None


class VisualSpec(StrictModel):
    schema_version: Literal[1] = 1
    character_id: str = "character"
    display_name: str | None = None
    body: str = "chibi_f_01"
    skin: SkinSpec
    ears: EarsSpec
    hair: HairSpec
    eyes: EyesSpec
    outfit: OutfitSpec
    tail: TailSpec
    signature_features: list[str] = Field(min_length=1)
    identity_invariants: list[str] = Field(default_factory=list)
    reference_images: list[ReferenceImage] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)

    @field_validator("character_id")
    @classmethod
    def validate_id(cls, value: str) -> str:
        normalized = value.strip().lower().replace(" ", "_")
        if not normalized or any(
            ch not in "abcdefghijklmnopqrstuvwxyz0123456789_-" for ch in normalized
        ):
            raise ValueError("character_id must contain only lowercase letters, digits, _ or -")
        return normalized


class MotionSpec(StrictModel):
    schema_version: Literal[1] = 1
    motion_id: str = Field(pattern=r"^[a-z][a-z0-9_-]*$")
    directions: list[Direction] = Field(default_factory=lambda: list(Direction), min_length=1)
    frame_count: int = Field(ge=1, le=32)
    fps: float = Field(gt=0, le=60)
    loop: bool = True
    in_place: bool = True
    anchor: Literal["bottom_center"] = "bottom_center"
    pose_notes: list[str] = Field(default_factory=list)

    @property
    def keys(self) -> list[str]:
        """Row-major sheet: one column per facing and one row per time step."""
        return [
            f"{self.motion_id}/{direction.value}/{index:03d}"
            for index in range(self.frame_count)
            for direction in self.directions
        ]

    @field_validator("directions")
    @classmethod
    def unique_directions(cls, value: list[Direction]) -> list[Direction]:
        if len(value) != len(set(value)):
            raise ValueError("directions must be unique")
        return value


class RenderProfile(StrictModel):
    schema_version: Literal[1] = 1
    profile_id: str
    mode: Literal["pixel", "chibi_hd"]
    frame_width: int = Field(ge=8, le=2048)
    frame_height: int = Field(ge=8, le=2048)
    character_height: int = Field(ge=1)
    palette_limit: int | None = Field(default=None, ge=2, le=256)
    alpha_threshold: int = Field(default=24, ge=0, le=255)
    antialias: bool = False
    resampling: Literal["nearest", "lanczos"] = "nearest"
    transparent_background: bool = True
    outline: Literal["none", "one_pixel"] = "one_pixel"
    padding: int = Field(default=2, ge=0, le=64)

    @model_validator(mode="after")
    def fit_character(self) -> RenderProfile:
        if self.character_height > self.frame_height - self.padding:
            raise ValueError("character_height must fit inside frame_height minus padding")
        if self.mode == "pixel" and (self.antialias or self.resampling != "nearest"):
            raise ValueError("pixel profiles require antialias=false and resampling=nearest")
        return self


def load_yaml_model(path: str | Path, model: type[BaseModel]) -> BaseModel:
    with Path(path).open("r", encoding="utf-8") as handle:
        data: Any = yaml.safe_load(handle)
    return model.model_validate(data)


def dump_yaml_model(value: BaseModel, path: str | Path) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as handle:
        yaml.safe_dump(
            value.model_dump(mode="json", exclude_none=True),
            handle,
            sort_keys=False,
            allow_unicode=True,
        )


class Identity(StrictModel):
    """One stable body, multiple looks. References are relative to the tool root."""

    slug: str = Field(pattern="^[a-z][a-z0-9-]*$")
    name: str = Field(min_length=1)
    identity: dict[str, Any]
    outfits: dict[str, dict[str, Any]] = Field(min_length=1)

    @model_validator(mode="after")
    def check_looks(self) -> Identity:
        if set(self.identity) != {"body", "skin", "eyes", "hair", "ears", "tail"}:
            raise ValueError("Expected body, skin, eyes, hair, ears, tail")
        for key, look in self.outfits.items():
            if (set(look) & self.identity.keys()) - {"tail"}:
                raise ValueError("Do not override permanent traits in an outfit")
            self.visual(key)
        return self

    def visual(self, outfit: str, replacement: OutfitSpec | None = None) -> VisualSpec:
        if outfit not in self.outfits:
            raise ValueError(f"No {outfit} for {self.slug}")
        fields = self.identity | self.outfits[outfit]
        if replacement:
            fields["outfit"] = replacement
            # Keep the existing outfit as a reference for body proportions only.
            for field in ("signature_features", "identity_invariants", "notes"):
                fields[field] = [
                    item
                    for item in fields.get(field, [])
                    if all(item in other.get(field, []) for other in self.outfits.values())
                ]
            fields["signature_features"] += [self.slug, *replacement.signature_details]
            fields["notes"].append("Use the old outfit references for body proportions only.")
        return VisualSpec(character_id=self.slug, display_name=self.name, **fields)
