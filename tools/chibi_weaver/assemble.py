"""Rebuild the incoming class locally. Dry-run by default, only write art for registered IDs."""

import argparse
import json
from pathlib import Path

import cast_animation
import pilots
from chibi_weaver.campus import OUTFITS, STAGE, TOOL, check_base
from chibi_weaver.images import open_rgba
from chibi_weaver.install import write_batch
from chibi_weaver.motions import encode_sheet
from chibi_weaver.runtime import export_actor_bundle
from chibi_weaver.schemas import dump_yaml_model
from pixel_student import designs

OUTPUT = TOOL / "output/intake"


def build(card, folder: Path, preview=False):
    files = {}
    profile = folder / (card.slug + ".yaml")
    dump_yaml_model(card.profile(), profile)
    files[TOOL / "identities" / profile.name] = profile.read_bytes()
    for slot in OUTFITS:
        key = card.slug + "-" + slot
        frames, cast = cast_animation.frames_for(card, slot)
        root = folder / key
        for pose, frame in frames.items():
            path = root / "poses" / (pose + ".png")
            path.parent.mkdir(parents=True, exist_ok=True)
            frame.save(path)
        bundle = root / "base"
        export_actor_bundle(
            root / "poses", bundle, actor_id=key, display_name=card.name, outfit_id=slot
        )
        # Each look already shares a palette. Index the completed atlas once
        # so the selector downloads the same pixels at a fraction of the size.
        atlas = bundle / "atlas.png"
        atlas.write_bytes(encode_sheet(open_rgba(atlas)))
        report, base = check_base(bundle)
        if not report["passed"] or report["warnings"]:
            raise ValueError(f"{key}: {report['errors']} {report['warnings']}")
        for name in ("actor.json", "atlas.json", "atlas.png"):
            files[STAGE / "content/characters" / key / name] = (bundle / name).read_bytes()
        sheets = pilots.animate(base, cast, cast_animation.perform, key)
        files.update(pilots.save_candidates(sheets, folder / "clips", key, preview))
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slug", action="append")
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    cards = designs()
    names = json.loads((STAGE / "src/game/students.json").read_bytes())
    files = {}
    for slug in args.slug or cards:
        if slug not in cards:
            parser.error(f"Unknown student: {slug}")
        if args.apply and names.get(slug) != cards[slug].name:
            parser.error(f"Register {slug} in Stage first")
        files.update(build(cards[slug], OUTPUT, args.preview))
        print(slug, "OK", flush=True)
    if args.apply and not args.replace and any(f.exists() for f in files):
        parser.error("Use --replace to overwrite previously installed artwork")
    changed = write_batch(STAGE, files, args.apply)
    print(len(changed), "changed" if args.apply else "would change", "· candidates in", OUTPUT)


if __name__ == "__main__":
    main()
