"""Review a candidate next to its installed portrait, before touching Stage."""

import warnings
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from chibi_weaver.campus import OUTFITS, STAGE, identity_distance, read_base, silhouette_groups
from chibi_weaver.images import open_rgba
from chibi_weaver.schemas import Direction

from .animation import read_keys
from .design import expressions
from .ingest import fit, source_frames

COLUMNS = ["Live", "Candidate", "Outline", "Left", "Right", "Back", "Rest"]
CLIPS = ["blink", "read", "run"]


def installed(root: Path, slot: str):
    suffix = "-" + slot
    result = {}
    for path in sorted((root / "content/characters").glob(f"*{suffix}/atlas.png")):
        try:
            result[path.parent.name.removesuffix(suffix)] = open_rgba(path).crop((0, 0, 64, 64))
        except OSError as exc:
            # A damaged live atlas should be repairable using a verified drawing.
            warnings.warn(f"Cannot preview installed portrait {path}: {exc}", stacklevel=2)
    return result


def collisions(poses, selected):
    """Block identical full masks and flag shared upper-body shapes for inspection."""
    masks = defaultdict(list)
    for slug, im in poses.items():
        alpha = im.getchannel("A")
        crop = alpha.crop(alpha.getbbox())
        masks[(crop.size, crop.tobytes())].append(slug)
    duplicates = [ids for ids in masks.values() if len(ids) > 1 and selected.intersection(ids)]
    groups = silhouette_groups(poses)
    groups["review"] = [ids for ids in groups["review"] if selected.intersection(ids)]
    groups["duplicate_masks"] = duplicates
    return groups


def face_page(rows, path):
    """Left: actual game scale. Right: the 56px reference grid for expressions.txt."""
    page = Image.new("RGB", (714, 30 + len(rows) * 242), "#fff0ce")
    d = ImageDraw.Draw(page)
    for x, title in [
        (20, "Live"),
        (92, "Draft"),
        (170, "Outline"),
        (296, "Face coordinates at height 56"),
    ]:
        d.text((x, 9), title, "#613724")
    for i, (slug, live, front, face) in enumerate(rows):
        y = 30 + i * 242
        d.line((0, y, 714, y), "#d69255")
        d.text((20, y + 24), slug, "#613724")
        mask = Image.new("RGBA", front.size, "#37283e")
        mask.putalpha(front.getchannel("A"))
        for j, im in enumerate((live, front, mask)):
            if im is not None:
                page.paste(im, (17 + j * 74, y + 77), im)
        zoom = face.crop((10, 10, 54, 36)).resize((352, 208), Image.Resampling.NEAREST)
        page.paste(zoom, (298, y + 22), zoom)
        for v in range(10, 54):
            x = 302 + (v - 10) * 8
            tick = 7 if v % 5 == 0 else 3
            d.line((x, y + 21 - tick, x, y + 21), "#93532b")
            d.line((x, y + 230, x, y + 230 + tick), "#93532b")
            if v % 5 == 0:
                d.text((x - 6, y + 2), str(v), "#613724")
            if v < 36:
                ty = y + 26 + (v - 10) * 8
                d.line((297 - tick, ty, 297, ty), "#93532b")
                d.line((650, ty, 650 + tick, ty), "#93532b")
                if v % 5 == 0:
                    d.text((270, ty - 6), str(v), "#613724")
    page.save(path)


def proof(plan, source, out, slot):
    """Catch a repeated template after the first front sheet, before drawing other views."""
    live = installed(STAGE, slot)
    marks = expressions()
    rows, pages = [], []
    for start, group in plan.groups():
        for slug, photo in source_frames(source, start, group, slot, "down").items():
            height = marks[slug].height if slug in marks else 56
            front = fit(photo, height)
            standard = fit(photo, 56)
            rows.append((slug, live.get(slug), front, standard))
            # Compare the source shapes before student-specific scaling.
            live[slug] = standard
            if len(rows) == 5 or slug == plan.slugs[-1]:
                pages.append(f"faces-{slot}-{len(pages) + 1:02}.png")
                face_page(rows, out / pages[-1])
                rows.clear()
    return pages, collisions(live, set(plan.slugs))


def page(rows, output, built):
    label, step = 150, 68
    titles = COLUMNS + (CLIPS if built else [])
    image = Image.new("RGB", (label + len(titles) * step, 28 + len(rows) * step), "#283346")
    draw = ImageDraw.Draw(image)
    for col, title in enumerate(titles):
        draw.text((label + col * step + 3, 7), title, "#fff6df")
    for row, (slug, slot, frames) in enumerate(rows):
        y = 28 + row * step
        fill = "#ffe4b6" if slot == "uniform" else "#fff1d7"
        draw.rectangle((0, y, image.width, y + step - 1), fill=fill)
        draw.text((8, y + 16), slug, "#3d2734")
        draw.text((8, y + 35), slot, "#996040")
        for col, frame in enumerate(frames):
            if frame is not None:
                image.paste(frame, (label + col * step + 2, y + 2), frame)
    image.save(output)


def compare(slugs, drawings: Path, out: Path, *, built=False, stage=STAGE):
    """Use the actual packed, quantized frames whenever a build is available."""
    out.mkdir(parents=True, exist_ok=True)
    portraits = {slot: installed(stage, slot) for slot in OUTFITS}
    rows, pages, warnings = [], [], []
    distances = {}
    for i, slug in enumerate(slugs):
        looks = []
        for slot in OUTFITS:
            key = f"{slug}-{slot}"
            keys = read_keys(slug, slot, drawings)
            clips = []
            if built:
                base = read_base(out / key / "base")
                looks.append(base)
                for direction in Direction:
                    keys[direction] = base[f"idle/{direction}/000"]
                for clip in CLIPS:
                    sheet = open_rgba(out / "clips" / key / (clip + ".png"))
                    x = 64 if clip == "run" else 0
                    clips.append(sheet.crop((x, 64, x + 64, 128)))
            front = keys["down"]
            if ImageOps.mirror(keys["left"]).tobytes() == keys["right"].tobytes():
                warnings.append(f"{key}: mirrored profiles, check asymmetric details")
            if front.tobytes() == keys["rest"].tobytes():
                warnings.append(f"{key}: check greeting and hands-down pose")
            outline = Image.new("RGBA", front.size, "#392e43")
            outline.putalpha(front.getchannel("A"))
            live = portraits[slot].get(slug)
            rows.append(
                (
                    slug,
                    slot,
                    [
                        live,
                        front,
                        outline,
                        keys["left"],
                        keys["right"],
                        keys["up"],
                        keys["rest"],
                        *clips,
                    ],
                )
            )
            portraits[slot][slug] = front
        if built:
            distances[slug] = identity_distance(*looks)
        if len(rows) >= 16 or i == len(slugs) - 1:
            pages.append(f"review-{len(pages) + 1:02}.png")
            page(rows, out / pages[-1], built)
            rows.clear()
    return {
        "students": list(slugs),
        "pages": pages,
        "warnings": warnings,
        "head_palette_distance": distances,
        "review_outfits": [s for s, d in distances.items() if d > 0.55],
        "silhouettes": {slot: collisions(poses, set(slugs)) for slot, poses in portraits.items()},
    }
