import shutil
from pathlib import Path

import catalog
from chibi_weaver.campus import STAGE


def test_source_names_outfit_variants_and_exclusions(tmp_path: Path):
    source = tmp_path / "characters"
    folder = source / "mr._c.b"
    folder.mkdir(parents=True)
    (folder / "config.json").write_text('{"name_zh":"千明代表"}', encoding="utf8")
    image = STAGE / "content/characters/mr-c-b-uniform/atlas.png"
    for name in ("ZF_CB.png", "JSF_2_CB.png", "JSF_CB.png"):
        shutil.copyfile(image, folder / name)
    (source / "Voice-over").mkdir()
    (source / "Trainer").mkdir()
    shutil.copyfile(image, source / "Trainer/actor.png")
    students, excluded = catalog.scan(source)
    assert students == {"mr-c-b": ("千明代表", "mr._c.b", [])}
    assert {path for path, _, _ in excluded} == {"Voice-over", "Trainer"}


def test_single_outfit_does_not_disappear_from_checklist(tmp_path: Path):
    folder = tmp_path / "gold_ship"
    folder.mkdir()
    image = STAGE / "content/characters/gold-ship-uniform/atlas.png"
    shutil.copyfile(image, folder / "ZF_Gold-Ship.png")
    students, excluded = catalog.scan(tmp_path)
    assert students["gold-ship"][2] == ["决胜服参考图"]
    assert not excluded
