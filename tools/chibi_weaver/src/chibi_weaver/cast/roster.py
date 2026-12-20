"""Animate the additional student looks calibrated in poses.yaml.

Read the original Stage sprites only. Without --apply, all candidates stay in
output/roster. No image or model services are involved.
"""

from __future__ import annotations

import argparse
from collections import Counter
from dataclasses import dataclass
from statistics import median

import cv2
import numpy as np
import yaml
from PIL import Image, ImageDraw
from pydantic import model_validator

from chibi_weaver.campus import OUTFITS, STAGE, TOOL, read_base
from chibi_weaver.install import write_batch
from chibi_weaver.schemas import StrictModel

from . import pilots
from .pilots import INK, WHITE, Pose

Span = tuple[int, int]


class Marks(StrictModel):
    eyes: tuple[Span | None, Span | None, int, int]
    mouth: Span
    ear: Span
    hem: int
    boots: tuple[str | int, str | int] = ("ede7ff", "713843")
    tail: Span | tuple[int, int, int] | None = None
    peek: tuple[str, int, int, int, int, int, int] | None = None

    @model_validator(mode="after")
    def check(self):
        left, right, top, bottom = self.eyes
        if (self.tail is None) == (self.peek is None):
            raise ValueError("Choose exactly one tail source")
        if not (left or right) or not 0 < top <= bottom < self.mouth[1] < self.hem < 55:
            raise ValueError("Check eye, mouth and hem coordinates")
        return self


def landmarks():
    source = yaml.safe_load((TOOL / "poses.yaml").read_text(encoding="utf8"))
    return {
        f"{name}-{slot}": Marks.model_validate(looks[slot])
        for name, looks in source.items()
        for slot in OUTFITS
    }


@dataclass(frozen=True)
class Rig:
    marks: Marks
    pose: Pose

    @classmethod
    def from_stand(cls, mark, stand):
        # Sample the cheek rather than invent a common complexion.
        x, y = mark.mouth
        cheek = stand.crop((x - 2, y - 2, x + 3, y + 1))
        skin = Counter(c[:3] for c in cheek.get_flattened_data() if c[3]).most_common(1)[0][0]
        left, right, top, _ = mark.eyes
        return cls(
            mark,
            Pose(
                left[0] if left else x - 4,
                right[0] if right else x + 4,
                top,
                "#" + bytes(skin).hex(),
                x,
                y,
                mark.hem,
                *["#" + str(c) for c in mark.boots],
                mark.ear[0],
            ),
        )


def face(im, rig, action, phase):
    r = rig.pose
    d = ImageDraw.Draw(im)
    left, right, top, bottom = rig.marks.eyes
    for side, eye in ((-1, left), (1, right)):
        if not eye:
            continue
        a, b = eye
        if action in ("sleep", "happy", "sad") or action == "blink" and phase:
            # Only paint the visible eye. Preserve the fringe and hats.
            d.rectangle((a, top, b, bottom), r.skin)
            y = bottom - int(action != "happy")
            d.line((a, y, b, y), INK)
            outer = a if side == -1 else b
            d.point((outer, y + (1 if action == "happy" else -1)), INK)
        if action == "happy" or (action == "angry" and phase):
            d.line((a + 1, bottom + 1, b, bottom + 1), "#ed8b8c")
        if action == "angry":
            outer, inner = (a, b) if side == -1 else (b, a)
            d.line((outer, top - 1, inner, top + 1), INK)
        if action == "surprised":
            d.line((a, top - 2, b, top - 2), INK)
    x, y = r.mouth, r.lip
    if action in ("happy", "sad", "talk", "surprised") and (action != "talk" or phase):
        d.line((x - 1, y, x + 1, y), r.skin)
    if action == "sad":
        tear = (right or left)[0] + 1
        t = bottom + 1 + phase
        d.line((tear, t, tear, t + 2), "#4bb8e4")
        d.point((tear, t + 1), WHITE)
        d.line([(x - 1, y + 1), (x, y), (x + 1, y + 1)], INK)
    if action == "angry" and phase:
        a = x + 9
        for dx in (-1, 1):
            for dy in (-1, 1):
                d.line([(a + dx, 16 + dy * 3), (a + dx, 16 + dy), (a + dx * 3, 16 + dy)], "#ea444a")
    if action == "talk" and phase:
        d.rectangle((x - 1, y, x + 1, y + 1), INK)
        d.point((x, y + 1), "#f1757a")
    if action == "surprised":
        d.rectangle((x - 1, y - 1, x + 1, y + 1), INK)
        d.line((x, y, x, y + 1), "#f1757a")
    pilots.speech(d, r, action, phase)


def flick(im, mark):
    x, root = mark.ear
    sign = 1 if x < 32 else -1
    for y in range(3, root):
        offset = sign * min(2, (root - y + 1) // 3)
        if offset:
            strip = im.crop((x - 4, y, x + 4, y + 1))
            im.paste(0, (x - 4, y, x + 4, y + 1))
            im.paste(strip, (x - 4 + offset, y), strip)


def sway(im, base, mark, phase):
    if mark.peek:
        # The tip is occluded in the front view. A separate layer peeks out
        # from behind the hem. Keep both legs and any braids in front.
        key, l, t, r, b, x, y = mark.peek
        tip = base[key].crop((l, t, r, b))
        layer = Image.new("RGBA", im.size)
        for row in range(tip.height):
            offset = (1 if phase else -1) * row // 4
            layer.paste(tip.crop((0, row, tip.width, row + 1)), (x + offset, y + row))
        layer.alpha_composite(im)
        return layer
    if phase:
        edge, hinge, *limit = mark.tail
        l, r = (0, -edge + 1) if edge < 0 else (edge, limit[0] if limit else 64)
        for y in range(hinge, 61):
            strip = im.crop((l, y, r, y + 1))
            offset = (1 if edge > 0 else -1) * min(3, (y - hinge + 2) // 3)
            if offset:
                im.paste(0, (l, y, r, y + 1))
                im.paste(strip, (l + offset, y), strip)
    return im


def seated(stand, r, action, phase):
    im = Image.new("RGBA", stand.size)
    d = ImageDraw.Draw(im)
    x = r.mouth
    # The skirt overlaps both bent knees. Keep long sidelocks, loose ribbons
    # and tail pixels on both sides of the stool.
    delta = 50 - r.hem - phase
    body = stand.crop((0, 0, 64, min(61, 61 - delta)))
    body.paste(0, (x - 6, r.hem + 1, x + 7, body.height))
    im.paste(body, (0, delta), body)
    for sign in (-1, 1):
        leg = x + sign * 8
        d.rectangle((leg - 1, 51, leg + 1, 59), INK)
        d.line((leg, 51, leg, 58), "#aa6244")
    d.rounded_rectangle((x - 11, 49, x + 11, 52), 1, "#bc7350", INK)
    d.line((x - 9, 50, x + 9, 50), "#efab65")
    for sign in (-1, 1):
        knee = x + sign * 4
        d.rounded_rectangle((knee - 2, 49, knee + 2, 59), 1, r.stockings, INK)
        d.line((knee - 1, 50, knee + 1, 50), WHITE)
        d.rounded_rectangle((knee - 2, 56, knee + 2, 60), 1, r.shoes, INK)
        d.point((knee - 1, 57), WHITE)
    top = stand.crop((0, 0, 64, r.hem + 1))
    im.paste(top, (0, delta), top)
    if action == "sit":
        return im
    return pilots.hold(im, r, action, phase, delta, elbow=37 + delta)


def running(base, r, direction, phase):
    # Use the two original contact poses, then articulate a recovery after
    # each one. Side-facing students have distinct hip offsets (long tails).
    contact = base[f"walk/{direction}/{phase // 2:03d}"]
    if phase % 2 == 0:
        return contact
    stand = base[f"stand/{direction}/000"]
    feet = [x for y in range(57, 61) for x in range(64) if stand.getpixel((x, y))[3]]
    hip = round(median(feet))
    side = {"left": -1, "right": 1}.get(direction, 0)
    if direction == "down":
        hip = r.mouth
    front = (1 if phase == 1 else -1) * (-1 if direction == "up" else 1)
    hem = min(48, r.hem)
    out = Image.new("RGBA", stand.size)
    # Preserve the outer layers of a long coat or tail behind the legs.
    back = stand.crop((0, hem, 64, 60))
    # In profile the far side of the torso has no trailing fabric.
    left = 0 if side < 0 else hip - 7
    right = 64 if side > 0 else hip + 8
    back.paste(0, (left, 0, right, back.height))
    out.paste(back, (0, hem + 1), back)
    d = ImageDraw.Draw(out)

    def leg(start, knee, ankle, tip):
        path = [(hip + start, hem - 2), (hip + knee[0], knee[1]), (hip + ankle[0], ankle[1])]
        d.line(path, INK, 5, joint="curve")
        d.line(path, r.stockings, 3, joint="curve")
        kx, ky = path[1]
        d.line((kx - 1, ky, kx, ky), WHITE)
        shoe = [path[-1], (hip + tip[0], tip[1])]
        d.line(shoe, INK, 5)
        d.line(shoe, r.shoes, 3)
        d.point(path[-1], WHITE)

    if side:
        reach = 7 if front == 1 else 5
        leg(0, (side * reach, 49), (-side * 4, 53), (-side * 7, 51))
        leg(0, (side, 51), (-side * 3, 58), (side, 58))
    else:
        leg(-3 * front, (-3 * front, 52), (-3 * front, 58), (-6 * front, 58))
        leg(3 * front, (5 * front, 48), (4 * front, 53), (7 * front, 53))
    body = contact.crop((0, 0, 64, hem + 1))
    out.paste(body, (side, 1), body)
    if direction == "up":
        tip = contact.crop((hip - 4, hem + 1, hip + 4, 52))
        out.paste(tip, (hip - 4, hem + 2), tip)
    # A standing boot can extend into the tail layer. Discard only islands
    # below the hem that no longer connect to the moving body.
    pixels = np.array(out)
    lower = pixels[hem - 1 :]
    _, labels = cv2.connectedComponents((lower[:, :, 3] > 0).astype(np.uint8), connectivity=8)
    lower[~np.isin(labels, labels[:3])] = 0
    return Image.fromarray(pixels)


def build(base, rig, action, direction, phase):
    r = rig.pose
    if action == "run":
        im = running(base, r, direction, phase)
    else:
        im = base["stand/down/000"].copy()
        if action in {"sit", "eat", "read"}:
            im = seated(im, r, action, phase)
        elif action == "ear_twitch":
            if phase:
                flick(im, rig.marks)
        elif action == "tail_sway":
            im = sway(im, base, rig.marks, phase)
        else:
            face(im, rig, action, phase)
            if action == "sleep":
                im = pilots.sleep(im, r, phase)
    l, _, right, bottom = im.getbbox()
    # Don't shift the face just because an ear, a heart or the tail moves.
    dx = 32 - (l + right) // 2
    if action not in {"run", "sleep", "sit", "eat", "read"}:
        dx = max(0, dx - 1) + min(0, dx + 1)
    out = Image.new("RGBA", im.size)
    out.paste(im, (dx, 61 - bottom))
    return out


def render(key, marks):
    base = read_base(STAGE / "content/characters" / key)
    rig = Rig.from_stand(marks, base["stand/down/000"])
    return pilots.animate(base, rig, build, key)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slug", help="Generate one student, both outfits")
    parser.add_argument("--outfit", choices=OUTFITS)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--no-preview", action="store_true")
    args = parser.parse_args()
    files = {}
    out = TOOL / "output/roster"
    for key, marks in landmarks().items():
        if args.slug and key not in {args.slug + "-" + look for look in OUTFITS}:
            continue
        if args.outfit and not key.endswith("-" + args.outfit):
            continue
        try:
            sheets = render(key, marks)
        except ValueError as exc:
            raise ValueError(f"{key}: {exc}") from exc
        files.update(pilots.save_candidates(sheets, out, key, not args.no_preview))
        print(key, "OK")
    if not files:
        parser.error("No calibrated looks match the selection")
    if args.apply and not args.replace and any(p.exists() for p in files):
        parser.error("Use --replace to update existing motion sheets")
    changed = write_batch(STAGE, files, args.apply)
    print(len(changed), "changed" if args.apply else "would change", "· candidates in", out)


if __name__ == "__main__":
    main()
