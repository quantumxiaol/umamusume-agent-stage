"""Animate the five individually drawn keys of each look at their native pixel size."""

from dataclasses import dataclass, replace

import numpy as np
from PIL import Image, ImageColor, ImageDraw

from chibi_weaver.campus import OUTFITS, TOOL
from chibi_weaver.images import lock_shared_palette, open_rgba
from chibi_weaver.schemas import Direction

from . import pilots, roster
from .design import Design, expressions, tint
from .pilots import INK, WHITE


@dataclass(frozen=True)
class Performance:
    portrait: roster.Rig
    relaxed: roster.Rig
    rest: Image.Image
    flags: str


KEY_COLUMNS = (*Direction, "rest")
DRAWINGS = TOOL / "drawings"


def read_keys(slug: str, slot: str, drawings=DRAWINGS):
    art = open_rgba(drawings / (slug + ".png"))
    slots = ("staff",) if slot == "staff" else OUTFITS
    if art.size != (320, 64 * len(slots)):
        raise ValueError(
            f"Expected {len(slots)} row{'s' if len(slots) != 1 else ''} of five keys for {slug}"
        )
    y = 64 * slots.index(slot)
    frames = {}
    for i, direction in enumerate(KEY_COLUMNS):
        frame = art.crop((64 * i, y, 64 * i + 64, y + 64))
        bounds = frame.getbbox()
        if (
            not bounds
            or bounds[3] != 61
            or set(frame.getchannel("A").get_flattened_data()) != {0, 255}
        ):
            raise ValueError(f"Check the alpha or anchor of {slug}/{slot}/{direction}")
        if bounds[0] == 0 or bounds[1] == 0 or bounds[2] == 64 or abs(sum(bounds[0::2]) - 64) > 4:
            raise ValueError(f"Clipped or off-centre key {slug}/{slot}/{direction}")
        frames[direction] = frame
    return frames


def anchor(im):
    left, _, right, bottom = im.getbbox()
    out = Image.new("RGBA", im.size)
    out.paste(im, (32 - (left + right) // 2, 61 - bottom))
    return out


def breathe(key):
    # Settle the shoulders and ears one pixel, with the feet on the same spot.
    frame = key.copy()
    frame.paste(key.crop((0, 0, 64, 41)), (0, 1))
    return frame


def rig_for(card, race, front, marks, flags, *, native=False):
    # Landmarks are in the artist's common 56px reference grid. Retain the
    # actual location of the face, including head tilts and off-centre poses.
    scale = 1 if native else expressions()[card.slug].height / 56
    a, b, eye, lip = marks
    a = round(31.5 + (a - 31.5) * scale)
    b = round(31.5 + (b - 31.5) * scale)
    top = round(60 - (60 - eye) * scale)
    lip = round(60 - (60 - lip) * scale)
    mouth = (a + b) // 2
    hidden_l = "l" in flags or "w" in flags
    hidden_r = "r" in flags or "v" in flags
    # Find the exposed ear nearest the outside of the hairline.
    alpha = np.array(front.getchannel("A"))
    y, x = np.nonzero(alpha)
    rank = 3 * y + np.abs(np.abs(x - mouth) - 8)
    ear_x = int(x[rank.argmin()])
    ear_y = int(y.min()) + 8
    # Use an exposed lock only outside the boots. For a hidden tail, borrow
    # the tip from the same student's left-facing key, behind both legs.
    edge = mouth + 7
    left_cut = mouth - 7
    left = int(np.count_nonzero(alpha[48:58, :left_cut]))
    right = int(np.count_nonzero(alpha[48:58, edge:]))
    tail = None
    peek = None
    if max(left, right) >= 10:
        tail = (-left_cut + 1 if left > right else edge, 46)
    else:
        peek = ("stand/left/000", 33, 45, 49, 59, mouth + 3, 44)
    _, _, _, _, sock, shoe = card.outfit(race)
    mark = roster.Marks(
        eyes=(
            None if hidden_l else (a - 2, a + 1),
            None if hidden_r else (b - 2, b + 1),
            top - 2,
            top + 1,
        ),
        mouth=(mouth, lip),
        ear=(ear_x, ear_y),
        hem=48,
        tail=tail,
        peek=peek,
        boots=(sock[1:], shoe[1:]),
    )
    rig = roster.Rig.from_stand(mark, front)
    # Sample warm cheek pixels on either side of the lips. The antialiased
    # mouth, eyeglass rims and the fringe can dominate a single pixel sample.
    patch = np.asarray(front)[lip - 2 : lip + 2, mouth - 3 : mouth + 4, :3].astype(int)
    r, g, b = patch.transpose(2, 0, 1)
    skin = patch[(r >= 185) & (g >= 126) & (r > g + 6) & (g > b - 5)]
    tone = "#" + bytes(np.median(skin, axis=0).astype("uint8")).hex() if len(skin) else card.skin
    return replace(rig, pose=replace(rig.pose, skin=tone))


def catchlights(key, rig, iris, flags):
    """Recover the eye sparkle often lost when fitting small portraits."""
    out = key.copy()
    if "c" in flags:
        return out
    left, right, _, bottom = rig.marks.eyes
    for i, eye in enumerate((left, right)):
        if not eye:
            continue
        x = eye[0] + 2
        y = bottom - 1 - (2 if i and "t" in flags else 0)
        # Anchor to an iris pixel, never to a pale frame, sclera or cheek.
        points = [(x + dx, y + dy) for dy in (0, -1, 1) for dx in (0, -1, 1)]
        dark = next(
            (
                (u, v)
                for u, v in points
                if key.getpixel((u, v))[3] and sum(key.getpixel((u, v))[:3]) < 405
            ),
            None,
        )
        if dark is None:
            continue
        u, v = dark
        if not all(key.getpixel(p)[3] for p in [(u - 1, v), (u, v + 1)]):
            continue
        out.putpixel((u - 1, v), (255, 248, 247, 255))
        out.putpixel((u, v), (*ImageColor.getrgb(tint(iris, -0.67)), 255))
        out.putpixel((u, v + 1), (*ImageColor.getrgb(iris), 255))
    return out


def relaxed_marks(im, flags):
    """Locate a pair of eyes over the feet of the upright hands-down key."""
    pixels = np.asarray(im)
    height = 61 - im.getbbox()[1]
    feet = np.nonzero(pixels[58:, :, 3])[1]
    center = round(float(np.median(feet)))
    eye_line = 60 - round(36 * height / 56)
    light = np.mean(pixels[:, :, :3], axis=2)
    best = None
    for mx in range(center - 3, center + 4):
        for my in range(eye_line - 3, eye_line + 4):
            score = 0.0
            for sign, flag in [(-4, "l"), (4, "r")]:
                if flag in flags:
                    continue
                x = mx + sign
                # Dark lash with a brighter cheek below, in a skin-coloured face.
                score += (
                    light[my + 2 : my + 4, x - 1 : x + 2].mean()
                    - light[my - 1 : my + 1, x - 1 : x + 2].mean()
                )
            score += light[my : my + 4, mx - 1 : mx + 2].mean() * 0.8
            score -= 5 * (abs(my - eye_line) + abs(mx - center))
            if best is None or score > best[0]:
                best = (score, mx, my)
    _, x, y = best
    return x - 4, x + 4, y, y + 4


def swing_arm(body, pose, hip, side, lead, run, recovery):
    # Locate the near sleeve just behind the centre of the shoe. Continue
    # the bodice under the original forearm before bending the elbow.
    x = hip - side * 2
    shoulder = (x, 37)
    for y in range(39, 48):
        # Meet the existing sleeve and hem instead of extending the hand.
        front = body.getpixel((x + side * 3, y))
        back = body.getpixel((x - side * 3, y))
        if front[3]:
            for k in range(-2, 3):
                body.putpixel((x + k, y), front if k * side >= 0 or not back[3] else back)
    swing = side * lead
    if run:
        elbow = (x + swing * (2 if recovery else 4), 41)
        wrist = (elbow[0] + side * 4, 38 if lead == 1 else 44)
    else:
        elbow, wrist = (x + swing * 2, 42), (x + swing * 4, 46)
    sleeve = body.getpixel(shoulder)
    d = ImageDraw.Draw(body)
    d.line([shoulder, elbow, wrist], INK, 5, joint="curve")
    d.line([shoulder, elbow, wrist], pose.skin, 3, joint="curve")
    if sleeve[3]:
        d.line([shoulder, elbow], sleeve, 3)
    u, v = wrist
    d.rounded_rectangle((u - 2, v - 2, u + 2, v + 2), 1, pose.skin, INK)
    d.point((u - 1, v - 1), WHITE)


def stride(key, pose, direction, phase, run=False):
    """Plant one boot and swing the other through contact and recovery.

    In profile the body is offset by the volume of hair behind it. Derive the
    pelvis from the original boots instead of the centre of the 64px cell.
    """
    side = {"left": -1, "right": 1}.get(direction, 0)
    feet = np.nonzero(np.asarray(key)[58:, :, 3])[1]
    hip = round(float(np.median(feet)))
    hem = 49
    recovery = phase % 2 == 1
    lead = 1 if (phase // 2 if run else phase) else -1
    if direction == "up":
        lead *= -1
    drop = int(recovery)
    # Retain trailing coats and locks, including a tail behind the knees.
    canvas = Image.new("RGBA", key.size)
    fabric = key.crop((0, hem, 64, 61 - drop))
    radius = 6 if side else 7
    fabric.paste(0, (hip - radius, 0, hip + radius + 1, fabric.height))
    canvas.paste(fabric, (0, hem + drop), fabric)
    draw = ImageDraw.Draw(canvas)

    def leg(start, knee, ankle, toe, far):
        path = [(hip + start, hem - 3), (hip + knee[0], knee[1]), (hip + ankle[0], ankle[1])]
        sock = tint(pose.stockings, -0.24) if far else pose.stockings
        draw.line(path, INK, 5, joint="curve")
        draw.line(path, sock, 3, joint="curve")
        a, y = path[-1]
        b = hip + toe
        l, r = min(a, b) - 1, max(a, b) + 1
        boot = tint(pose.shoes, -0.2) if far else pose.shoes
        draw.rounded_rectangle((l, y - 1, r, y + 2), 1, boot, INK)
        draw.line((a - 1, y - 2, a + 1, y - 2), INK)
        draw.point((a, y - 1), WHITE)
        draw.line((l + 1, y + 1, r - 1, y + 1), tint(boot, 0.2))

    if side:
        reach = (8 if lead == 1 else 7) if run else 4
        for far in (True, False):
            forward = (lead == 1) == far
            if recovery and not run:
                if forward:
                    leg(0, (side * 3, 52), (-side * 3, 55), 0, far)
                else:
                    leg(0, (side, 53), (0, 58), side * 3, far)
            elif recovery and forward:
                leg(0, (side * 5, 49), (-side * 5, 52), -side * 8, far)
            elif recovery:
                leg(0, (side, 52), (-side * 2, 58), side, far)
            elif forward:
                leg(0, (side * (reach - 1), 52), (side * reach, 58), side * (reach + 3), far)
            else:
                leg(
                    0, (-side * 2, 53), (-side * reach, 55 if run else 57), -side * (reach - 2), far
                )
    else:
        bend = 5 if run and recovery else 3
        lift = (6 if recovery else 4) if run else 2
        leg(lead * 3, (lead * bend, 51 - lift // 2), (lead * 4, 58 - lift), lead * 6, True)
        leg(-lead * 3, (-lead * 3, 53), (-lead * 3, 58), -lead * 5, False)
    body = key.crop((0, 0, 64, hem + 1))
    if side:
        swing_arm(body, pose, hip, side, lead, run, recovery)
    canvas.paste(body, (0, drop), body)
    if direction == "up":
        # Pass the tail over the backs of the legs.
        tip = key.crop((hip - 3, hem, hip + 4, hem + 4))
        canvas.paste(tip, (hip - 3, hem + drop), tip)
    return anchor(canvas)


def frames_for(card: Design, slot: str, drawings=DRAWINGS):
    keys = read_keys(card.slug, slot, drawings)
    marks = expressions()[card.slug]
    race = slot == "race-outfit"
    front = keys["down"]
    if abs(61 - front.getbbox()[1] - marks.height) > 1:
        raise ValueError(f"Re-ingest {card.slug} after changing its height in expressions.txt")
    rig = rig_for(card, race, front, marks.race if race else marks.uniform, marks.flags)
    rest_flags = "".join(f for f in marks.flags if f in "lrg")
    rest = keys["rest"]
    relaxed = rig_for(card, race, rest, relaxed_marks(rest, rest_flags), rest_flags, native=True)
    keys["rest"] = rest = catchlights(rest, relaxed, card.eye, rest_flags)
    keys["down"] = catchlights(front, rig, card.eye, marks.flags)
    frames = base_poses(keys, relaxed.pose, card.eye)
    return frames, Performance(rig, relaxed, rest, marks.flags)


def base_poses(keys, pose, iris, *, accents=()):
    """Use the greeting for idle, but release handheld props to walk."""
    cells = {}
    for d in Direction:
        key = keys[d]
        cells[f"stand/{d}/000"] = key
        cells[f"idle/{d}/000"] = key
        cells[f"idle/{d}/001"] = breathe(key)
        for phase in range(2):
            cells[f"walk/{d}/{phase:03d}"] = stride(
                keys["rest"] if d == "down" else key, pose, d, phase
            )
    # Keep small identifying details (e.g. a necktie) distinct from nearby skin and hair.
    fixed = [ImageColor.getrgb(c) for c in (iris, *accents)]
    locked = lock_shared_palette(cells.values(), 32, fixed_colors=fixed)
    return dict(zip(cells, locked, strict=True))


def perform(base, cast: Performance, action, direction, phase):
    """Keep the signature pose for social actions and free both hands for props."""
    if action == "run":
        key = cast.rest if direction == "down" else base[f"stand/{direction}/000"]
        return stride(key, cast.relaxed.pose, direction, phase, run=True)
    if action in {"sit", "eat", "read"}:
        return anchor(roster.seated(cast.rest, cast.relaxed.pose, action, phase))
    if action == "sleep":
        face = cast.rest.copy()
        roster.face(face, cast.relaxed, "sleep", phase)
        return anchor(pilots.sleep(face, cast.relaxed.pose, phase))
    if action == "blink" and "c" in cast.flags:
        # Open and close in the *same* posture, without a one-frame arm jump.
        face = cast.rest.copy()
        roster.face(face, cast.relaxed, "blink", phase)
        return face
    return roster.build(base, cast.portrait, action, direction, phase)
