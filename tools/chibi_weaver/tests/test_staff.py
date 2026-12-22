import json
from io import BytesIO

import pytest
from PIL import Image

import catalog
import staff
from chibi_weaver.campus import STAGE, staff_names
from chibi_weaver.cast.animation import read_keys
from chibi_weaver.install import Student, registration_files


@pytest.mark.parametrize("trainers", [False, True])
def test_rebuild_single_outfit_from_checked_in_keys(tmp_path, trainers):
    targets = staff.build(tmp_path, trainers=trainers)
    names = staff.TRAINERS if trainers else staff_names(STAGE)
    assert {p.parent.name for p in targets} == set(names)
    assert len(targets) == 3 * len(names)
    for path, data in targets.items():
        assert path.parent.parent == STAGE / "content/characters"
        if path.suffix == ".png":
            with Image.open(BytesIO(data)) as new, Image.open(path) as old:
                assert new.size == old.size == (320, 256)
                assert new.convert("RGBA").tobytes() == old.convert("RGBA").tobytes()
        else:
            assert data == path.read_bytes()


def test_staff_rejects_two_student_outfits(tmp_path):
    Image.new("RGBA", (320, 128)).save(tmp_path / "wrong.png")
    with pytest.raises(ValueError, match="1 row of five keys"):
        read_keys("wrong", "staff", tmp_path)


def test_catalog_separates_staff_from_students(tmp_path):
    for slug, name in staff_names(STAGE).items():
        folder = tmp_path / slug.replace("-", "_")
        folder.mkdir()
        (folder / "config.json").write_text(json.dumps({"name_zh": name}), encoding="utf8")
        Image.new("RGB", (4, 4)).save(folder / "reference.png")
    students, others = catalog.scan(tmp_path)
    assert not students
    assert sorted(others) == sorted(
        (slug.replace("-", "_"), name, "教职员") for slug, name in staff_names(STAGE).items()
    )


@pytest.mark.parametrize(
    "slug, name, error",
    [
        ("akikawa-yayoi", "测试", "Reserved slug"),
        ("trainer-woman", "测试", "Reserved slug"),
        ("test-student", "骏川手纲", "Duplicate display name"),
    ],
)
def test_enrollment_cannot_overwrite_staff(slug, name, error):
    applicant = Student(
        slug=slug,
        name=name,
        room="ritto_101",
        morning="library",
        training="training_ground",
        evening="park",
        pastime="read",
    )
    with pytest.raises(ValueError, match=error):
        registration_files(STAGE, applicant, replace=True)
