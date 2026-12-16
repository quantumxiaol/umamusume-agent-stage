from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated

import typer
from rich.console import Console

from chibi_weaver.exporters import discover_frames, export_atlas, export_gif
from chibi_weaver.images import (
    alpha_bbox,
    build_reference_canvas,
    dominant_colors,
    lock_shared_palette,
    normalize_sprite,
    normalize_sprites,
    open_rgba,
    remove_edge_components,
    remove_flat_background,
    split_foreground_grid,
)
from chibi_weaver.minecraft import export_minecraft_structure
from chibi_weaver.prompting import build_generation_prompt
from chibi_weaver.qa import inspect_frames
from chibi_weaver.runtime import export_actor_bundle
from chibi_weaver.schemas import MotionSpec, RenderProfile, VisualSpec, load_yaml_model

app = typer.Typer(no_args_is_help=True, help="Build identity-consistent chibi sprites.")
console = Console()


def _profile(path: Path) -> RenderProfile:
    return load_yaml_model(path, RenderProfile)  # type: ignore[return-value]


def _parse_fixed_colors(value: str | None) -> list[tuple[int, int, int]]:
    fixed: list[tuple[int, int, int]] = []
    if not value:
        return fixed
    for raw in value.split(","):
        color = raw.strip().removeprefix("#")
        if len(color) != 6:
            raise typer.BadParameter("fixed-colors entries must use #RRGGBB")
        try:
            fixed.append(tuple(int(color[index : index + 2], 16) for index in (0, 2, 4)))
        except ValueError as error:
            raise typer.BadParameter("fixed-colors entries must use #RRGGBB") from error
    return fixed


@app.command("validate-spec")
def validate_spec(
    visual: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    motion: Annotated[Path | None, typer.Option()] = None,
    profile: Annotated[Path | None, typer.Option()] = None,
) -> None:
    loaded = [load_yaml_model(visual, VisualSpec)]
    if motion:
        loaded.append(load_yaml_model(motion, MotionSpec))
    if profile:
        loaded.append(load_yaml_model(profile, RenderProfile))
    console.print(f"[green]Valid[/green]: {', '.join(type(value).__name__ for value in loaded)}")


@app.command("analyze-reference")
def analyze_reference(
    image: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path | None, typer.Option("--output", "-o")] = None,
    colors: Annotated[int, typer.Option(min=1, max=64)] = 16,
) -> None:
    source = open_rgba(image)
    payload = {
        "path": str(image),
        "size": list(source.size),
        "alpha_bbox": list(alpha_bbox(source) or []),
        "alpha_extrema": list(source.getchannel("A").getextrema()),
        "dominant_colors": dominant_colors(source, colors),
    }
    rendered = json.dumps(payload, ensure_ascii=False, indent=2)
    if output:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(rendered, encoding="utf-8")
    console.print(rendered)


@app.command("reference-canvas")
def reference_canvas(
    images: Annotated[list[Path], typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/reference-canvas.png"),
) -> None:
    target = build_reference_canvas(images, output)
    console.print(f"[green]Wrote[/green] {target}")


@app.command("make-prompt")
def make_prompt(
    visual: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    motion: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    output: Annotated[Path | None, typer.Option("--output", "-o")] = None,
    outfit: Annotated[str | None, typer.Option()] = None,
) -> None:
    prompt = build_generation_prompt(
        load_yaml_model(visual, VisualSpec),  # type: ignore[arg-type]
        load_yaml_model(motion, MotionSpec),  # type: ignore[arg-type]
        load_yaml_model(profile, RenderProfile),  # type: ignore[arg-type]
        outfit,
    )
    if output:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(prompt + "\n", encoding="utf-8")
    console.print(prompt)


@app.command("ingest-sheet")
def ingest_sheet(
    sheet: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    columns: Annotated[int, typer.Option(min=1)] = 4,
    rows: Annotated[int, typer.Option(min=1)] = 1,
    motion: str = "idle",
    directions: str = "down,left,right,up",
    key_color: Annotated[str, typer.Option(help="RGB hex or auto")] = "auto",
    tolerance: Annotated[int, typer.Option(min=0, max=255)] = 18,
    fixed_colors: Annotated[
        str | None,
        typer.Option(help="Comma-separated #RRGGBB colors reserved in the sheet palette"),
    ] = None,
) -> None:
    render_profile = _profile(profile)
    key = None
    if key_color != "auto":
        value = key_color.removeprefix("#")
        if len(value) != 6:
            raise typer.BadParameter("key-color must be auto or #RRGGBB")
        key = tuple(int(value[index : index + 2], 16) for index in (0, 2, 4))
    source = remove_flat_background(open_rgba(sheet), key=key, tolerance=tolerance)
    cells = split_foreground_grid(
        source,
        columns,
        rows,
        threshold=render_profile.alpha_threshold,
    )
    direction_names = [part.strip() for part in directions.split(",") if part.strip()]
    if len(direction_names) not in {1, len(cells)} and len(cells) % len(direction_names):
        raise typer.BadParameter("directions must have length 1, cell count, or divide cell count")
    cleaned_cells = [
        remove_edge_components(cell, threshold=render_profile.alpha_threshold) for cell in cells
    ]
    normalized_cells = normalize_sprites(
        cleaned_cells,
        render_profile,
        fixed_colors=_parse_fixed_colors(fixed_colors),
    )
    written: list[Path] = []
    per_direction: dict[str, int] = {}
    for index, normalized in enumerate(normalized_cells):
        direction = direction_names[index % len(direction_names)]
        frame_index = per_direction.get(direction, 0)
        per_direction[direction] = frame_index + 1
        target = output / motion / direction / f"{frame_index:03d}.png"
        target.parent.mkdir(parents=True, exist_ok=True)
        normalized.save(target)
        written.append(target)
    report = inspect_frames(written, render_profile)
    report_path = output / "qa-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    console.print(f"[green]Wrote[/green] {len(written)} frames and {report_path}")
    if not report["passed"]:
        raise typer.Exit(code=2)


@app.command("normalize-frame")
def normalize_frame(
    image: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
) -> None:
    target = normalize_sprite(open_rgba(image), _profile(profile))
    output.parent.mkdir(parents=True, exist_ok=True)
    target.save(output)
    console.print(f"[green]Wrote[/green] {output}")


@app.command("lock-palette")
def lock_palette(
    frames: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    fixed_colors: Annotated[
        str | None,
        typer.Option(help="Comma-separated #RRGGBB colors reserved in the shared palette"),
    ] = None,
) -> None:
    render_profile = _profile(profile)
    paths = discover_frames(frames)
    if not paths:
        raise typer.BadParameter("frames directory contains no PNG files")
    images = [open_rgba(path) for path in paths]
    fixed = _parse_fixed_colors(fixed_colors)
    if render_profile.mode == "pixel" and render_profile.palette_limit is not None:
        images = lock_shared_palette(
            images,
            render_profile.palette_limit,
            fixed_colors=fixed,
        )
    written: list[Path] = []
    for source, image in zip(paths, images, strict=True):
        target = output / source.relative_to(frames)
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target)
        written.append(target)
    report = inspect_frames(written, render_profile)
    report_path = output / "qa-report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    console.print(f"[green]Wrote[/green] {len(written)} palette-locked frames and {report_path}")
    if not report["passed"]:
        raise typer.Exit(code=2)


@app.command("pack")
def pack(
    frames: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/build"),
    fps: Annotated[float, typer.Option(min=0.1, max=60)] = 8,
) -> None:
    paths = discover_frames(frames)
    output.mkdir(parents=True, exist_ok=True)
    export_atlas(paths, frames, output / "atlas.png", output / "atlas.json")
    export_gif(paths, output / "preview.gif", fps=fps)
    console.print(f"[green]Wrote[/green] atlas.png, atlas.json and preview.gif in {output}")


@app.command("bundle")
def bundle(
    frames: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    actor_id: Annotated[str, typer.Option("--actor-id")],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/actor"),
    display_name: Annotated[str | None, typer.Option("--display-name")] = None,
    outfit_id: Annotated[str, typer.Option("--outfit-id")] = "default",
    speed: Annotated[float, typer.Option("--speed", min=1, max=1000)] = 96,
    idle_after_ms: Annotated[int, typer.Option("--idle-after-ms", min=0)] = 1200,
    scale: Annotated[int, typer.Option(min=1, max=8)] = 3,
) -> None:
    manifest = export_actor_bundle(
        frames,
        output,
        actor_id=actor_id,
        display_name=display_name,
        outfit_id=outfit_id,
        speed_px_per_second=speed,
        idle_after_ms=idle_after_ms,
        scale=scale,
    )
    fallbacks = [
        state for state, animation in manifest.animations.items() if animation.fallback is not None
    ]
    fallback_note = f"; fallbacks: {', '.join(fallbacks)} -> stand" if fallbacks else ""
    console.print(
        f"[green]Wrote[/green] actor.json, atlas.png and atlas.json in {output}{fallback_note}"
    )


@app.command("qa")
def qa(
    frames: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/qa-report.json"),
) -> None:
    report = inspect_frames(discover_frames(frames), _profile(profile))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    console.print(
        f"[{'green' if report['passed'] else 'red'}]{'PASS' if report['passed'] else 'FAIL'}[/] {output}"
    )
    if not report["passed"]:
        raise typer.Exit(code=2)


@app.command("minecraft")
def minecraft(
    image: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/minecraft"),
) -> None:
    manifest = export_minecraft_structure(image, output)
    console.print(
        f"[green]Wrote[/green] Java structure, mcfunction, preview and materials for "
        f"{manifest['block_count']} blocks in {output}"
    )


def main() -> None:
    app()


if __name__ == "__main__":
    main()
