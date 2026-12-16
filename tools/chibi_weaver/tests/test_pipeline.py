import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from chibi_weaver.exporters import export_atlas
from chibi_weaver.images import (
    lock_shared_palette,
    normalize_sprite,
    normalize_sprites,
    remove_edge_components,
    remove_flat_background,
    split_foreground_grid,
    split_grid,
)
from chibi_weaver.qa import inspect_frames
from chibi_weaver.schemas import RenderProfile


def pixel_profile() -> RenderProfile:
    return RenderProfile(
        profile_id="test",
        mode="pixel",
        frame_width=64,
        frame_height=64,
        character_height=54,
        palette_limit=8,
        antialias=False,
        resampling="nearest",
        padding=3,
    )


def test_chroma_normalize_and_qa(tmp_path: Path) -> None:
    source = Image.new("RGB", (128, 128), (0, 255, 0))
    draw = ImageDraw.Draw(source)
    draw.ellipse((35, 12, 92, 70), fill=(85, 57, 48))
    draw.polygon([(45, 14), (50, 0), (58, 18)], fill=(85, 57, 48))
    draw.rectangle((52, 68, 76, 118), fill=(35, 78, 170))
    cleaned = remove_flat_background(source.convert("RGBA"), key=(0, 255, 0))
    frame = normalize_sprite(cleaned, pixel_profile())
    path = tmp_path / "idle" / "down" / "000.png"
    path.parent.mkdir(parents=True)
    frame.save(path)

    report = inspect_frames([path], pixel_profile())
    assert report["passed"]
    assert frame.size == (64, 64)
    assert set(np.unique(np.asarray(frame)[:, :, 3])) == {0, 255}


def test_explicit_chroma_removes_enclosed_background() -> None:
    source = Image.new("RGBA", (9, 9), (0, 255, 0, 255))
    draw = ImageDraw.Draw(source)
    draw.rectangle((2, 2, 6, 6), fill=(80, 50, 40, 255))
    draw.rectangle((3, 3, 5, 5), fill=(0, 180, 0, 255))
    cleaned = remove_flat_background(source, key=(0, 255, 0), tolerance=20)
    assert cleaned.getpixel((4, 4))[3] == 0
    assert cleaned.getpixel((2, 2))[3] == 255


def test_remove_edge_components_drops_neighbor_spill() -> None:
    image = Image.new("RGBA", (20, 12), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 4, 2, 8), fill=(120, 80, 40, 255))
    draw.rectangle((7, 2, 14, 10), fill=(240, 200, 160, 255))

    cleaned = remove_edge_components(image)

    assert cleaned.getpixel((0, 6))[3] == 0
    assert cleaned.getpixel((10, 6))[3] == 255


def test_split_and_atlas(tmp_path: Path) -> None:
    sheet = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    cells = split_grid(sheet, 2, 1)
    assert [cell.size for cell in cells] == [(64, 64), (64, 64)]
    root = tmp_path / "frames"
    paths = []
    for index, cell in enumerate(cells):
        path = root / "idle" / "down" / f"{index:03}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        cell.save(path)
        paths.append(path)
    payload = export_atlas(paths, root, tmp_path / "atlas.png", tmp_path / "atlas.json")
    assert len(payload["frames"]) == 2
    loaded = json.loads((tmp_path / "atlas.json").read_text())
    assert loaded["meta"]["size"] == {"w": 128, "h": 64}


def test_split_foreground_grid_uses_real_blank_gutters() -> None:
    sheet = Image.new("RGBA", (100, 20), (0, 0, 0, 0))
    draw = ImageDraw.Draw(sheet)
    draw.rectangle((4, 2, 31, 17), fill=(255, 0, 0, 255))
    draw.rectangle((42, 2, 60, 17), fill=(0, 0, 255, 255))
    draw.rectangle((72, 2, 95, 17), fill=(255, 255, 0, 255))

    cells = split_foreground_grid(sheet, 3, 1)

    assert [cell.size[0] for cell in cells] == [37, 29, 34]
    assert all(cell.getbbox() is not None for cell in cells)


def test_normalize_sprites_uses_one_shared_palette() -> None:
    first = Image.new("RGBA", (20, 20), (0, 0, 0, 0))
    second = Image.new("RGBA", (20, 20), (0, 0, 0, 0))
    first_draw = ImageDraw.Draw(first)
    second_draw = ImageDraw.Draw(second)
    first_draw.rectangle((4, 2, 9, 17), fill=(240, 20, 40, 255))
    first_draw.rectangle((10, 2, 15, 17), fill=(30, 50, 240, 255))
    second_draw.rectangle((4, 2, 9, 17), fill=(210, 35, 55, 255))
    second_draw.rectangle((10, 2, 15, 17), fill=(45, 65, 210, 255))
    profile = pixel_profile().model_copy(update={"palette_limit": 2})

    frames = normalize_sprites([first, second], profile)
    visible_colors = {
        tuple(pixel)
        for frame in frames
        for pixel in np.asarray(frame)[np.asarray(frame)[:, :, 3] > 0, :3]
    }

    assert len(visible_colors) <= 2


def test_lock_shared_palette_keeps_geometry_and_unifies_colors() -> None:
    first = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    second = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    ImageDraw.Draw(first).rectangle((1, 1, 4, 6), fill=(245, 240, 250, 255))
    ImageDraw.Draw(second).rectangle((3, 1, 6, 6), fill=(220, 215, 235, 255))

    locked = lock_shared_palette([first, second], 1)

    assert [frame.getchannel("A").getbbox() for frame in locked] == [
        first.getchannel("A").getbbox(),
        second.getchannel("A").getbbox(),
    ]
    colors = {
        tuple(pixel)
        for frame in locked
        for pixel in np.asarray(frame)[np.asarray(frame)[:, :, 3] > 0, :3]
    }
    assert len(colors) == 1


def test_lock_shared_palette_reserves_fixed_colors() -> None:
    image = Image.new("RGBA", (8, 8), (245, 240, 240, 255))
    fixed = (245, 242, 242)

    [locked] = lock_shared_palette([image], 2, fixed_colors=[fixed])
    colors = {tuple(pixel) for pixel in np.asarray(locked)[np.asarray(locked)[:, :, 3] > 0, :3]}

    assert fixed in colors
