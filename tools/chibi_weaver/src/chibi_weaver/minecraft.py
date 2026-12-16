from __future__ import annotations

import gzip
import json
import struct
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

from chibi_weaver.images import open_rgba

# Stable, readily obtainable blocks. Colors are representative map-facing RGB values.
BLOCK_PALETTE: dict[str, tuple[int, int, int]] = {
    "minecraft:black_concrete": (8, 10, 15),
    "minecraft:gray_concrete": (54, 57, 61),
    "minecraft:light_gray_concrete": (125, 125, 115),
    "minecraft:white_concrete": (207, 213, 214),
    "minecraft:brown_concrete": (96, 59, 31),
    "minecraft:red_concrete": (142, 33, 33),
    "minecraft:orange_concrete": (224, 97, 0),
    "minecraft:yellow_concrete": (241, 175, 21),
    "minecraft:lime_concrete": (94, 168, 24),
    "minecraft:green_concrete": (73, 91, 36),
    "minecraft:cyan_concrete": (21, 119, 136),
    "minecraft:light_blue_concrete": (36, 137, 199),
    "minecraft:blue_concrete": (44, 46, 143),
    "minecraft:purple_concrete": (100, 32, 156),
    "minecraft:magenta_concrete": (169, 48, 159),
    "minecraft:pink_concrete": (214, 101, 143),
    "minecraft:terracotta": (152, 94, 67),
    "minecraft:white_terracotta": (209, 178, 161),
    "minecraft:orange_terracotta": (161, 83, 37),
    "minecraft:yellow_terracotta": (186, 133, 35),
    "minecraft:brown_terracotta": (77, 51, 36),
    "minecraft:red_terracotta": (143, 61, 47),
    "minecraft:light_gray_terracotta": (135, 106, 97),
    "minecraft:gray_terracotta": (57, 42, 35),
    "minecraft:blue_terracotta": (74, 60, 91),
    "minecraft:purple_terracotta": (118, 70, 86),
    "minecraft:pink_terracotta": (160, 77, 78),
}


def _nearest_blocks(
    image: Image.Image, alpha_threshold: int
) -> tuple[np.ndarray, np.ndarray, list[str]]:
    rgba = np.asarray(image.convert("RGBA"))
    names = list(BLOCK_PALETTE)
    colors = np.array([BLOCK_PALETTE[name] for name in names], dtype=np.int32)
    pixels = rgba[:, :, :3].astype(np.int32)
    # Weighted distance better reflects human brightness sensitivity.
    weights = np.array([0.299, 0.587, 0.114])
    distance = np.sum(((pixels[:, :, None, :] - colors[None, None, :, :]) ** 2) * weights, axis=3)
    indices = np.argmin(distance, axis=2)
    visible = rgba[:, :, 3] >= alpha_threshold
    return indices, visible, names


def _name(value: str) -> bytes:
    encoded = value.encode("utf-8")
    return struct.pack(">H", len(encoded)) + encoded


def _tag_header(tag_type: int, name: str) -> bytes:
    return bytes([tag_type]) + _name(name)


def _tag_int(name: str, value: int) -> bytes:
    return _tag_header(3, name) + struct.pack(">i", value)


def _tag_string(name: str, value: str) -> bytes:
    return _tag_header(8, name) + _name(value)


def _tag_int_list(name: str, values: list[int]) -> bytes:
    return (
        _tag_header(9, name)
        + bytes([3])
        + struct.pack(">i", len(values))
        + b"".join(struct.pack(">i", value) for value in values)
    )


def _structure_nbt(width: int, height: int, blocks: list[tuple[int, int, int]]) -> bytes:
    used_states = sorted({state for _, _, state in blocks})
    state_remap = {state: index for index, state in enumerate(used_states)}
    names = list(BLOCK_PALETTE)
    payload = bytearray()
    payload += _tag_int("DataVersion", 3955)
    payload += _tag_int_list("size", [width, height, 1])
    payload += _tag_header(9, "palette") + bytes([10]) + struct.pack(">i", len(used_states))
    for state in used_states:
        payload += _tag_string("Name", names[state]) + b"\x00"
    payload += _tag_header(9, "blocks") + bytes([10]) + struct.pack(">i", len(blocks))
    for x, y, state in blocks:
        payload += _tag_int_list("pos", [x, y, 0])
        payload += _tag_int("state", state_remap[state])
        payload += b"\x00"
    payload += _tag_header(9, "entities") + bytes([10]) + struct.pack(">i", 0)
    payload += b"\x00"
    return bytes([10]) + _name("") + bytes(payload)


def export_minecraft_structure(
    image_path: str | Path,
    output_dir: str | Path,
    alpha_threshold: int = 128,
    origin: tuple[int, int, int] = (0, 0, 0),
) -> dict[str, object]:
    image = open_rgba(image_path)
    indices, visible, names = _nearest_blocks(image, alpha_threshold)
    blocks: list[tuple[int, int, int]] = []
    materials: Counter[str] = Counter()
    preview = np.zeros((image.height, image.width, 4), dtype=np.uint8)
    ox, oy, oz = origin
    commands: list[str] = []
    for image_y in range(image.height):
        for x in range(image.width):
            if not visible[image_y, x]:
                continue
            y = image.height - 1 - image_y
            state = int(indices[image_y, x])
            name = names[state]
            blocks.append((x, y, state))
            materials[name] += 1
            preview[image_y, x, :3] = BLOCK_PALETTE[name]
            preview[image_y, x, 3] = 255
            commands.append(f"setblock ~{ox + x} ~{oy + y} ~{oz} {name}")

    target = Path(output_dir)
    target.mkdir(parents=True, exist_ok=True)
    nbt_path = target / "sprite.nbt"
    with gzip.GzipFile(filename=str(nbt_path), mode="wb", mtime=0) as handle:
        handle.write(_structure_nbt(image.width, image.height, blocks))
    function_path = target / "sprite.mcfunction"
    function_path.write_text("\n".join(commands) + ("\n" if commands else ""), encoding="utf-8")
    preview_path = target / "preview.png"
    Image.fromarray(preview, "RGBA").save(preview_path)
    manifest: dict[str, object] = {
        "schema_version": 1,
        "source": str(image_path),
        "size": [image.width, image.height, 1],
        "orientation": "vertical_xy_facing_positive_z",
        "block_count": len(blocks),
        "materials": dict(sorted(materials.items())),
        "files": {
            "java_structure": nbt_path.name,
            "mcfunction_fallback": function_path.name,
            "preview": preview_path.name,
        },
        "notes": [
            "Java 1.21+ datapacks use data/<namespace>/structure/<name>.nbt.",
            "Direct world installs use generated/<namespace>/structures on 1.21.x and generated/<namespace>/structure on 26.1+.",
            "Place with /place template <namespace>:<name> <x> <y> <z>.",
            "The mcfunction is a portable fallback and places the mural relative to the executor.",
        ],
    }
    (target / "materials.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return manifest
