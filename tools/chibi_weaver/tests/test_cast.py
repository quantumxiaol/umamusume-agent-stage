"""Exercise cast jobs using local keys and a disposable Stage tree."""

import json
from shutil import copyfile

import pytest
from PIL import Image, ImageDraw
from typer.testing import CliRunner

from chibi_weaver.campus import OUTFITS, STAGE, TOOL
from chibi_weaver.cast import animation, assemble, pilots
from chibi_weaver.cast.ingest import cut_sprites
from chibi_weaver.cast.plan import Plan, grid, reference_pairs, stem
from chibi_weaver.cast.review import collisions
from chibi_weaver.cli import app
from chibi_weaver.install import Student


def cli(*args, expected=0):
    result = CliRunner().invoke(app, ["cast", *map(str, args)])
    assert result.exit_code == expected, (result.output, result.exception)
    return result.output


def test_plan_freezes_order_and_prompts_before_drawing(tmp_path):
    job = tmp_path / "pair"
    cli("plan", "--slug", "oguri-cap", "--slug", "biko-pegasus", "-o", job)
    assert Plan.read(job).slugs == ["oguri-cap", "biko-pegasus"]
    assert (job / "ref0.png").is_file() and (job / "style.png").is_file()
    prompts = job / "prompts"
    assert len(list(prompts.glob("*.txt"))) == 10
    uniform = (prompts / "block00.txt").read_text()
    assert uniform.index("oguri-cap") < uniform.index("biko-pegasus")
    assert "arms open" in uniform
    assert "blue gloves" in (prompts / "wardrobe0.txt").read_text()
    assert "wardrobe0.png" in (prompts / "race-outfit-up0.txt").read_text()
    cli("plan", "--slug", "oguri-cap", "-o", job, expected=2)
    cli("build", expected=2)
    cli("build", "--job", job, "--slug", "oguri-cap", expected=2)
    cli("build", "--all", "--slug", "oguri-cap", expected=2)
    with pytest.raises(ValueError):
        Plan(slugs=["a", "a"])
    with pytest.raises(ValueError):
        Plan(slugs=["../a"])


def test_reference_pair_picks_main_outfit_and_keeps_row_order(tmp_path):
    source = tmp_path / "oguri_cap"
    source.mkdir()
    for filename in ("JSF_3_cap.png", "JSF_cap.png", "ZF_cap.png"):
        (source / filename).touch()
    assert [p.name for p in reference_pairs(tmp_path, ["oguri-cap"])["oguri-cap"]] == [
        "ZF_cap.png",
        "JSF_cap.png",
    ]
    with pytest.raises(ValueError, match="Missing"):
        reference_pairs(tmp_path, ["oguri-cap", "biko-pegasus"])
    jobs = Plan(slugs=[f"runner-{i}" for i in range(35)])
    assert [(i, grid(len(group))) for i, group in jobs.groups()] == [(0, (6, 4)), (24, (6, 2))]


def test_first_sheet_proof_catches_palette_swaps(tmp_path):
    cli("plan", "--slug", "biko-pegasus", "--slug", "oguri-cap", "-o", tmp_path)
    sheet = Image.new("RGBA", (128, 64))
    draw = ImageDraw.Draw(sheet)
    for x, colour in ((0, "red"), (64, "blue")):
        draw.rectangle((x + 18, 5, x + 44, 60), colour)
    sheet.save(tmp_path / "sheets/block00.png")
    cli("proof", tmp_path, expected=2)
    assert (tmp_path / "faces-uniform-01.png").is_file()
    assert not (tmp_path / "drawings").exists()
    a, b = (sheet.crop((k, 0, k + 64, 64)) for k in (0, 64))
    same = collisions({"a": a, "b": b}, {"a"})
    assert same["distinct"] == 1 and same["duplicate_masks"] == [["a", "b"]]
    b.putpixel((25, 4), (12, 15, 40, 255))
    similar = collisions({"a": a, "b": b}, {"a"})
    assert similar["review"] == [["a", "b"]] and not similar["duplicate_masks"]


def test_ingest_rejects_wrong_columns_and_opaque_background():
    bad = Image.new("RGBA", (128, 64))
    d = ImageDraw.Draw(bad)
    for x in (5, 35):
        d.rectangle((x, 7, x + 18, 60), "green")
    with pytest.raises(ValueError, match="Expected"):
        cut_sprites(bad, 2, columns=2)
    with pytest.raises(ValueError, match="transparent"):
        cut_sprites(Image.new("RGBA", (64, 64), "white"), 1, columns=1)


def test_single_student_job_is_local_and_missing_sheets_fail_before_writing(tmp_path):
    slug = "oguri-cap"
    cli("plan", "--slug", slug, "-o", tmp_path)
    sheetdir = tmp_path / "sheets"
    for slot in OUTFITS:
        for face, im in animation.read_keys(slug, slot).items():
            if face == "rest" and slot == "race-outfit":
                continue
            im.save(sheetdir / (stem(0, slot, face) + ".png"))
    cli("proof", tmp_path)
    cli("ingest", tmp_path, expected=2)
    assert not (tmp_path / "drawings").exists()
    animation.read_keys(slug, "race-outfit")["rest"].save(sheetdir / "race-outfit-rest0.png")
    cli("ingest", tmp_path)
    cli("ingest", tmp_path, expected=2)
    assert (tmp_path / "drawings/oguri-cap.png").exists()
    live = STAGE / "content/characters/oguri-cap-uniform/atlas.png"
    original = live.read_bytes()
    cli("build", "--job", tmp_path)
    report = json.loads((tmp_path / "build/report.json").read_bytes())
    assert not report["applied"] and report["students"] == [slug]
    assert (tmp_path / "build" / report["pages"][0]).is_file()
    assert (tmp_path / "build/clips/oguri-cap-uniform/read.png").is_file()
    assert original == live.read_bytes()


def test_new_student_enrollment_writes_only_after_review(tmp_path, monkeypatch):
    # In this private fixture, a known illustrated student is joining a fresh campus.
    root = tmp_path / "stage"
    game = root / "src/game"
    game.mkdir(parents=True)
    slug = "oguri-cap"
    (game / "students.json").write_text('{"roommate":"室友"}')
    life = {
        "rooms": {"ritto_101": ["roommate"]},
        "routines": {"roommate": ["classroom", "gym", "library", "study"]},
    }
    (game / "campus-life.json").write_text(json.dumps(life))
    staged = tmp_path / "job/drawings"
    staged.mkdir(parents=True)
    copyfile(TOOL / "drawings/oguri-cap.png", staged / "oguri-cap.png")
    tool = root / "tools/chibi_weaver"
    monkeypatch.setattr(assemble, "STAGE", root)
    monkeypatch.setattr(assemble, "TOOL", tool)
    monkeypatch.setattr(animation, "DRAWINGS", tool / "drawings")
    monkeypatch.setattr(pilots, "STAGE", root)
    plan = Plan(slugs=[slug])
    output = tmp_path / "job/build"
    student = Student(
        slug=slug,
        name="小栗帽",
        room="ritto_101",
        morning="classroom",
        training="gym",
        evening="library",
        pastime="study",
    )
    with pytest.raises(ValueError, match="enroll"):
        assemble.assemble(plan, output, drawings=staged, apply=True)
    dry = assemble.assemble(plan, output, drawings=staged, student=student)
    assert len(dry["files"]) == 36 and not dry["applied"]
    assert dry["png_bytes"]["after"] > 0 and not (root / "content").exists()
    assert slug not in json.loads((game / "students.json").read_bytes())
    applied = assemble.assemble(plan, output, drawings=staged, student=student, apply=True)
    assert applied["files"] == dry["files"]
    assert (tool / "drawings/oguri-cap.png").is_file()
    assert json.loads((game / "campus-life.json").read_bytes())["rooms"]["ritto_101"][-1] == slug
    assert len(list((root / "src/art/motions").glob("*/*.png"))) == 26
    target = root / "content/characters/oguri-cap-uniform/atlas.png"
    target.write_bytes(b"local edit")
    with (
        pytest.warns(UserWarning, match="Cannot preview"),
        pytest.raises(ValueError, match="replace"),
    ):
        assemble.assemble(plan, output, drawings=staged, apply=True)
    assert target.read_bytes() == b"local edit"
    with pytest.warns(UserWarning, match="Cannot preview"):
        repaired = assemble.assemble(plan, output, drawings=staged, apply=True, replace=True)
    assert repaired["files"] == ["content/characters/oguri-cap-uniform/atlas.png"]
    assert target.read_bytes().startswith(b"\x89PNG")
