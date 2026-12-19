"""Articulated 64-pixel students. All coordinates are local to a pose.

classmates.txt records the designs observed in the two reference outfits. No
source illustration, font, network or generative model is needed to redraw.
"""

from dataclasses import dataclass
from functools import cache

from PIL import Image, ImageColor, ImageDraw

from chibi_weaver.campus import CAMPUS, TOOL
from chibi_weaver.images import lock_shared_palette
from chibi_weaver.schemas import Direction, Identity
from pilots import GOLD, INK, WHITE
from roster import Marks


@cache
def tint(color, amount):
    a = ImageColor.getrgb(color)
    b = (255, 245, 229) if amount > 0 else (32, 13, 41)
    return "#" + bytes(round(x + (y - x) * abs(amount)) for x, y in zip(a, b)).hex()


@dataclass(frozen=True)
class Design:
    slug: str
    name: str
    hair: str
    eye: str
    cut: str
    fringe: str
    streak: str
    details: str
    style: str
    top: str
    skirt: str
    trim: str
    socks: str

    @property
    def skin(self):
        return {
            "hishi-amazon": "#db9053",
            "symboli-kris-s": "#c37f4a",
            "taiki-shuttle": "#efa66f",
            "seeking-the-pearl": "#efac79",
        }.get(self.slug, "#ffdbb6")

    @property
    def accents(self):
        for code in self.details.split("+"):
            loc, color = code.split(":")
            yield loc[0], loc[1:], "#" + color

    def outfit(self, race):
        if race:
            return self.style, self.top, self.skirt, self.trim, self.socks, tint(self.top, -0.54)
        return "sailor", "#b8a0ed", "#fff6f6", "#563087", "#fff2fd", "#763e3e"

    def marks(self, race, dx=0):
        _, _, _, _, sock, shoe = self.outfit(race)
        return Marks(
            eyes=(
                None if self.fringe == "veil" else (26 + dx, 29 + dx),
                None if self.fringe == "right" else (34 + dx, 37 + dx),
                23,
                26,
            ),
            mouth=(31 + dx, 28),
            ear=(23 + dx, 13),
            hem=46,
            tail=(39 + dx, 49),
            boots=(sock[1:], shoe[1:]),
        )

    def profile(self):
        fixed = {
            "body": "chibi_64",
            "skin": {"color": self.skin},
            "hair": {
                "style": self.cut + "_" + self.fringe,
                "base": self.hair,
                "highlight": tint(self.hair, 0.32),
                "front_streak": self.streak,
            },
            "eyes": {"iris": self.eye},
            "ears": {"shape": "pointed", "outer_color": self.hair, "inner_color": "#dd8c8b"},
            "tail": {"style": "tapered", "color": self.hair},
        }
        loc = {"L": "character_right", "R": "character_left", "C": "center", "B": "both"}
        features = [f"{loc[l]} {kind} {c}" for l, kind, c in self.accents]
        looks = {}
        for slot in ("uniform", "race-outfit"):
            style, a, b, c, d, e = self.outfit(slot == "race-outfit")
            looks[slot] = {
                "outfit": {
                    "outfit_id": slot,
                    "top": style,
                    "bottom": "trousers"
                    if style in ("suit", "pants")
                    else "shorts"
                    if style in ("sport", "short")
                    else "pleats",
                    "palette": {"top": a, "bottom": b, "trim": c, "legs": d, "shoes": e},
                },
                "signature_features": features,
                "identity_invariants": [self.cut, self.fringe, "keep anatomical accessory sides"],
                "notes": ["Side and back views inferred from ZF and main JSF artwork."],
                "reference_images": [
                    {
                        "role": "turnaround",
                        "path": f"../../content/characters/{self.slug}-{slot}/atlas.png",
                    }
                ],
            }
        return Identity(slug=self.slug, name=self.name, identity=fixed, outfits=looks)


def designs():
    result = {}
    for line in (TOOL / "classmates.txt").read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        fields = line.split()
        for i in (2, 3, 9, 10, 11, 12):
            fields[i] = "#" + fields[i]
        card = Design(*fields)
        if card.slug in result:
            raise ValueError(card.slug)
        result[card.slug] = card
    return result


class Puppet:
    def __init__(self, card, race, face, action, phase):
        self.card = card
        self.im = Image.new("RGBA", (64, 64))
        self.d = ImageDraw.Draw(self.im)
        self.side = {"left": -1, "right": 1}.get(face, 0)
        self.back = face == "up"
        self.step = (1 if phase else -1) if action == "walk" else 0
        self.bob = phase if action == "idle" else 0
        self.wave = self.step or self.bob
        self.x = 31 + self.side * 3
        self.h = card.hair
        self.light = tint(self.h, 0.34)
        self.dark = tint(self.h, -0.43)
        self.ink = tint(self.h, -0.74)
        self.skin = card.skin
        self.style, self.a, self.b, self.c, self.sock, self.shoe = card.outfit(race)
        self.shade = tint(self.a, -0.36)
        self.eye = card.eye

    def pt(self, x, y, c):
        self.d.point((self.x + x, y + self.bob), c)

    def line(self, pts, c, width=1):
        self.d.line([(self.x + x, y + self.bob) for x, y in pts], c, width, joint="curve")

    def poly(self, pts, c, edge=INK):
        self.d.polygon([(self.x + x, y + self.bob) for x, y in pts], c, edge)

    def oval(self, x, y, w, h, c, edge=INK):
        self.d.ellipse(
            (self.x + x - w, y + self.bob - h, self.x + x + w, y + self.bob + h), c, edge
        )

    def strand(self, pts, w):
        self.line(pts, self.ink, w + 2)
        self.line(pts, self.dark, w)
        self.line([(x - 1, y) for x, y in pts], self.h, max(1, w - 2))
        self.line([(x - 2, y) for x, y in pts[:3]], self.light)

    def tail(self):
        s = -self.side or (-1 if self.back else 1)
        reach = 15 if self.side else 13
        self.strand(
            [
                (s * 2, 42),
                (s * 8, 44),
                (s * reach, 49),
                (s * (reach + 1), 53),
                (s * (reach - 1 + self.wave), 56),
            ],
            5,
        )
        self.poly(
            [(s * (reach + 3), 52), (s * (reach - 2 + self.wave), 58), (s * (reach - 3), 54)],
            self.dark,
            self.ink,
        )
        self.line([(s * (reach + 1), 52), (s * (reach - 1 + self.wave), 55)], self.h)

    def mane(self):
        s = self.side
        cut = self.card.cut
        length = {
            "pixie": 28,
            "spike": 29,
            "bob": 32,
            "shag": 34,
            "twin": 31,
            "buns": 31,
            "braid": 33,
            "pony": 30,
            "curltail": 32,
        }.get(cut, 43)
        w = 12 + (cut in ("wave", "wild", "mane", "curls"))
        if cut == "mane":
            w = 16
        if self.back and length > 35:
            length += 4
        for sign in (-1, 1):
            t = sign
            wind = self.wave - s * 3
            self.poly(
                [
                    (0, 13),
                    (t * (w - 3), 12),
                    (t * w, 18),
                    (t * w, 25),
                    (t * (w + 1) + wind, length - 2),
                    (t * (w - 4) + wind, length),
                    (t * (w - 4) + wind, length - 3),
                    (t * 3 + wind, length + 1),
                    (0, length - 5),
                ],
                self.dark,
                self.ink,
            )
            self.line(
                [(t * (w - 2), 20), (t * (w - 2), 26), (t * (w - 1) + wind, length - 5)], self.h, 3
            )
            if cut in ("wild", "shag", "spike", "spiky"):
                for y in (16, 22, 26):
                    self.poly(
                        [(t * 10, y - 3), (t * (w + 3), y + 1), (t * (w - 3), y + 5)],
                        self.h,
                        self.ink,
                    )
            if cut in ("wave", "mane", "curls"):
                for j in range(3):
                    x = t * (w - 2 + j % 2) + wind
                    y = 26 + j * 6
                    self.oval(x, y, 4, 5, self.h, self.dark)
                    self.line([(x + t * 2, y - 2), (x + t * 3, y), (x + t * 2, y + 2)], self.light)
            if cut == "braid":
                for y in range(24, 44, 3):
                    self.oval(t * (12 + y % 2) + wind, y, 2, 2, self.h, self.ink)
            if cut in ("buns", "twin"):
                x = t * 13
                self.oval(x, 17, 4, 5, self.h, self.ink)
                if cut == "twin":
                    self.strand(
                        [(x, 17), (t * 18, 17), (t * 20, 23), (t * 18, 32), (t * 20 + wind, 37)], 5
                    )
                    self.line([(x, 14), (x + t * 2, 19)], self.c, 2)
                self.line([(x - 2, 16), (x, 14), (x + 1, 14)], self.light)
        if cut in ("pony", "curltail"):
            t = -s if s else (-1 if self.back else 1)
            self.strand(
                [
                    (t * 8, 17),
                    (t * 13, 12),
                    (t * 18, 14),
                    (t * 20, 22),
                    (t * 17, 31),
                    (t * 20 + self.wave, 37),
                ],
                7,
            )
            self.line([(t * 10, 13), (t * 13, 17)], self.c, 2)
        if self.back:
            self.oval(0, 21, 12, 12, self.h, self.ink)
            if length > 32:
                self.poly(
                    [
                        (-10, 18),
                        (10, 18),
                        (10 + wind, length - 5),
                        (4, length - 1),
                        (1, length - 4),
                        (-5, length),
                        (-10 + wind, length - 4),
                    ],
                    self.h,
                    self.dark,
                )
            for x in (-8, -4, 3, 7):
                self.line(
                    [(x, 23), (x + wind, min(32, length - 3)), (x + wind, length - 2)], self.dark
                )

    def head(self):
        s = self.side
        if not self.back:
            self.oval(0, 20, 12, 11, self.h, self.ink)
            self.oval(2 * s, 23, 10, 8, self.skin, self.ink)
            self.line([(-5 + 2 * s, 29), (-3 + 2 * s, 30), (5 + 2 * s, 30)], tint(self.skin, -0.18))
            if s:
                self.eye_at(9 * s, 23)
                self.pt(s * 11, 28, INK)
                self.line([(s * 6, 27), (s * 8, 27)], "#f19989")
            else:
                for x in (-4, 4):
                    self.eye_at(x, 23)
                    self.line([(x * 2, 27), (x * 2 + (2 if x < 0 else -1), 27)], "#ef9387")
                self.line([(0, 28), (1, 28)], "#994d53")
            self.fringe()
        else:
            self.line([(-9, 17), (-5, 14), (4, 14), (8, 16)], self.light, 2)
            self.line([(-5, 24), (-4, 28)], self.dark)
        # Broken highlights avoid a flat cap of hair at native resolution.
        for start, end in [(-9, -6), (-4, -2), (3, 6)]:
            self.line([(start, 16), (end, 15)], self.light)
            self.pt(start + 1, 15, tint(self.h, 0.6))
        if self.back:
            for x in (-8, -4, 1, 5, 8):
                self.line([(x, 17), (x + 1, 20), (x, 22 if x % 2 else 24)], self.light)
                self.line([(x, 26), (x + 2, 28)], self.dark)
        for t in (-1, 1):
            x = t * 8 if not s else t * 4
            self.poly(
                [(x - t * 3, 13), (x - 2 * t, 9), (x + 2 * t, 5), (x + 3 * t, 11), (x + t, 15)],
                self.h,
                self.ink,
            )
            self.line([(x, 12), (x + t, 8), (x + t, 11)], self.dark if self.back else "#cc817d")
            self.pt(x - 1, 10, self.light)
        for loc, kind, c in self.card.accents:
            for t in {"B": [-1, 1], "L": [-1], "R": [1], "C": [0]}[loc]:
                if s and t and s == t:
                    continue
                self.accessory(-t if self.back else t, kind, c)

    def eye_at(self, x, y):
        left = x - (2 if x < 0 else 1)
        self.line([(left, y), (left + 3, y)], self.ink)
        self.line([(left, y + 1), (left + 3, y + 1)], tint(self.eye, -0.45))
        self.line([(left, y + 2), (left + 3, y + 2)], self.eye)
        self.line([(left + 1, y + 3), (left + 2, y + 3)], tint(self.eye, 0.42))
        self.pt(left, y + 2, INK)
        self.pt(left + 3, y + 2, INK)
        self.pt(left + 1, y + 1, "#ffffff")
        self.pt(left + 2, y + 2, tint(self.eye, 0.40))
        self.pt(left - 1 if x < 0 else left + 4, y - 1, self.ink)
        self.line([(x - 1, y - 3), (x + 1, y - 3)], self.dark)

    def fringe(self):
        s = self.side
        f = self.card.fringe
        if s:
            pts = [
                (-11 * s, 18),
                (-6 * s, 10),
                (4 * s, 9),
                (10 * s, 13),
                (14 * s, 21),
                (9 * s, 19),
                (8 * s, 21),
                (6 * s, 18),
                (4 * s, 24),
                (3 * s, 30),
                (-1 * s, 26),
                (-6 * s, 29),
                (-11 * s, 24),
            ]
            self.poly(pts, self.h, self.ink)
            self.line([(-8 * s, 16), (1 * s, 13), (8 * s, 15)], self.light, 2)
            self.line([(-3 * s, 19), (s, 24), (3 * s, 25)], self.dark)
            self.line([(3 * s, 17), (4 * s, 22), (2 * s, 26)], self.light)
            if self.card.streak != "none":
                self.line([(5 * s, 11), (9 * s, 14), (11 * s, 18)], self.streak(), 2)
            return
        ends = {
            "flat": [
                (-9, 22),
                (-7, 20),
                (-5, 21),
                (-4, 18),
                (-3, 21),
                (1, 21),
                (2, 18),
                (3, 21),
                (8, 21),
                (9, 19),
            ],
            "tuft": [(-8, 21), (-3, 16), (-4, 21), (-1, 19), (0, 23), (4, 17), (6, 20), (9, 22)],
            "side": [(-8, 20), (-5, 21), (0, 17), (-1, 22), (5, 17), (8, 20)],
            "part": [(-7, 21), (-2, 17), (0, 14), (2, 18), (7, 21), (8, 19)],
            "veil": [(-9, 21), (-7, 27), (-3, 28), (1, 18), (1, 22), (6, 15), (7, 19), (9, 21)],
            "right": [(-8, 21), (-4, 17), (-2, 20), (-1, 16), (3, 26), (7, 28), (9, 20)],
            "curl": [(-7, 21), (-4, 20), (-1, 16), (0, 21), (3, 22), (4, 19), (6, 20), (9, 20)],
        }
        self.poly(
            [
                (-11, 19),
                (-8, 13),
                (-4, 10),
                (4, 10),
                (9, 14),
                (11, 20),
                (10, 26),
                *reversed(ends[f]),
                (-10, 28),
            ],
            self.h,
            self.dark,
        )
        self.line([(-9, 16), (-4, 13), (4, 13), (8, 15)], self.light, 2)
        for x in (-8, -5, 3, 7):
            self.line([(x, 14), (x - 1 if f != "part" else x, 17)], self.h)
        if f in ("veil", "side", "tuft", "flat"):
            self.line([(1, 12), (-2, 17), (-5, 20 if f != "veil" else 24)], self.dark)
        for t in [-1, 1]:
            self.line([(t * 10, 18), (t * 10, 23), (t * 9, 29)], self.h, 2)
            self.line([(t * 10, 22), (t * 9, 25)], self.light)
        if self.card.streak != "none":
            a = -4 if self.card.streak == "left" else 0
            y = 15 if self.card.streak == "patch" else 20
            self.poly(
                [(a - 2, 11), (a + 2, 11), (a + (0 if y == 15 else -2), y), (a - 2, y - 1)],
                self.streak(),
                None,
            )
            if self.card.streak == "wide":
                self.line([(-1, 12), (-4, 16), (-6, 18)], self.streak(), 2)

    def streak(self):
        return {"pink": "#f47c9c", "blue": "#53d7f4", "red": "#e3383a"}.get(
            self.card.streak, "#fffaec"
        )

    def accessory(self, t, kind, c):
        s = self.side
        x = t * (6 if s else 9)
        y = 13
        if kind == "band":
            if t:
                self.line([(x - 2, 10), (x + 2, 9)], c, 2)
            else:
                self.line([(-11, 17), (-7, 12), (0, 10), (7, 12), (11, 17)], c, 2)
        elif kind in ("cow", "tuft"):
            self.line([(0, 11), (2, 7), (5, 6), (7, 7), (5, 9)], c, 2)
        elif kind == "bow":
            for sign in (-1, 1):
                self.poly(
                    [(x, y), (x + sign * 5, y - 4), (x + sign * 6, y + 2), (x + sign * 3, y + 2)],
                    c,
                    tint(c, -0.63),
                )
                self.line([(x + sign * 3, y - 2), (x + sign * 4, y - 2)], tint(c, 0.5))
            self.oval(x, y, 1, 1, GOLD, self.ink)
        elif kind in ("flower", "star"):
            for dx, dy in [(-2, 0), (2, 0), (0, 2), (0, -2)]:
                self.oval(x + dx, y + dy, 2, 2, c, tint(c, -0.43))
            self.oval(x, y, 1, 1, GOLD, None)
            self.pt(x - 1, y - 2, WHITE)
        elif kind == "wing":
            self.poly(
                [(x - 4 * t, y + 1), (x + t, 6), (x + 4 * t, 10), (x + 4 * t, 13), (x, y + 3)],
                c,
                self.dark,
            )
        elif kind in ("hat", "cap"):
            if self.card.slug == "sweep-tosho":
                self.poly([(-10, 14), (-4, 6), (1, 3), (8, 6), (4, 7), (10, 14)], c, INK)
                self.oval(0, 14, 17, 3, c)
                self.line([(-8, 12), (9, 12)], GOLD)
            else:
                radius = 6 if t else 10
                self.oval(x, 11, radius, 4, c)
                self.line([(x - radius, 12), (x + radius, 12)], tint(c, -0.36))
                self.line([(x - 3, 9), (x + 2, 9)], tint(c, 0.36))
                self.line([(x - radius - 1, 14), (x + radius + 1, 14)], self.ink)
                self.pt(x, 12, GOLD)
        elif kind == "crown":
            self.poly(
                [
                    (x - 5, 9),
                    (x - 2, 11),
                    (x, 7),
                    (x + 3, 11),
                    (x + 5, 8),
                    (x + 4, 13),
                    (x - 4, 13),
                ],
                c,
                tint(c, -0.5),
            )
            self.pt(x, 11, "#f4483c")
        elif kind in ("disc", "stud", "drop", "tassel"):
            if kind in ("drop", "tassel"):
                self.line([(x, y), (x + t, 19)], GOLD)
            r = 3 if kind == "disc" else 2
            self.oval(x + t, 18 if kind in ("drop", "tassel") else 13, r, r, c, self.ink)
            self.pt(x + t, 17 if kind in ("drop", "tassel") else 12, WHITE)
        elif self.back:
            return
        elif kind in ("glasses", "mask", "shades"):
            for dx in [s * 9] if s else [-4, 5]:
                cy = 17 if kind == "shades" else 24
                self.oval(dx, cy, 4, 3, INK if kind == "shades" else None, c)
                self.pt(dx - 2, cy - 2, WHITE)
                if kind == "mask":
                    self.line([(dx - 3, 21), (dx + 3, 21)], c, 2)
                    self.line([(dx - 2, 27), (dx + 2, 27)], c)
            self.line([(-1, cy), (2, cy)], c)
        elif kind == "bubble":
            self.oval(6 + s * 5, 28, 3, 3, c, WHITE)
        elif kind == "nose":
            self.line([(s * 10 - 1, 26), (s * 10 + 2, 26)], c)
        elif kind == "patch":
            self.oval(x // 2, 24, 3, 3, c)
        else:
            raise ValueError(kind)

    def legs(self):
        side, step = self.side, self.step
        for t in (-1, 1):
            far = t == -1 if side else t * step > 0
            foot_y = 60 - (2 if step and far else 0)
            hip = self.x + (0 if side else 4 * t)
            foot = hip + (7 * step * t if side else step * t)
            knee = hip + (4 * step * t + side * 2 if side else t * int(far))
            points = [(hip, 43), (knee, 51), (foot, foot_y - 3)]
            leg = self.b if self.style in ("pants", "suit") else self.sock
            self.d.line(points, INK, 5, joint="curve")
            self.d.line(points, tint(leg, -0.18) if far else leg, 3, joint="curve")
            self.d.line([(knee - 1, 51), (foot - 1, foot_y - 5)], tint(leg, -0.29))
            tip = foot + (side * 2 if side else t)
            self.d.rounded_rectangle(
                (min(tip, foot) - 2, foot_y - 3, max(foot, tip) + 1, foot_y), 1, self.shoe, INK
            )
            self.d.point((tip - 1, foot_y - 2), WHITE)
            self.d.line([(foot - 1, foot_y - 6), (foot + 1, foot_y - 6)], self.c)

    def body(self):
        s = self.side
        w = 5 if s else 7
        if self.style in ("gown", "coat", "kimono"):
            for t in (-1, 1):
                dx = t * (9 if s else 12) - s * 5 + self.wave
                self.poly([(t * w, 34), (dx, 50), (t * 6 - s * 3, 48), (0, 40)], self.shade)
                self.line([(dx - t, 48), (t * w, 38)], self.c)
        self.legs()
        # Pleats and underskirt.
        edge = tint(self.b, -0.35)
        if self.style not in ("suit", "pants", "short", "sport"):
            k = w + (4 if self.style in ("gown", "dress", "idol") else 3)
            self.poly(
                [(-w + 1, 38), (w - 1, 38), (k, 45), (k - 2, 47), (-k + 2, 47), (-k, 45)], self.b
            )
            for i in range(-k + 3, k - 1, 3):
                self.line([(i // 2, 40), (i, 45)], edge)
            self.line([(-k + 1, 44), (0, 45), (k - 1, 44)], self.c)
            if self.style in ("idol", "dress", "gown"):
                for x in range(-k + 2, k - 1, 3):
                    self.line([(x, 46), (x + 1, 46)], WHITE)
                    self.pt(x, 43, self.c)
        else:
            self.poly(
                [(-w, 39), (w, 39), (w + 1, 46), (1, 46), (0, 44), (-1, 46), (-w - 1, 46)], self.b
            )
            for t in (-1, 1):
                self.line([(t * w, 41), (t * w, 45)], self.c)
                self.line([(t, 45), (t * w, 45)], edge)
        self.poly(
            [(-w, 31), (-3, 29), (3, 29), (w, 31), (w - 1, 40), (0, 41), (-w + 1, 40)], self.a
        )
        self.line([(-w + 1, 34), (-w + 2, 39)], self.shade, 2)
        self.line([(-w + 2, 39), (w - 2, 39)], self.c, 2)
        if self.style == "kimono":
            self.line([(-w, 31), (2, 37), (w, 31)], WHITE, 2)
            self.line([(-w + 1, 37), (w - 1, 37)], self.b, 3)
        elif self.style == "armor":
            self.poly([(-w, 32), (0, 35), (w, 32), (w, 36), (0, 39), (-w, 36)], self.c)
            self.line([(-w, 33), (0, 36), (w, 33)], WHITE)
        elif self.style in ("jacket", "coat", "suit"):
            self.poly([(-4, 30), (0, 37), (4, 30)], WHITE)
            for x in [-2, 2]:
                for y in [34, 37]:
                    self.pt(x, y, GOLD)
            self.line([(0, 32), (0, 38)], self.c)
        elif self.style == "sport":
            self.line([(-w + 1, 37), (w - 1, 37)], self.b, 3)
            self.line([(-5, 31), (4, 37)], self.c, 2)
        else:
            self.poly([(-6, 31), (0, 35), (6, 31)], WHITE, self.c)
            if not self.back:
                x = s * 4
                self.poly(
                    [(x - 5, 32), (x, 34), (x + 5, 32), (x + 4, 37), (x, 35), (x - 4, 37)], self.c
                )
                self.pt(x, 34, GOLD)
                self.pt(x + 1, 34, WHITE)
        for t in (1,) if s else (-1, 1):
            shoulder = 0 if s else t * w
            dx = self.step * 6 if s else t * (10 + int(self.step * t > 0))
            y = 41 + int(self.step * t < 0)
            self.line([(shoulder, 33), (dx, y)], INK, 5)
            self.line([(shoulder, 33), (dx, y)], self.skin, 3)
            self.oval(dx, y + 1, 2, 2, self.skin)
            long = self.style in ("jacket", "suit", "kimono", "coat")
            cuff = dx if long else round((shoulder + dx) / 2)
            end = y - 2 if long else 36
            self.line([(shoulder, 32), (cuff, end)], INK, 6)
            self.line([(shoulder, 32), (cuff, end)], self.a, 4)
            self.line([(cuff - 2, end), (cuff + 2, end)], self.c)
            self.pt(shoulder - 1, 32, tint(self.a, 0.48))
            self.line([(shoulder, 33), (cuff, end - 1)], tint(self.a, 0.28))
            self.pt(cuff + 1, end, WHITE)
        if not s and not self.back:
            self.pt(-4, 38, WHITE)
            self.pt(4, 38, WHITE)
            self.line([(-2, 40), (2, 40)], self.shade)
            self.pt(0, 40, GOLD)

    def draw(self):
        if not self.back:
            self.tail()
            self.mane()
        self.body()
        if self.back:
            self.tail()
            self.mane()
        self.head()
        left, _, right, bottom = self.im.getbbox()
        dx = 32 - (left + right) // 2
        centered = Image.new("RGBA", self.im.size)
        centered.paste(self.im, (dx, 61 - bottom))
        return centered, dx


def frames_for(card, race):
    cells = {}
    for act, count in CAMPUS.items():
        for face in Direction:
            for n in range(count):
                frame, dx = Puppet(card, race, face, act, n).draw()
                cells[f"{act}/{face}/{n:03d}"] = frame
                if act == "stand" and face == "down":
                    shift = dx
    locked = lock_shared_palette(list(cells.values()), 32)
    return dict(zip(cells, locked, strict=True)), shift
