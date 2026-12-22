"""Single-outfit staff turnarounds. Rebuild without the reference checkout or a model."""

import argparse
from dataclasses import dataclass
from pathlib import Path

from PIL import Image

from chibi_weaver.campus import STAGE, TOOL, TRAINERS, preview, staff_names
from chibi_weaver.cast.animation import base_poses, read_keys
from chibi_weaver.cast.assemble import export_base
from chibi_weaver.cast.ingest import cut_sprites, fit
from chibi_weaver.images import open_rgba
from chibi_weaver.install import write_batch
from chibi_weaver.schemas import Identity, load_yaml_model

DRAWINGS = TOOL / "drawings/staff"
OUTPUT = TOOL / "output/staff"


@dataclass(frozen=True)
class WalkColors:
    skin: str
    stockings: str
    shoes: str


def import_sheet(source: Path, folder: Path, *, trainers=False):
    # Fixed row order from the approved reference. No automatic row reassignment.
    keys = cut_sprites(open_rgba(source), 10, columns=5)
    folder.mkdir(exist_ok=True, parents=True)
    rows = [(key, 59) for key in TRAINERS] if trainers else [("akikawa-yayoi", 54), ("hayakawa-tazuna", 59)]
    for i, (slug, height) in enumerate(rows):
        strip = Image.new("RGBA", (320, 64))
        for j in range(5):
            strip.paste(fit(keys[i * 5 + j], height), (64 * j, 0))
        strip.save(folder / f"{slug}.png", optimize=True)


def build(folder: Path, drawings=DRAWINGS, *, trainers=False):
    files = {}
    staff = TRAINERS if trainers else staff_names(STAGE)
    for slug, name in staff.items():
        profile = load_yaml_model(TOOL / f"identities/{slug}.yaml", Identity)
        if (profile.slug, profile.name, set(profile.outfits)) != (slug, name, {"staff"}):
            raise ValueError(f"Check staff identity: {slug}")
        look = profile.visual("staff")
        palette = look.outfit.palette
        colors = WalkColors(look.skin.color, palette["stockings"], palette["shoes"])
        keys = read_keys(slug, "staff", drawings)
        accents = (palette["tie"], palette["gold"], palette["shoes"]) if trainers else ()
        frames = base_poses(keys, colors, look.eyes.iris, accents=accents)
        export_base(files, folder / slug, slug, name, look.outfit.outfit_id, frames)
        if drawings != DRAWINGS:
            files[DRAWINGS / f"{slug}.png"] = (drawings / f"{slug}.png").read_bytes()
    return files


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source", type=Path, help="Re-import the corresponding two-row sheet"
    )
    parser.add_argument("--trainers", action="store_true", help="Build male and female trainer looks only")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--replace", action="store_true", help="Allow replacing existing artwork")
    args = parser.parse_args()
    if args.trainers:
        OUTPUT = TOOL / "output/trainers"
    drawings = DRAWINGS
    if args.source:
        drawings = OUTPUT / "drawings"
        import_sheet(args.source, drawings, trainers=args.trainers)
    files = build(OUTPUT, drawings, trainers=args.trainers)
    preview(
        [OUTPUT / p.parent.name / "base" for p in files if p.name == "atlas.png"],
        OUTPUT / "staff.gif",
    )
    changed = write_batch(STAGE, files, apply=False)
    if args.apply:
        if not args.replace and any((STAGE / p).exists() for p in changed):
            parser.error("Check the preview and pass --replace to overwrite existing artwork")
        write_batch(STAGE, files, apply=True)
    for path in changed:
        print(path)
    print(
        f"{len(changed)} files {'changed' if args.apply else 'would change'}. Preview: {OUTPUT}/staff.gif"
    )
