"""Tests for the local Stage animation builders and their installed packs."""

import json

import pytest
from PIL import ImageChops

from chibi_weaver.campus import OUTFITS, STAGE, read_base
from chibi_weaver.cast import pilots, roster
from chibi_weaver.motions import specs

PACKS = roster.landmarks()


def test_all_calibrated_students_have_both_outfits_and_complete_packs():
    students = json.loads((STAGE / "src/game/students.json").read_bytes())
    assert pilots.RIGS.keys().isdisjoint(PACKS)
    looks = set(pilots.RIGS) | set(PACKS)
    cast = {slug for slug in students if f"{slug}-uniform" in looks}
    assert len(cast) >= 29
    assert looks == {f"{slug}-{slot}" for slug in cast for slot in OUTFITS}
    for key in looks:
        files = (STAGE / "src/art/motions" / key).glob("*.png")
        assert {p.stem for p in files} == set(specs()), key


@pytest.mark.parametrize("key", PACKS)
def test_tail_moves_without_sliding_the_body_or_shoes(key):
    marks = PACKS[key]
    base = read_base(STAGE / "content/characters" / key)
    stand = base["stand/down/000"]
    rig = roster.Rig.from_stand(marks, stand)
    frames = [roster.build(base, rig, "tail_sway", "down", i) for i in (0, 1)]
    diff = ImageChops.difference(*frames)
    x, _ = marks.mouth
    assert diff.getbbox(alpha_only=False)
    assert not diff.crop((0, 0, 64, 40)).getbbox(alpha_only=False)
    assert not diff.crop((x - 5, 56, x + 6, 61)).getbbox(alpha_only=False)


@pytest.mark.parametrize("slug", ["rice-shower", "manhattan-cafe"])
def test_blink_preserves_the_eye_covered_by_hair(slug):
    for outfit in OUTFITS:
        key = f"{slug}-{outfit}"
        marks = PACKS[key]
        stand = read_base(STAGE / "content/characters" / key)["stand/down/000"]
        im = stand.copy()
        roster.face(im, roster.Rig.from_stand(marks, stand), "blink", 1)
        left, right, _, _ = marks.eyes
        visible = left or right
        assert bool(left) != bool(right)
        bounds = ImageChops.difference(im, stand).getbbox(alpha_only=False)
        assert bounds and visible[0] <= bounds[0] < bounds[2] <= visible[1] + 1


def test_render_candidates_are_staged_locally(tmp_path):
    key = "rice-shower-uniform"
    sheets = roster.render(key, PACKS[key])
    files = pilots.save_candidates(sheets, tmp_path, key, preview=False)
    assert set(sheets) == set(specs())
    for target, data in files.items():
        assert target.parent == STAGE / "src/art/motions" / key
        assert (tmp_path / key / target.name).read_bytes() == data
