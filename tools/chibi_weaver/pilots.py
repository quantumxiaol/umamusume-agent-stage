"""Build the six pilot animation packs from the supplied Stage atlases.

Only these poses have hand-placed joints. Don't extrapolate them to other students.
Run from tools/chibi_weaver. Default output is a local contact sheet + GIFs + candidates.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass

from PIL import Image, ImageDraw

from chibi_weaver.campus import STAGE, TOOL, read_base
from chibi_weaver.images import lock_shared_palette
from chibi_weaver.install import write_batch
from chibi_weaver.motions import compose, encode_sheet, specs, validate_sheet

INK = "#432639"
WHITE = "#fff4df"
GOLD = "#ffca58"


@dataclass(frozen=True)
class Pose:
    left: int
    right: int
    eyes: int
    skin: str
    mouth: int
    lip: int
    hem: int
    stockings: str = "#ede7ff"
    shoes: str = "#713843"
    ear: int = 25


RIGS = {
    "silence-suzuka-uniform": Pose(27, 35, 22, "#f9e4cc", 31, 27, 45),
    "silence-suzuka-race-outfit": Pose(28, 35, 20, "#dedab0", 31, 24, 44, "#575060", "#82613e"),
    "special-week-uniform": Pose(27, 35, 23, "#fddcbb", 31, 29, 46, ear=21),
    "special-week-race-outfit": Pose(27, 35, 21, "#fce2cf", 31, 26, 44, "#8766ac", "#b22b68", 23),
    "tokai-teio-uniform": Pose(29, 36, 22, "#fde6c8", 32, 27, 45),
    "tokai-teio-race-outfit": Pose(23, 32, 23, "#fee9d5", 28, 28, 45, "#fcf2eb", "#47488b", 21),
}


def expression(im, r, action, phase):
    d = ImageDraw.Draw(im)
    y = r.eyes
    x, m = r.mouth, r.lip
    for i, c in enumerate((r.left, r.right)):
        sign = 1 if i else -1
        if action in ("sleep", "happy", "sad") or (action == "blink" and phase):
            d.rectangle((c - 1, y, c + 2, y + 3), r.skin)
            slope = 1 if action == "happy" else -1
            d.line(
                [(c - 1, y + 2 + slope), (c, y + 2), (c + 1, y + 2), (c + 2, y + 2 + slope)], INK
            )
        if action == "happy" or (action == "angry" and phase):
            d.line((c - 1, y + 4, c + 1, y + 4), "#f08d87")
        if action == "angry":
            d.line((c - 2 * sign, y + 1, c + 2 * sign, y - 1), INK, 2)
        if action == "surprised":
            d.line((c - 1, y - 2, c + 1, y - 2), INK)
    if action == "sad":
        t = y + 4 + phase
        d.line((r.right + 1, t, r.right + 1, t + 2), "#52adcd")
        d.point((r.right + 1, t + 1), WHITE)
        d.line([(x - 1, m + 1), (x, m), (x + 1, m + 1)], INK)
    if (action == "talk" and phase) or action == "surprised":
        d.rectangle((x - 1, m - 1, x + 1, m + 1), INK)
        d.line((x, m, x, m + 1), "#f1757a")
    speech(d, r, action, phase)


def speech(d, r, action, phase):
    x, m = r.mouth, r.lip
    if action == "happy":
        d.line([(x - 1, m), (x, m + 1), (x + 1, m)], INK)
        # Keep the heart within the width of the silhouette.
        a, b = r.right + 5, 10 - phase * 2
        for j, row in enumerate(
            ("0110110", "1221221", "1232221", "1222221", "0122210", "0012100", "0001000")
        ):
            for k, p in enumerate(row):
                if p != "0":
                    d.point((a + k, b + j), [None, INK, "#ec4065", WHITE][int(p)])
    if action == "surprised":
        a, b = r.right + 6, 10 - phase
        d.rectangle((a, b, a + 2, b + 6), INK)
        d.line((a + 1, b + 1, a + 1, b + 5), GOLD)
        d.rectangle((a, b + 8, a + 2, b + 10), INK)
        d.point((a + 1, b + 9), WHITE)


def twitch(im, r, action):
    # Slide the free tip along a short arc with the root pinned.
    if action == "ear_twitch":
        left, top, right, bottom = r.ear - 4, 3, r.ear + 4, 12
    else:
        left, top, right, bottom = 37 if r.stockings == "#575060" else 38, 48, 50, 61
    for y in range(top, bottom):
        dx = (bottom - y + 1) // 4 if action == "ear_twitch" else -min(3, (y - top + 2) // 3)
        if dx:
            strip = im.crop((left, y, right, y + 1))
            im.paste(0, (left, y, right, y + 1))
            im.paste(strip, (left + dx, y), strip)


def seated(stand, r, action, phase):
    im = Image.new("RGBA", (64, 64))
    d = ImageDraw.Draw(im)
    x = r.mouth
    # Small wooden stool, knees tucked below the pleats.
    for a in (x - 8, x + 6):
        d.rectangle((a, 50, a + 2, 59), INK)
        d.line((a + 1, 51, a + 1, 58), "#ad6244")
    d.rectangle((x - 10, 47, x + 10, 52), INK)
    d.rectangle((x - 9, 48, x + 9, 51), "#bc7350")
    for a in (x - 4, x + 4):
        d.rounded_rectangle((a - 2, 48, a + 2, 59), 1, r.stockings, INK)
        d.rectangle((a - 2, 56, a + 2, 60), r.shoes, INK)
        d.point((a - 1, 57), WHITE)
    delta = 5 - phase
    # Preserve the tail behind the seat. Keep the original trim and the bow.
    body = stand.crop((0, 0, 64, r.hem + 1))
    tail = stand.crop((38, r.hem + 1, 51, 56))
    im.paste(tail, (38, r.hem + delta + 1), tail)
    if action != "sit":
        # Remove the lowered hands before drawing raised forearms.
        for i in (x - 11, x + 8):
            body.paste(0, (i, 34, i + 4, 40))
    im.paste(body, (0, delta), body)
    if action == "sit":
        return im
    return hold(im, r, action, phase, delta)


def hold(im, r, action, phase, delta, elbow=42):
    d = ImageDraw.Draw(im)
    x = r.mouth
    y = r.lip + delta + (5 if action == "read" or not phase else 0)
    if action == "read":
        # Cover, page block, moving page and bookmark.
        for s in (-1, 1):
            d.polygon(
                [(x, y + 2), (x + 9 * s, y), (x + 9 * s, y + 10), (x, y + 12)], "#255576", INK
            )
            d.polygon(
                [(x + s, y + 1), (x + 8 * s, y - 1), (x + 8 * s, y + 7), (x + s, y + 9)],
                WHITE,
                "#99603a",
            )
            d.line((x + s * 3, y + 3, x + s * 6, y + 2), "#c58d68")
        d.line((x, y + 2, x, y + 11), INK)
        if phase:
            d.polygon(
                [(x, y + 1), (x - 4, y - 2), (x - 4, y + 5), (x, y + 8)], "#fffef8", "#cc9561"
            )
        d.line((x + 4, y + 8, x + 4, y + 11), "#c73740")
        grip = 9
    else:
        d.ellipse((x - 6, y, x + 6, y + 7), "#cc6c32", INK)
        d.ellipse((x - 5, y + 1, x + 5, y + 5), GOLD)
        for a in (x - 3, x, x + 3):
            d.line((a, y + 2, a - 1, y + 3), WHITE)
        grip = 6
    for s in (-1, 1):
        a = x + s * grip
        d.line((x + s * 8, elbow, a, y + 5), INK, 5)
        d.line((x + s * 8, elbow, a, y + 5), r.stockings, 3)
        d.rounded_rectangle((a - 2, y + 3, a + 2, y + 7), 1, r.skin, INK)
    return im


def sleep(stand, r, phase):
    im = Image.new("RGBA", (64, 64))
    d = ImageDraw.Draw(im)
    # The bedroom already has pillows and a duvet. Keep the head and shoulders
    # on transparent pixels above row 39. Only the gallery needs the quilt.
    head = stand.crop((0, 0, 64, 41))
    im.paste(head, (32 - r.mouth, 1 - phase), head)
    y = 40 - phase
    d.rounded_rectangle((17, y, 46, 60), 3, "#9dc3e2", "#5b668b")
    d.rounded_rectangle((19, y + 3, 44, 57), 2, "#bfdeea")
    d.rounded_rectangle((17, y, 46, y + 6), 2, "#fffdf2", "#738baa")
    for x in [23, 31, 39]:
        d.line((x, y + 10, x, 55), "#e9f5f4")
    return im


def stride(base, r, direction, phase):
    # Contact, high knee, opposite contact, opposite recovery.
    pose = base[f"walk/{direction}/{phase // 2:03d}"].copy()
    if phase % 2 == 0:
        return pose
    side = {"left": -1, "right": 1}.get(direction, 0)
    foot = 1 if phase == 1 else -1
    if direction == "up":
        foot = -foot
    x = 32 + side
    im = Image.new("RGBA", (64, 64))
    draw = ImageDraw.Draw(im)

    def leg(hip, knee, ankle, foot_x):
        draw.line([hip, knee, ankle], INK, 5, joint="curve")
        draw.line([hip, knee, ankle], r.stockings, 3, joint="curve")
        draw.line([ankle, foot_x], INK, 5)
        draw.line([ankle, foot_x], r.shoes, 3)
        draw.point(ankle, WHITE)

    # The trailing edge of the hair and tail extends below the skirt.
    # Preserve it behind the recovering leg instead of cutting it off at the hem.
    if direction != "up":
        left, right = (14, 25) if side > 0 else (38, 50)
        trail = pose.crop((left, r.hem + 1, right, 53))
        im.paste(trail, (left + side, r.hem + 2), trail)

    if side:
        reach = 7 if foot == 1 else 5
        leg((x, 43), (x + side * reach, 49), (x - side * 5, 52), (x - side * 7, 49))
        leg((x, 43), (x, 51), (x - side * 4, 58), (x, 58))
    else:
        leg((x - 3 * foot, 43), (x - 3 * foot, 52), (x - 3 * foot, 58), (x - 6 * foot, 58))
        leg((x + 3 * foot, 43), (x + 5 * foot, 48), (x + 4 * foot, 53), (x + 7 * foot, 53))
    body = pose.crop((0, 0, 64, r.hem + 1))
    im.paste(body, (side, 1), body)
    if direction == "up":
        # Look down the back. Keep the tail between the legs, on the near layer.
        trail = pose.crop((27, r.hem + 1, 36, 52))
        im.paste(trail, (27, r.hem + 2), trail)
    return im


def build(base, r, action, direction, phase):
    if action == "run":
        im = stride(base, r, direction, phase)
    else:
        im = base["stand/down/000"].copy()
        expression(im, r, action, phase)
        if action in {"ear_twitch", "tail_sway"} and phase:
            twitch(im, r, action)
        if action in {"sit", "read", "eat"}:
            im = seated(im, r, action, phase)
        if action == "sleep":
            im = sleep(im, r, phase)
    l, _, right, bottom = im.getbbox()
    # Re-anchor the whole pose. No scaling or interpolation of source pixels.
    out = Image.new("RGBA", (64, 64))
    out.paste(im, (32 - (l + right) // 2, 61 - bottom))
    return out


def render(bundle):
    base = read_base(STAGE / "content/characters" / bundle)
    rig = RIGS[bundle]
    return animate(base, rig, build, bundle)


def animate(base, rig, pose_for, bundle):
    sheets = {}
    for action, spec in specs().items():
        raw = [
            pose_for(base, rig, action, d, phase)
            for phase in range(spec.frame_count)
            for d in spec.directions
        ]
        colored = lock_shared_palette(raw, 32)
        sheet = compose(spec, dict(zip(spec.keys, colored, strict=True)))
        warnings = validate_sheet(sheet, spec)
        if warnings:
            raise ValueError(f"{bundle}: {warnings}")
        sheets[action] = sheet
    return sheets


def review(sheets, tick):
    page = Image.new("RGB", (256, 4 * 78), "#e1ebed")
    draw = ImageDraw.Draw(page)
    n = 0
    for action, spec in specs().items():
        sheet = sheets[action]
        row = int(tick * spec.fps / 10) % spec.frame_count
        for i, d in enumerate(spec.directions):
            x, y = (n % 4) * 64, (n // 4) * 78
            frame = sheet.crop((i * 64, row * 64, i * 64 + 64, row * 64 + 64))
            page.paste(frame, (x, y + 14), frame)
            draw.rectangle((x, y, x + 63, y + 13), fill="#253941")
            draw.text((x + 2, y), action if action != "run" else "run " + d, fill="white")
            n += 1
    return page.resize((512, 624), Image.Resampling.NEAREST)


def save_candidates(sheets, out, bundle, preview=True):
    folder = out / bundle
    folder.mkdir(parents=True, exist_ok=True)
    files = {}
    for action, sheet in sheets.items():
        path = folder / (action + ".png")
        target = STAGE / "src/art/motions" / bundle / path.name
        files[target] = encode_sheet(sheet)
        path.write_bytes(files[target])
    if preview:
        pages = [review(sheets, t) for t in range(32)]
        pages[0].save(
            out / (bundle + ".gif"), save_all=True, append_images=pages[1:], duration=100, loop=0
        )
        pages[16].save(out / (bundle + ".png"))
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    files = {}
    out = TOOL / "output/pilots"
    for bundle in RIGS:
        sheets = render(bundle)
        files.update(save_candidates(sheets, out, bundle))
        print(bundle, "OK")
    if args.apply and not args.replace and any(target.exists() for target in files):
        raise ValueError("Use --replace to update installed motions")
    changed = write_batch(STAGE, files, args.apply)
    print(len(changed), "changed" if args.apply else "would change", "· previews in", out)


if __name__ == "__main__":
    main()
