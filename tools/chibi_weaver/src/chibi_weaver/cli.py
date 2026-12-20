from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Annotated

import typer
from rich.console import Console

from chibi_weaver import campus, motions
from chibi_weaver.cast.commands import app as cast_app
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
from chibi_weaver.install import Student, enrollment
from chibi_weaver.minecraft import export_minecraft_structure
from chibi_weaver.prompting import build_generation_prompt
from chibi_weaver.qa import inspect_directory, inspect_frames
from chibi_weaver.runtime import export_actor_bundle
from chibi_weaver.schemas import (
    Identity,
    MotionSpec,
    OutfitSpec,
    RenderProfile,
    VisualSpec,
    dump_yaml_model,
    load_yaml_model,
)

app = typer.Typer(no_args_is_help=True, help="Build identity-consistent chibi sprites.")
app.add_typer(cast_app, name="cast")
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


@app.command("look")
def look(
    identity: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    outfit: Annotated[str, typer.Option()],
    output: Annotated[Path, typer.Option("--output", "-o")],
    replacement: Annotated[Path | None, typer.Option(exists=True, dir_okay=False)] = None,
) -> None:
    """Resolve a reusable character profile into a VisualSpec for an outfit."""
    source = load_yaml_model(identity, Identity)
    extra = load_yaml_model(replacement, OutfitSpec) if replacement else None
    dump_yaml_model(source.visual(outfit, extra), output)
    console.print(f"Wrote {output}")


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
    console.print(prompt, markup=False, highlight=False)


@app.command("ingest-sheet")
def ingest_sheet(
    sheet: Annotated[Path, typer.Argument(exists=True, dir_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")],
    profile: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    spec: Annotated[Path | None, typer.Option(exists=True, dir_okay=False)] = None,
    columns: Annotated[int | None, typer.Option(min=1)] = None,
    rows: Annotated[int | None, typer.Option(min=1)] = None,
    motion: str | None = None,
    directions: str | None = None,
    key_color: Annotated[str, typer.Option(help="RGB hex or auto")] = "auto",
    tolerance: Annotated[int, typer.Option(min=0, max=255)] = 18,
    fixed_colors: Annotated[
        str | None,
        typer.Option(help="Comma-separated #RRGGBB colors reserved in the sheet palette"),
    ] = None,
) -> None:
    render_profile = _profile(profile)
    if spec:
        if any(v is not None for v in (motion, directions, rows, columns)):
            raise typer.BadParameter("--spec supplies motion, directions, columns and rows")
        model = load_yaml_model(spec, MotionSpec)
        columns, rows = len(model.directions), model.frame_count
        directions = ",".join(model.directions)
        motion = model.motion_id
    columns, rows = columns or 4, rows or 1
    motion = motion or "idle"
    if not re.fullmatch("[a-z][a-z0-9_-]*", motion):
        raise typer.BadParameter("Invalid motion name")
    direction_names = [part.strip() for part in (directions or "down,left,right,up").split(",")]
    if any(part not in ("down", "left", "right", "up") for part in direction_names):
        raise typer.BadParameter("Use down,left,right,up or a subset")
    if spec:
        old = {
            p.relative_to(output).with_suffix("").as_posix()
            for p in discover_frames(output / motion)
        }
        if old - set(model.keys):
            raise typer.BadParameter("Stale frames found. Use a clean output directory.")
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
    spec: Annotated[list[Path] | None, typer.Option(exists=True, dir_okay=False)] = None,
    campus: bool = False,
) -> None:
    if campus and spec:
        raise typer.BadParameter("Choose either --campus or repeatable --spec")
    report = inspect_directory(
        frames, _profile(profile), [load_yaml_model(p, MotionSpec) for p in spec or []], campus
    )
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


@app.command("audit-stage")
def audit_stage(
    slug: str | None = None,
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/stage-audit.json"),
) -> None:
    """Inspect live base atlases, head palettes and optional motion sheets."""
    report = campus.audit(campus.STAGE, slug)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    typer.echo(
        f"{len(report['bundles'])} bundles, {report['motion_count']} optional clips. Review: {report['review_outfits']}. Report: {output}"
    )
    for slot, group in report["silhouettes"].items():
        typer.echo(f"{slot}: {group['distinct']}/{group['students']} distinct torso outlines")
        if group["review"]:
            typer.echo(f"Review similar poses: {group['review']}")
    if not report["passed"]:
        raise typer.Exit(code=2)


@app.command("unpack")
def unpack(
    directory: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")],
) -> None:
    """Extract a Stage atlas to a clean frame tree for local repairs."""
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise typer.BadParameter("Use an empty output directory")
    for key, frame in campus.read_base(directory).items():
        target = output / f"{key}.png"
        target.parent.mkdir(exist_ok=True, parents=True)
        frame.save(target)
    typer.echo(output)


@app.command("preview")
def preview(
    directories: Annotated[list[Path], typer.Argument(exists=True, file_okay=False)],
    output: Annotated[Path, typer.Option("--output", "-o")] = Path("output/preview.gif"),
) -> None:
    """Animate corresponding base frames side by side for visual review."""
    campus.preview(directories, output)
    typer.echo(output)


@app.command("install-stage")
def install_stage(
    source: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    student: Annotated[Path, typer.Option(exists=True, dir_okay=False)],
    apply: bool = False,
    replace: bool = False,
) -> None:
    """Validate a uniform + race-outfit pair and dorm assignment. Dry run by default."""
    try:
        result = enrollment(
            campus.STAGE, source, load_yaml_model(student, Student), apply=apply, replace=replace
        )
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise typer.BadParameter(str(error)) from error
    typer.echo(json.dumps(result, ensure_ascii=False, indent=2))


@app.command("motion-spec")
def motion_spec(name: str, output: Annotated[Path, typer.Option("--output", "-o")]) -> None:
    """Use the exact dimensions and timing the current Stage player expects."""
    available = motions.specs()
    if name not in available:
        raise typer.BadParameter("Choose one of " + ", ".join(available))
    dump_yaml_model(available[name], output)


@app.command("install-motion")
def install_motion(
    source: Annotated[Path, typer.Argument(exists=True)],
    bundle: Annotated[str, typer.Option()],
    motion: Annotated[str, typer.Option()],
    apply: bool = False,
    replace: bool = False,
) -> None:
    """Add an optional motion from normalized frames or an already packed sheet."""
    try:
        result = motions.install_motion(
            campus.STAGE, bundle, motion, source, apply=apply, replace=replace
        )
    except (OSError, ValueError, KeyError) as error:
        raise typer.BadParameter(str(error)) from error
    typer.echo(json.dumps(result, ensure_ascii=False, indent=2))


def main() -> None:
    app()


if __name__ == "__main__":
    main()
