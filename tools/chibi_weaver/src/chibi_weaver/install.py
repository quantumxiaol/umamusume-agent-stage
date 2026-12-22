"""Check a proposed enrollment before changing the two rosters and image files."""

from __future__ import annotations

import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from pydantic import Field

from .campus import OUTFITS, TRAINERS, check_base, identity_distance, staff_names
from .schemas import StrictModel


class Student(StrictModel):
    slug: str = Field(pattern=r"^[a-z][a-z0-9-]*$", max_length=64)
    name: str = Field(min_length=1, max_length=32, pattern=r"^[^<>&\x00-\x1f]+$")
    room: str = Field(pattern=r"^(ritto|miho)_[1-9][0-9]{2}$")
    morning: str
    training: str
    evening: str
    pastime: str


def write_batch(root: Path, files: dict[Path, bytes], apply: bool) -> list[str]:
    """Prepare all bytes first. Restore earlier files on a failed replacement."""
    root = root.resolve()
    before = {}
    for target, data in files.items():
        if target.resolve() != target or not target.is_relative_to(root):
            raise ValueError(f"Unsafe target {target}")
        previous = target.read_bytes() if target.exists() else None
        if previous != data:
            before[target] = previous
    if apply and before:
        created = []
        committed = []
        with TemporaryDirectory(dir=root, prefix=".chibi-") as workspace:
            for i, target in enumerate(before):
                (Path(workspace) / str(i)).write_bytes(files[target])
            try:
                for i, target in enumerate(before):
                    if not target.parent.exists():
                        created.extend(p for p in target.parents if not p.exists())
                        target.parent.mkdir(parents=True)
                    (Path(workspace) / str(i)).replace(target)
                    committed.append(target)
            except OSError:
                for target in reversed(committed):
                    old = before[target]
                    if old is None:
                        target.unlink()
                    else:
                        target.write_bytes(old)
                for p in created:
                    if not any(p.iterdir()):
                        p.rmdir()
                raise
    return [p.relative_to(root).as_posix() for p in before]


def registration_files(root: Path, student: Student, *, replace=False) -> dict[Path, bytes]:
    """Plan a roster update that can be committed atomically with art and clips."""
    root = root.resolve()
    game = root / "src/game"
    roster = game / "students.json"
    campus = game / "campus-life.json"
    names = json.loads(roster.read_bytes())
    life = json.loads(campus.read_bytes())
    slug = student.slug
    staff = staff_names(root) | TRAINERS
    if slug in {"trainer", "constructor", "prototype", *staff} or not student.name.strip():
        raise ValueError("Reserved slug or blank display name")
    existing = slug in names
    if not existing and (
        slug in life["routines"] or any(slug in ids for ids in life["rooms"].values())
    ):
        raise ValueError("Room or schedule already registered")
    if existing and not replace:
        raise ValueError("Existing student. Use --replace for base art only.")
    if student.name in staff.values() or any(
        v == student.name and k != slug for k, v in names.items()
    ):
        raise ValueError("Duplicate display name")
    routine = [student.morning, student.training, student.evening, student.pastime]
    # Start new residents with known, navigable scheduling destinations.
    patterns = list(life["routines"].values())
    for i, value in enumerate(routine):
        if value not in {row[i] for row in patterns}:
            raise ValueError(f"Unrecognized routine field {i + 1}: {value}")
    beds = life["rooms"].get(student.room)
    if existing:
        if (
            names[slug] != student.name
            or slug not in (beds or [])
            or routine != life["routines"][slug]
        ):
            raise ValueError("An art replacement may not change identity, dorm or schedule")
    elif not beds or len(beds) != 1:
        raise ValueError("Choose an existing room with one vacant bed")
    files = {}
    if not existing:
        names[slug] = student.name
        beds.append(slug)
        life["routines"][slug] = routine
        files[roster] = (json.dumps(names, indent=2, ensure_ascii=False) + "\n").encode()
        text = json.dumps(life, indent=2, ensure_ascii=False)
        text = re.sub(r"\[[^\]]+\]", lambda m: json.dumps(json.loads(m[0])), text)
        files[campus] = (text + "\n").encode()
    return files


def enrollment(root: Path, source: Path, student: Student, *, apply=False, replace=False) -> dict:
    root = root.resolve()
    slug = student.slug
    files = registration_files(root, student, replace=replace)
    existing = not files
    poses = []
    for label in OUTFITS:
        directory = source / label
        report, frames = check_base(directory)
        if not report["passed"]:
            raise ValueError(f"{label}: {report['errors']}")
        actor = json.loads((directory / "actor.json").read_bytes())
        if actor["outfit_id"].replace("_", "-") != label:
            raise ValueError(f"Wrong outfit_id for {label}")
        bundle = f"{slug}-{label}"
        actor_id = actor["actor_id"].replace("_", "-")
        if actor_id != bundle and not actor_id.startswith(bundle + "-"):
            raise ValueError(f"Expected actor_id {bundle} or {bundle}-<version>")
        target = root / "content/characters" / bundle
        if not existing and target.exists():
            raise ValueError(f"Unexpected existing directory {target}")
        for name in ["actor.json", "atlas.json", "atlas.png"]:
            files[target / name] = (directory / name).read_bytes()
        poses.append(frames)
    return {
        "applied": apply,
        "slug": slug,
        "head_palette_distance": identity_distance(*poses),
        "files": write_batch(root, files, apply),
    }
