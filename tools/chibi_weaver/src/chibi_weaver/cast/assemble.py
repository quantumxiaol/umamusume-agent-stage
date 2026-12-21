"""Rebuild the incoming class locally. Dry-run by default, only write art for registered IDs."""

import json
from pathlib import Path

from chibi_weaver.campus import OUTFITS, STAGE, TOOL, check_base
from chibi_weaver.install import registration_files, write_batch
from chibi_weaver.runtime import export_actor_bundle
from chibi_weaver.schemas import dump_yaml_model

from . import animation, pilots
from .design import designs, expressions
from .plan import Plan
from .review import compare

OUTPUT = TOOL / "output/intake"


def export_base(files, root: Path, key: str, name: str, slot: str, frames):
    for pose, frame in frames.items():
        path = root / "poses" / (pose + ".png")
        path.parent.mkdir(parents=True, exist_ok=True)
        frame.save(path)
    bundle = root / "base"
    export_actor_bundle(root / "poses", bundle, actor_id=key, display_name=name, outfit_id=slot)
    report, base = check_base(bundle)
    if not report["passed"] or report["warnings"]:
        raise ValueError(f"{key}: {report['errors']} {report['warnings']}")
    for filename in ("actor.json", "atlas.json", "atlas.png"):
        files[STAGE / "content/characters" / key / filename] = (bundle / filename).read_bytes()
    return base


def build(card, folder: Path, preview=False, drawings=animation.DRAWINGS):
    files = {}
    profile = folder / (card.slug + ".yaml")
    dump_yaml_model(card.profile(), profile)
    files[TOOL / "identities" / profile.name] = profile.read_bytes()
    for slot in OUTFITS:
        key = card.slug + "-" + slot
        frames, cast = animation.frames_for(card, slot, drawings)
        base = export_base(files, folder / key, key, card.name, slot, frames)
        sheets = pilots.animate(base, cast, animation.perform, key)
        files.update(pilots.save_candidates(sheets, folder / "clips", key, preview))
    return files


def assemble(
    plan: Plan,
    folder: Path,
    *,
    drawings=animation.DRAWINGS,
    preview=False,
    student=None,
    apply=False,
    replace=False,
):
    """Stage all candidates, compare them and commit the entire validated set together."""
    slugs = plan.slugs
    cards = designs()
    names = json.loads((STAGE / "src/game/students.json").read_bytes())
    if missing := set(slugs) - cards.keys():
        raise ValueError(f"Add design records to classmates.txt: {sorted(missing)}")
    if missing := set(slugs) - expressions().keys():
        raise ValueError(f"Calibrate the two outfits in expressions.txt: {sorted(missing)}")
    registration = {}
    if student is not None:
        if slugs != [student.slug] or cards[student.slug].name != student.name:
            raise ValueError("Student registration must match the single selected design")
        registration = registration_files(STAGE, student, replace=replace)
    files = {}
    for slug in slugs:
        if slug in names and names[slug] != cards[slug].name:
            raise ValueError(f"Student name mismatch: {slug}")
        if slug not in names and not registration and apply:
            raise ValueError(f"Use --student with a room and schedule to enroll {slug}")
        if drawings != animation.DRAWINGS:
            filename = slug + ".png"
            files[animation.DRAWINGS / filename] = (drawings / filename).read_bytes()
        files.update(build(cards[slug], folder, preview, drawings))
    report = compare(slugs, drawings, folder, built=True, stage=STAGE)
    files.update(registration)
    changed = write_batch(STAGE, files, False)
    report.update(files=changed, applied=False)
    report["png_bytes"] = {
        "before": sum(
            (STAGE / p).stat().st_size
            for p in changed
            if p.endswith(".png") and (STAGE / p).is_file()
        ),
        "after": sum(len(files[STAGE / p]) for p in changed if p.endswith(".png")),
    }
    save_report(folder, report)
    check_duplicates(report)
    if apply:
        collisions = [p for p in changed if (STAGE / p).exists() and STAGE / p not in registration]
        if collisions and not replace:
            raise ValueError(f"Use --replace to update existing files, including {collisions[0]}")
        report["files"] = write_batch(STAGE, files, True)
        report["applied"] = True
        save_report(folder, report)
    return report


def check_duplicates(report):
    for slot, quality in report["silhouettes"].items():
        if quality["duplicate_masks"]:
            raise ValueError(
                f"Identical {slot} silhouettes: {quality['duplicate_masks']}. See the review sheets."
            )


def save_report(folder, report):
    (folder / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
