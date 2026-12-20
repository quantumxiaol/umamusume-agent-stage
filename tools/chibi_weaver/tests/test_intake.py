"""Regression checks for the individually illustrated class."""

import json
from hashlib import sha256
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

from chibi_weaver.campus import OUTFITS, STAGE, TOOL
from chibi_weaver.cast import assemble
from chibi_weaver.cast.animation import frames_for, read_keys
from chibi_weaver.cast.design import designs, expressions
from chibi_weaver.cast.ingest import cut_sprites, fit
from chibi_weaver.motions import specs
from chibi_weaver.schemas import Identity, load_yaml_model


def test_students_have_distinct_atlases_and_both_complete_outfits():
    students = json.loads((STAGE / "src/game/students.json").read_bytes())
    cards = designs()
    assert len(cards) >= 107
    fingerprints = set()
    for slug, card in cards.items():
        assert students[slug] == card.name
        profile = load_yaml_model(TOOL / "identities" / f"{slug}.yaml", Identity)
        assert profile == card.profile()
        for outfit in OUTFITS:
            key = f"{slug}-{outfit}"
            atlas = STAGE / "content/characters" / key / "atlas.png"
            digest = sha256(atlas.read_bytes()).digest()
            assert digest not in fingerprints, key
            fingerprints.add(digest)
            sheets = (STAGE / "src/art/motions" / key).glob("*.png")
            assert {p.stem for p in sheets} == set(specs()), key


def test_rebuild_student_offline_without_installing(tmp_path: Path):
    card = designs()["oguri-cap"]
    files = assemble.build(card, tmp_path)
    assert len(files) == 1 + len(OUTFITS) * (3 + len(specs()))
    assert all(file.is_relative_to(STAGE) and data for file, data in files.items())
    atlas = tmp_path / "oguri-cap-uniform/base/atlas.png"
    # export_atlas alpha-composites the keys onto transparent black before
    # indexing. Compare the full composited sheet, including every alpha value.
    expected = Image.new("RGBA", (320, 256))
    cells = json.loads(atlas.with_suffix(".json").read_bytes())["frames"]
    for key, entry in cells.items():
        frame = entry["frame"]
        with Image.open(tmp_path / "oguri-cap-uniform/poses" / f"{key}.png") as original:
            expected.alpha_composite(original, (frame["x"], frame["y"]))
    with Image.open(atlas) as packed:
        assert packed.mode == "P"
        assert packed.convert("RGBA").tobytes() == expected.tobytes()
    assert (tmp_path / "clips/oguri-cap-race-outfit/run.png").is_file()


def test_silhouettes_are_distinct_even_without_palette_or_head():
    # A palette swap used to pass every PNG digest check. The actual selector
    # uses the first idle cell. Compare only its torso, arms and upper skirt.
    cards = designs()
    for slot in OUTFITS:
        silhouettes = set()
        for slug in cards:
            art = read_keys(slug, slot)
            with Image.open(STAGE / "content/characters" / f"{slug}-{slot}" / "atlas.png") as atlas:
                alpha = atlas.convert("RGBA").getchannel("A").crop((0, 0, 64, 64))
            assert alpha.tobytes() == art["down"].getchannel("A").tobytes(), slug
            silhouettes.add(alpha.crop((0, 33, 64, 49)).tobytes())
        assert len(silhouettes) >= len(cards) * 0.95


def test_personal_gestures_and_hidden_eyes():
    cards = designs()
    assert expressions().keys() == cards.keys()
    for slot in OUTFITS:
        biko, cast = frames_for(cards["biko-pegasus"], slot)
        l, _, r, _ = biko["idle/down/000"].getbbox()
        rest_l, _, rest_r, _ = cast.rest.getbbox()
        assert r - l > rest_r - rest_l + 5  # Arms out for greetings, down for reading.
        _, air = frames_for(cards["air-groove"], slot)
        assert air.portrait.marks.eyes[0] is None
        _, miracle = frames_for(cards["k-s-miracle"], slot)
        assert miracle.portrait.marks.eyes[1] is None


def test_ingest_rejects_missing_figures_and_preserves_gestures_across_cell_edges():
    grid = Image.new("RGBA", (100, 50))
    draw = ImageDraw.Draw(grid)
    draw.rectangle((14, 6, 31, 45), "red")
    draw.rectangle((29, 17, 57, 20), "red")
    with pytest.raises(ValueError, match="Expected"):
        cut_sprites(grid, 2, columns=2)
    draw.rectangle((65, 4, 83, 46), "blue")
    a, b = cut_sprites(grid, 2, columns=2)
    assert a.size == (44, 40)
    assert b.getpixel((2, 2)) == (0, 0, 255, 255)
    assert fit(a, 54).getbbox()[3] == 61
    draw.rectangle((56, 17, 66, 20), "red")
    with pytest.raises(ValueError):
        cut_sprites(grid, 2, columns=2)
