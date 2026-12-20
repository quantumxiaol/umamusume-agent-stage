"""Identity metadata and art direction for the incoming class."""

from dataclasses import dataclass
from functools import cache

from PIL import ImageColor

from chibi_weaver.campus import TOOL
from chibi_weaver.schemas import Identity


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
                        "path": f"drawings/{self.slug}.png",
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
        if len(fields) != 13:
            raise ValueError(f"Expected 13 fields for {fields[0]} in classmates.txt")
        for i in (2, 3, 9, 10, 11, 12):
            fields[i] = "#" + fields[i]
        card = Design(*fields)
        if card.slug in result:
            raise ValueError(card.slug)
        result[card.slug] = card
    return result


@dataclass(frozen=True)
class Landmarks:
    height: int
    uniform: tuple[int, int, int, int]
    race: tuple[int, int, int, int]
    flags: str


@cache
def expressions() -> dict[str, Landmarks]:
    mapping = {}
    for line in (TOOL / "expressions.txt").read_text(encoding="utf8").splitlines():
        if not line or line.startswith("#"):
            continue
        slug, h, a, b, c, d, e, f, g, i, *flags = line.split()
        mark = Landmarks(
            int(h),
            (int(a), int(b), int(c), int(d)),
            (int(e), int(f), int(g), int(i)),
            "".join(flags),
        )
        for left, right, eyes, mouth in (mark.uniform, mark.race):
            if not (4 <= left < right <= 59 and 5 <= eyes < mouth - 1 < 46):
                raise ValueError(f"Check eye and lip coordinates for {slug}")
        if slug in mapping or set(mark.flags) - set("lrwvcgt") or not 50 <= mark.height <= 58:
            raise ValueError(f"Invalid expression data for {slug}")
        mapping[slug] = mark
    return mapping
