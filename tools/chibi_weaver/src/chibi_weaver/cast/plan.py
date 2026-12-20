"""Prepare drawing jobs from the user's references. No model calls are made here."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Annotated, Literal

import yaml
from PIL import Image
from pydantic import Field, field_validator

from chibi_weaver.campus import OUTFITS, STAGE, TOOL
from chibi_weaver.images import open_rgba
from chibi_weaver.schemas import StrictModel

from .animation import DRAWINGS, KEY_COLUMNS, read_keys

GROUP_SIZE = 24
PLAN = "cast.json"
Slug = Annotated[str, Field(pattern=r"^[a-z][a-z0-9-]*$", max_length=64)]


class Plan(StrictModel):
    """Freeze the order once, so a later roster edit cannot reorder the sheet."""

    version: Literal[1] = 1
    slugs: list[Slug] = Field(min_length=1)

    @field_validator("slugs")
    @classmethod
    def unique(cls, slugs):
        if len(set(slugs)) != len(slugs):
            raise ValueError("Each student must occur once in a job")
        return slugs

    @classmethod
    def read(cls, job: Path):
        return cls.model_validate_json((job / PLAN).read_bytes())

    def groups(self):
        for start in range(0, len(self.slugs), GROUP_SIZE):
            yield start, self.slugs[start : start + GROUP_SIZE]


def stem(start: int, outfit: str, view: str):
    if view == "down":
        return f"block{start:02}" if outfit == "uniform" else f"wardrobe{start}"
    return f"{outfit}-{view}{start}"


def grid(count: int):
    columns = min(6, count)
    return columns, (count + columns - 1) // columns


def reference_pairs(root: Path, slugs: list[str]):
    """Pair the school uniform with the main JSF, ignoring numbered variants."""
    result = {}
    for folder in sorted(root.iterdir()):
        slug = re.sub(r"[._]+", "-", folder.name.lower())
        if slug not in slugs or not folder.is_dir():
            continue
        if slug in result:
            raise ValueError(f"Duplicate reference folder for {slug}")
        pair = []
        for prefix in ("ZF_", "JSF_"):
            paths = sorted(
                p
                for p in folder.glob(prefix + "*")
                if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
                and not re.match(r"JSF_\d+_", p.name)
            )
            if len(paths) != 1:
                raise ValueError(
                    f"Expected one primary {prefix} reference for {slug}, got {len(paths)}"
                )
            pair.append(paths[0])
        result[slug] = pair
    if missing := set(slugs) - result.keys():
        raise ValueError(f"Missing reference folders: {', '.join(sorted(missing))}")
    return result


def references(group, pairs):
    """Within each cell show a head close-up, then both full length outfits."""
    columns, rows = grid(len(group))
    board = Image.new("RGB", (columns * 480, rows * 320), "#ebeef5")
    for i, slug in enumerate(group):
        x, y = i % columns * 480, i // columns * 320
        for j, outfit in enumerate(OUTFITS):
            art = open_rgba(pairs[slug][j]) if pairs else read_keys(slug, outfit)["down"]
            if not art.getbbox():
                raise ValueError(f"Empty reference for {slug}/{outfit}")
            if not pairs:
                art = art.resize((384, 384), Image.Resampling.NEAREST)
            art = art.crop(art.getbbox())
            if j == 0:
                head = art.crop((0, 0, art.width, max(1, round(art.height * 0.39))))
                head = head.crop(head.getbbox())
                head.thumbnail((190, 296), Image.Resampling.LANCZOS)
                board.paste(head, (x + (190 - head.width) // 2, y + (320 - head.height) // 2), head)
            art.thumbnail((140, 300), Image.Resampling.LANCZOS)
            board.paste(
                art, (x + 190 + j * 144 + (140 - art.width) // 2, y + 310 - art.height), art
            )
    return board


def style_board():
    """The original cast calibrates line weight and proportions, never identity."""
    board = Image.new("RGBA", (4 * 64, 64))
    for index, slug in enumerate(("silence-suzuka", "special-week", "rice-shower", "tokai-teio")):
        atlas = STAGE / "content/characters" / (slug + "-uniform") / "atlas.png"
        board.paste(open_rgba(atlas).crop((0, 0, 64, 64)), (64 * index, 0))
    return board.resize((1024, 256), Image.Resampling.NEAREST)


DIRECTIONS = {
    "left": "True left-facing profile, nose and toes point LEFT. Tail trails right. Show accessories on the viewer's RIGHT of the front reference.",
    "right": "True right-facing profile, nose and toes point RIGHT. Tail trails left. Show accessories on the viewer's LEFT of the front reference.",
    "up": "Back view, facing fully away. No face visible. Show the back of the outfit, hair, ears and tail. Reverse the screen side of asymmetric ornaments.",
    "rest": "Face the viewer, eyes open, gentle expression, arms down beside hips, empty hands. No waves, salutes, held items or bubbles.",
}


def prompts(start: int, group: list[str], briefs: dict):
    cols, rows = grid(len(group))
    count = len(group)
    layout = (
        f"Transparent PNG. Grid width {cols}, height {rows}. Full figure count {count}, in "
        "reference order, left to right, top to bottom. "
    )
    if count % cols:
        layout += f"Leave the last {cols - count % cols} cells empty. "
    layout += (
        "One figure centred per cell on a common foot baseline. Keep padding on all sides. "
        "Keep ears, hair tips, tail and both shoes visible. No text, grid, shadows or scenery. "
        "Crisp 16-bit RPG pixel clusters, coloured outlines, about 2.4 heads tall at 56px. "
        "Keep individual proportions, eye shapes, coat markings and anatomical accessory sides."
    )
    front = stem(start, "uniform", "down")
    for outfit in OUTFITS:
        for view in KEY_COLUMNS:
            if view != "down":
                task = (
                    f"Use {stem(start, outfit, 'down')}.png as the edit target. "
                    "Keep every identity, outfit, hairstyle and slot. Standing at rest. "
                    + DIRECTIONS[view]
                )
            else:
                if outfit == "uniform":
                    task = (
                        f"Use ref{start}.png for identity (left close-up) and uniform (middle). "
                        "Use style.png for proportions and rendering only. Front view. "
                        "Lavender sailor blouse, white pleated skirt, brown loafers. "
                        "Choose a signature gesture and expression for each student. Vary hand "
                        "placement, head tilt, shoulder line and stance. Avoid repeated bodies."
                    )
                    hint = "portrait"
                else:
                    task = (
                        f"Edit {front}.png. Replace the uniform using the right-hand full outfit "
                        f"of each matching cell in ref{start}.png. Preserve face, gesture, hair, "
                        "ears, tail and placement. No leftover uniform pieces."
                    )
                    hint = "costume"
                task += "\n" + "\n".join(
                    f"{i}. {slug} — {briefs[slug][hint]}" for i, slug in enumerate(group, 1)
                )
            yield stem(start, outfit, view), layout + "\n" + task + "\n"


def prepare(job: Path, plan: Plan, source: Path | None):
    if job.exists() and any(job.iterdir()):
        raise ValueError(
            f"Use an empty job folder to preserve previous prompts and drawings: {job}"
        )
    briefs = yaml.safe_load((TOOL / "briefs.yaml").read_text(encoding="utf8"))
    for slug in plan.slugs:
        if not all(briefs.get(slug, {}).get(k) for k in ("portrait", "costume")):
            raise ValueError(f"Add portrait and costume notes for {slug} in briefs.yaml")
    pairs = reference_pairs(source, plan.slugs) if source else None
    if not pairs:
        for slug in plan.slugs:
            if not (DRAWINGS / (slug + ".png")).is_file():
                raise ValueError(
                    f"No drawing for {slug}. Supply --references with ZF and JSF images"
                )
    (job / "prompts").mkdir(parents=True)
    (job / "sheets").mkdir()
    style_board().save(job / "style.png")
    for start, group in plan.groups():
        references(group, pairs).save(job / f"ref{start}.png")
        for name, text in prompts(start, group, briefs):
            (job / "prompts" / f"{name}.txt").write_text(text, encoding="utf8")
    (job / PLAN).write_text(plan.model_dump_json(indent=2) + "\n", encoding="utf8")
