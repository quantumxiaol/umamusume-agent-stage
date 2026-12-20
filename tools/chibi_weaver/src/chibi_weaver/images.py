from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from io import BytesIO
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

from chibi_weaver.schemas import RenderProfile


def encode_sheet(sheet: Image.Image) -> bytes:
    """Index exact RGBA values when they fit in a PNG palette. No second quantization."""
    if sheet.mode != "RGBA":
        sheet = sheet.convert("RGBA")
    colors = sheet.getcolors(256)
    if colors is not None:
        table = {rgba: i for i, (_, rgba) in enumerate(colors)}
        indices = bytes(table[pixel] for pixel in sheet.get_flattened_data())
        indexed = Image.frombytes("P", sheet.size, indices)
        indexed.putpalette(bytes(c for rgba in table for c in rgba[:3]))
        indexed.info["transparency"] = bytes(rgba[3] for rgba in table)
        sheet = indexed
    output = BytesIO()
    sheet.save(output, format="PNG", optimize=True)
    return output.getvalue()


def open_rgba(path: str | Path) -> Image.Image:
    with Image.open(path) as image:
        return image.convert("RGBA")


def alpha_bbox(image: Image.Image, threshold: int = 1) -> tuple[int, int, int, int] | None:
    rgba = np.asarray(image.convert("RGBA"))
    mask = (rgba[:, :, 3] >= threshold).astype(np.uint8)
    points = cv2.findNonZero(mask)
    if points is None:
        return None
    x, y, width, height = cv2.boundingRect(points)
    return x, y, x + width, y + height


def remove_flat_background(
    image: Image.Image,
    key: tuple[int, int, int] | None = None,
    tolerance: int = 18,
) -> Image.Image:
    """Remove a flat or chroma-key background.

    Auto-detected backgrounds use a conservative border flood-fill. An explicit chroma key removes
    every matching region, including background holes enclosed by hair, limbs, or a curled tail.
    """
    rgba = np.array(image.convert("RGBA"), copy=True)
    rgb = rgba[:, :, :3].astype(np.int16)
    auto_key = key is None
    if key is None:
        corners = np.array([rgb[0, 0], rgb[0, -1], rgb[-1, 0], rgb[-1, -1]])
        key = tuple(int(v) for v in np.median(corners, axis=0))
    distance = np.max(np.abs(rgb - np.array(key, dtype=np.int16)), axis=2)
    candidate = distance <= tolerance
    key_hsv = cv2.cvtColor(np.uint8([[key]]), cv2.COLOR_RGB2HSV)[0, 0]
    if key_hsv[1] >= 180:
        hsv = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2HSV)
        hue_delta = np.abs(hsv[:, :, 0].astype(np.int16) - int(key_hsv[0]))
        hue_delta = np.minimum(hue_delta, 180 - hue_delta)
        candidate |= (hue_delta <= 12) & (hsv[:, :, 1] >= 80)
    if auto_key:
        connected = candidate.astype(np.uint8)
        for x, y in (
            (0, 0),
            (candidate.shape[1] - 1, 0),
            (0, candidate.shape[0] - 1),
            (candidate.shape[1] - 1, candidate.shape[0] - 1),
        ):
            if connected[y, x] == 1:
                flood = np.zeros((candidate.shape[0] + 2, candidate.shape[1] + 2), np.uint8)
                cv2.floodFill(connected, flood, (x, y), 2)
        candidate = connected == 2
    rgba[candidate, 3] = 0
    return Image.fromarray(rgba, "RGBA")


def harden_alpha(image: Image.Image, threshold: int) -> Image.Image:
    rgba = np.array(image.convert("RGBA"), copy=True)
    rgba[:, :, 3] = np.where(rgba[:, :, 3] >= threshold, 255, 0).astype(np.uint8)
    rgba[rgba[:, :, 3] == 0, :3] = 0
    return Image.fromarray(rgba, "RGBA")


def remove_edge_components(image: Image.Image, threshold: int = 1) -> Image.Image:
    """Remove foreground fragments that enter a generated grid cell from its edges.

    Image generators do not always respect exact grid boundaries: a tail or strand from the
    neighboring pose can cross into the next mathematical cell. Prompts require a clear margin
    around every pose, so any opaque component connected to a cell edge is spill rather than the
    intended sprite.
    """
    rgba = np.array(image.convert("RGBA"), copy=True)
    mask = (rgba[:, :, 3] >= threshold).astype(np.uint8)
    component_count, labels = cv2.connectedComponents(mask, connectivity=8)
    if component_count <= 1:
        return Image.fromarray(rgba, "RGBA")
    edge_labels = np.unique(
        np.concatenate((labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]))
    )
    edge_labels = edge_labels[edge_labels != 0]
    if len(edge_labels):
        rgba[np.isin(labels, edge_labels), 3] = 0
        rgba[rgba[:, :, 3] == 0, :3] = 0
    return Image.fromarray(rgba, "RGBA")


def dominant_colors(image: Image.Image, limit: int = 16) -> list[dict[str, int | str]]:
    rgba = np.asarray(image.convert("RGBA"))
    opaque = rgba[rgba[:, :, 3] >= 128, :3]
    if len(opaque) == 0:
        return []
    # Five-bit buckets keep the report stable across anti-aliased illustration pixels.
    buckets = (opaque // 8) * 8 + 4
    counts = Counter(map(tuple, buckets.tolist()))
    total = sum(counts.values())
    return [
        {
            "hex": f"#{r:02X}{g:02X}{b:02X}",
            "pixels": count,
            "share_ppm": round(count / total * 1_000_000),
        }
        for (r, g, b), count in counts.most_common(limit)
    ]


def build_shared_palette(
    images: Iterable[Image.Image],
    colors: int,
    *,
    fixed_colors: Iterable[tuple[int, int, int]] = (),
) -> Image.Image | None:
    """Learn one palette from the visible pixels of a complete animation sheet."""
    opaque_sets: list[np.ndarray] = []
    for image in images:
        pixels = np.asarray(image.convert("RGBA"))
        opaque = pixels[pixels[:, :, 3] > 0, :3]
        if len(opaque):
            opaque_sets.append(opaque)
    if not opaque_sets:
        return None
    fixed = list(dict.fromkeys(fixed_colors))
    if len(fixed) > colors:
        raise ValueError("fixed colors exceed palette limit")
    samples = np.concatenate(opaque_sets, axis=0)
    if fixed:
        fixed_array = np.asarray(fixed, dtype=np.int32)
        distances = np.sqrt(
            np.min(
                np.sum(
                    (samples.astype(np.int32)[:, None, :] - fixed_array[None, :, :]) ** 2,
                    axis=2,
                ),
                axis=1,
            )
        )
        samples = samples[distances > 24]
    learned_count = max(1, colors - len(fixed))
    entries = fixed.copy()
    if len(samples):
        learned = Image.fromarray(samples.reshape((-1, 1, 3)), "RGB").quantize(
            colors=learned_count,
            method=Image.Quantize.MEDIANCUT,
            dither=Image.Dither.NONE,
        )
        learned_values = learned.getpalette() or []
        for index in range(learned_count):
            start = index * 3
            color = tuple(learned_values[start : start + 3])
            if len(color) == 3 and color not in entries:
                entries.append(color)
            if len(entries) == colors:
                break
    filler = entries[-1]
    entries.extend([filler] * (256 - len(entries)))
    palette = Image.new("P", (1, 1))
    palette.putpalette([channel for color in entries for channel in color])
    return palette


def quantize_rgba(
    image: Image.Image,
    colors: int | None,
    *,
    palette: Image.Image | None = None,
) -> Image.Image:
    rgba = image.convert("RGBA")
    if colors is None:
        return rgba
    alpha = rgba.getchannel("A")
    pixels = np.asarray(rgba)
    opaque = pixels[pixels[:, :, 3] > 0, :3]
    if len(opaque) == 0:
        return rgba
    rgb = rgba.convert("RGB")
    # Learn from visible pixels only so transparent padding does not consume a palette slot.
    palette_source = palette or build_shared_palette([rgba], colors)
    assert palette_source is not None
    result = rgb.quantize(palette=palette_source, dither=Image.Dither.NONE).convert("RGBA")
    result.putalpha(alpha)
    return result


def normalize_sprite(
    image: Image.Image,
    profile: RenderProfile,
    *,
    quantize: bool = True,
    palette: Image.Image | None = None,
) -> Image.Image:
    rgba = image.convert("RGBA")
    if rgba.getchannel("A").getextrema() == (255, 255):
        rgba = remove_flat_background(rgba)
    rgba = harden_alpha(rgba, profile.alpha_threshold) if profile.mode == "pixel" else rgba
    bbox = alpha_bbox(rgba, threshold=max(profile.alpha_threshold, 1))
    canvas = Image.new("RGBA", (profile.frame_width, profile.frame_height), (0, 0, 0, 0))
    if bbox is None:
        return canvas
    cropped = rgba.crop(bbox)
    max_width = profile.frame_width - 2 * profile.padding
    max_height = min(profile.character_height, profile.frame_height - profile.padding)
    scale = min(max_width / cropped.width, max_height / cropped.height)
    width = max(1, round(cropped.width * scale))
    height = max(1, round(cropped.height * scale))
    resample = (
        Image.Resampling.NEAREST if profile.resampling == "nearest" else Image.Resampling.LANCZOS
    )
    cropped = cropped.resize((width, height), resample=resample)
    if profile.mode == "pixel":
        cropped = harden_alpha(cropped, profile.alpha_threshold)
        if quantize:
            cropped = quantize_rgba(cropped, profile.palette_limit, palette=palette)
    x = (profile.frame_width - width) // 2
    y = profile.frame_height - profile.padding - height
    canvas.alpha_composite(cropped, (x, y))
    return canvas


def normalize_sprites(
    images: Iterable[Image.Image],
    profile: RenderProfile,
    *,
    fixed_colors: Iterable[tuple[int, int, int]] = (),
) -> list[Image.Image]:
    """Normalize a sheet with one shared palette so animation frames do not color-flicker."""
    normalized = [normalize_sprite(image, profile, quantize=False) for image in images]
    if profile.mode != "pixel" or profile.palette_limit is None:
        return normalized
    palette = build_shared_palette(
        normalized,
        profile.palette_limit,
        fixed_colors=fixed_colors,
    )
    if palette is None:
        return normalized
    return [quantize_rgba(image, profile.palette_limit, palette=palette) for image in normalized]


def lock_shared_palette(
    images: Iterable[Image.Image],
    colors: int,
    *,
    fixed_colors: Iterable[tuple[int, int, int]] = (),
) -> list[Image.Image]:
    """Re-quantize completed frames to one actor-level palette without changing geometry."""
    sources = [image.convert("RGBA") for image in images]
    palette = build_shared_palette(sources, colors, fixed_colors=fixed_colors)
    if palette is None:
        return sources
    return [quantize_rgba(image, colors, palette=palette) for image in sources]


def split_grid(image: Image.Image, columns: int, rows: int) -> list[Image.Image]:
    if columns < 1 or rows < 1:
        raise ValueError("columns and rows must be positive")
    # Image generators frequently return an odd width even for an explicitly equal grid.
    # Rounded proportional boundaries keep every source pixel while limiting cell-size drift to 1px.
    x_edges = [round(index * image.width / columns) for index in range(columns + 1)]
    y_edges = [round(index * image.height / rows) for index in range(rows + 1)]
    return [
        image.crop((x_edges[column], y_edges[row], x_edges[column + 1], y_edges[row + 1]))
        for row in range(rows)
        for column in range(columns)
    ]


def _foreground_edges(projection: np.ndarray, parts: int) -> list[int]:
    """Place internal grid cuts in blank foreground-projection runs near equal divisions."""
    length = len(projection)
    if parts == 1:
        return [0, length]
    blank = projection == 0
    runs: list[tuple[int, int]] = []
    start: int | None = None
    for index, is_blank in enumerate(blank.tolist() + [False]):
        if is_blank and start is None:
            start = index
        elif not is_blank and start is not None:
            if start > 0 and index < length:
                runs.append((start, index))
            start = None
    if len(runs) < parts - 1:
        return [round(index * length / parts) for index in range(parts + 1)]
    available = list(runs)
    cuts: list[int] = []
    for part in range(1, parts):
        expected = part * length / parts
        run = min(
            available,
            key=lambda item: (
                0
                if item[0] <= expected <= item[1]
                else min(abs(expected - item[0]), abs(expected - item[1]))
            ),
        )
        available.remove(run)
        cuts.append(round((run[0] + run[1]) / 2))
    cuts.sort()
    return [0, *cuts, length]


def split_foreground_grid(
    image: Image.Image,
    columns: int,
    rows: int,
    threshold: int = 1,
) -> list[Image.Image]:
    """Split a transparent sheet at real blank gutters instead of assumed equal boundaries."""
    if columns < 1 or rows < 1:
        raise ValueError("columns and rows must be positive")
    alpha = np.asarray(image.convert("RGBA"))[:, :, 3] >= threshold
    x_edges = _foreground_edges(alpha.sum(axis=0), columns)
    y_edges = _foreground_edges(alpha.sum(axis=1), rows)
    return [
        image.crop((x_edges[column], y_edges[row], x_edges[column + 1], y_edges[row + 1]))
        for row in range(rows)
        for column in range(columns)
    ]


def build_reference_canvas(
    paths: Iterable[str | Path], output: str | Path, cell_height: int = 768
) -> Path:
    sources = [(Path(path), open_rgba(path)) for path in paths]
    if not sources:
        raise ValueError("at least one reference image is required")
    border, label_height = 24, 40
    cells: list[tuple[Path, Image.Image]] = []
    for path, source in sources:
        bbox = alpha_bbox(source) or (0, 0, source.width, source.height)
        crop = source.crop(bbox)
        scale = min(1.0, (cell_height - label_height - 2 * border) / crop.height)
        crop = crop.resize(
            (max(1, round(crop.width * scale)), max(1, round(crop.height * scale))),
            Image.Resampling.LANCZOS,
        )
        cells.append((path, crop))
    cell_width = max(crop.width for _, crop in cells) + 2 * border
    canvas = Image.new("RGBA", (cell_width * len(cells), cell_height), (238, 238, 238, 255))
    draw = ImageDraw.Draw(canvas)
    for index, (path, crop) in enumerate(cells):
        x0 = index * cell_width
        x = x0 + (cell_width - crop.width) // 2
        y = label_height + (cell_height - label_height - crop.height) // 2
        canvas.alpha_composite(crop, (x, y))
        draw.text((x0 + border, 12), f"Image {index + 1}: {path.name}", fill=(25, 25, 25, 255))
    target = Path(output)
    target.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(target)
    return target
