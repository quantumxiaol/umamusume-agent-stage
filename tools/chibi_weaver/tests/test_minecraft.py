import gzip
import json
from pathlib import Path

from PIL import Image

from chibi_weaver.minecraft import export_minecraft_structure


def test_minecraft_structure_export(tmp_path: Path) -> None:
    image = Image.new("RGBA", (3, 2), (0, 0, 0, 0))
    image.putpixel((0, 0), (240, 240, 240, 255))
    image.putpixel((1, 1), (20, 30, 140, 255))
    source = tmp_path / "frame.png"
    image.save(source)

    manifest = export_minecraft_structure(source, tmp_path / "mc")
    assert manifest["block_count"] == 2
    assert sum(manifest["materials"].values()) == 2
    assert len((tmp_path / "mc/sprite.mcfunction").read_text().splitlines()) == 2
    with gzip.open(tmp_path / "mc/sprite.nbt", "rb") as handle:
        data = handle.read()
    assert data.startswith(b"\x0a\x00\x00")
    assert b"minecraft:white_concrete" in data
    loaded = json.loads((tmp_path / "mc/materials.json").read_text())
    assert loaded["size"] == [3, 2, 1]
