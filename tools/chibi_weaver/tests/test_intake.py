"""Checks for the students whose pixel art is generated from the local design table."""

import json
from hashlib import sha256
from pathlib import Path

import assemble
from chibi_weaver.campus import OUTFITS, STAGE, TOOL
from chibi_weaver.motions import specs
from chibi_weaver.schemas import Identity, load_yaml_model
from pixel_student import designs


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
    assert (tmp_path / "oguri-cap-uniform/base/atlas.png").is_file()
    assert (tmp_path / "clips/oguri-cap-race-outfit/run.png").is_file()
