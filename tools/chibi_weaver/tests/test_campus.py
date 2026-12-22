import json
from pathlib import Path
from shutil import copyfile, copytree

import pytest
from PIL import Image, ImageDraw
from typer.testing import CliRunner

from chibi_weaver import campus, motions
from chibi_weaver.campus import OUTFITS, PROFILE, STAGE, TOOL, preview, read_base
from chibi_weaver.cli import app
from chibi_weaver.install import Student, enrollment, write_batch
from chibi_weaver.prompting import build_generation_prompt
from chibi_weaver.qa import inspect_directory
from chibi_weaver.schemas import Identity, MotionSpec, OutfitSpec, dump_yaml_model, load_yaml_model

BASE = STAGE / "content/characters"
SAMPLE = BASE / "special-week-uniform"
PROFILES = TOOL / "identities"


def test_reusable_identity_library():
    names = json.loads((STAGE / "src/game/students.json").read_bytes())
    staff = campus.staff_names(STAGE) | campus.TRAINERS
    for path in PROFILES.glob("*.yaml"):
        identity = load_yaml_model(path, Identity)
        assert identity.slug == path.stem
        if path.stem in staff:
            assert identity.name == staff[path.stem]
            assert set(identity.outfits) == {"staff"}
        elif path.stem != "trainer":
            assert names[identity.slug] == identity.name
            assert set(OUTFITS) <= set(identity.outfits)
        for key in identity.outfits:
            visual = identity.visual(key)
            assert (TOOL / visual.reference_images[0].path).exists()
            new = identity.visual(key, OutfitSpec(top="new", bottom="pants"))
            assert (new.hair, new.eyes, new.ears) == (visual.hair, visual.eyes, visual.ears)
            assert new.outfit.top == "new" and visual.outfit.top != "new"
    assert len(list(PROFILES.glob("*.yaml"))) >= 30


@pytest.mark.parametrize(
    ("file", "rows"),
    [("stand-4dir", 1), ("idle-2frame-4dir", 2), ("walk-2frame-4dir", 2), ("walk-4dir", 6)],
)
def test_prompt_uses_spec(file, rows):
    spec = load_yaml_model(TOOL / "examples/motions" / (file + ".yaml"), MotionSpec)
    look = load_yaml_model(PROFILES / "special-week.yaml", Identity).visual("uniform")
    prompt = build_generation_prompt(look, spec, PROFILE)
    assert f"4 columns x {rows} rows, exactly {rows * 4} equal cells" in prompt
    assert spec.pose_notes[0] in prompt and look.outfit.top in prompt


def test_ingest_and_qa_use_same_keys(tmp_path):
    spec = MotionSpec(motion_id="wave", directions=["up", "down"], frame_count=3, fps=4)
    model = tmp_path / "spec.yaml"
    dump_yaml_model(spec, model)
    sheet = Image.new("RGB", (128, 192), "#00ff00")
    draw = ImageDraw.Draw(sheet)
    for n in range(6):
        x, y = 64 * (n % 2), 64 * (n // 2)
        draw.rectangle((x + 22, y + 8, x + 42, y + 58), fill=(32 + n * 25, 10, 230))
    path = tmp_path / "sheet.png"
    sheet.save(path)
    frames = tmp_path / "frames"
    assert not inspect_directory(frames, PROFILE, [], False)["passed"]
    cli = CliRunner()
    args = [
        "ingest-sheet",
        str(path),
        "--spec",
        str(model),
        "--profile",
        str(TOOL / "profiles/pixel_64.yaml"),
        "-o",
        str(frames),
    ]
    assert cli.invoke(app, [*args, "--columns", "2"]).exit_code == 2
    run = cli.invoke(app, args)
    assert run.exit_code == 0, run.output
    assert inspect_directory(frames, PROFILE, [spec], False)["passed"]
    for i, key in enumerate(spec.keys):
        with Image.open(frames / (key + ".png")) as im:
            assert im.getpixel((32, 32))[0] == 32 + i * 25
    assert not inspect_directory(frames, PROFILE, [], True)["passed"]
    (frames / "wave/up/000.png").rename(frames / "wave/up/008.png")
    report = inspect_directory(frames, PROFILE, [spec], False)
    assert report["unexpected"] == ["wave/up/008"] and report["missing"] == ["wave/up/000"]
    assert cli.invoke(app, args).exit_code == 2


def test_stage_and_preview(tmp_path):
    report = campus.audit(STAGE)
    assert report["passed"], [p for p, r in report["bundles"].items() if not r["passed"]]
    assert len(report["bundles"]) >= 59
    target = tmp_path / "preview.gif"
    preview([SAMPLE, BASE / "special-week-race-outfit"], target)
    with Image.open(target) as gif:
        assert gif.is_animated and gif.n_frames == 8
    unpacked = tmp_path / "unpacked"
    args = ["unpack", str(SAMPLE), "-o", str(unpacked)]
    assert CliRunner().invoke(app, args).exit_code == 0
    assert inspect_directory(unpacked, PROFILE, [], True)["passed"]
    assert CliRunner().invoke(app, args).exit_code == 2
    bad = tmp_path / "bad"
    copytree(SAMPLE, bad)
    data = json.loads((bad / "atlas.json").read_bytes())
    data["frames"]["idle/down/000"]["frame"]["x"] = 64
    (bad / "atlas.json").write_text(json.dumps(data))
    with pytest.raises(ValueError, match="idle/down"):
        read_base(bad)


def test_motion_validation(tmp_path):
    spec = motions.specs()["talk"]
    stand = read_base(SAMPLE)["stand/down/000"]
    good = {k: stand for k in spec.keys}
    with pytest.raises(ValueError, match="keys"):
        motions.compose(spec, {})
    with pytest.raises(ValueError, match="64x64"):
        motions.compose(spec, {**good, spec.keys[0]: stand.crop((0, 0, 63, 64))})
    sheet = motions.compose(spec, good)
    indexed = tmp_path / "indexed.png"
    indexed.write_bytes(motions.encode_sheet(sheet))
    with Image.open(indexed) as result:
        assert result.mode == "P"
        assert result.convert("RGBA").tobytes() == sheet.tobytes()
    assert "frozen" in motions.validate_sheet(sheet, spec)[0]
    for shifted in [(0, -1), (4, 0)]:
        bad = sheet.copy()
        bad.paste(0, (0, 0, 64, 64))
        bad.paste(stand, shifted)
        with pytest.raises(ValueError):
            motions.validate_sheet(bad, spec)
    root = tmp_path / "stage"
    (root / "src/art").mkdir(parents=True)
    copyfile(STAGE / "src/art/motions.json", root / "src/art/motions.json")
    copytree(SAMPLE, root / "content/characters" / SAMPLE.name)
    png = tmp_path / "talk.png"
    sheet.save(png)
    args = (root, SAMPLE.name, "talk", png)
    assert not motions.install_motion(*args)["applied"]
    target = root / "src/art/motions" / SAMPLE.name / "talk.png"
    assert not target.exists()
    motions.install_motion(*args, apply=True)
    assert target.read_bytes() == png.read_bytes()
    with pytest.raises(ValueError, match="replace"):
        motions.install_motion(*args, apply=True)


def test_double_outfit_install(tmp_path):
    root = tmp_path / "stage"
    game = root / "src/game"
    game.mkdir(parents=True)
    for name in ("students.json", "campus-life.json"):
        copyfile(STAGE / "src/game" / name, game / name)
    packs = tmp_path / "art"
    student = Student(
        slug="new-student",
        name="新同学",
        room="ritto_604",
        morning="classroom",
        training="gym",
        evening="library",
        pastime="study",
    )
    for look in OUTFITS:
        src = copytree(BASE / ("special-week-" + look), packs / look)
        file = src / "actor.json"
        actor = json.loads(file.read_bytes())
        actor["actor_id"] = "new-student-" + look
        file.write_text(json.dumps(actor))
    assert len(enrollment(root, packs, student)["files"]) == 8
    assert not (root / "content").exists()
    with pytest.raises(ValueError, match="vacant"):
        enrollment(root, packs, student.model_copy(update={"room": "ritto_101"}), apply=True)
    with pytest.raises(ValueError, match="routine"):
        enrollment(root, packs, student.model_copy(update={"training": "mars"}), apply=True)
    original = (packs / "race-outfit/atlas.png").read_bytes()
    (packs / "race-outfit/atlas.png").write_bytes(b"bad")
    with pytest.raises(OSError):
        enrollment(root, packs, student, apply=True)
    assert not (root / "content").exists()
    (packs / "race-outfit/atlas.png").write_bytes(original)
    assert enrollment(root, packs, student, apply=True)["applied"]
    assert json.loads((game / "students.json").read_bytes())[student.slug] == student.name
    life = json.loads((game / "campus-life.json").read_bytes())
    assert (
        life["rooms"][student.room][-1] == student.slug
        and life["routines"][student.slug][-1] == "study"
    )
    with pytest.raises(ValueError, match="replace"):
        enrollment(root, packs, student, apply=True)
    assert not enrollment(root, packs, student, replace=True)["files"]


def test_failed_batch_rollback(tmp_path, monkeypatch):
    first = tmp_path / "first"
    first.write_bytes(b"original")
    last = tmp_path / "sub" / "last"
    replace = Path.replace

    def fail(path, target):
        if target == last:
            raise OSError("disk full")
        return replace(path, target)

    monkeypatch.setattr(Path, "replace", fail)
    with pytest.raises(OSError, match="disk full"):
        write_batch(tmp_path, {first: b"changed", last: b"new"}, True)
    assert first.read_bytes() == b"original" and not last.parent.exists()
