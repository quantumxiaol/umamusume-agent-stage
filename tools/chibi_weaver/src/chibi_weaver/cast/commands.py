"""CLI for the illustrated Stage workflow."""

from pathlib import Path
from typing import Annotated

import typer

from chibi_weaver.campus import OUTFITS, TOOL
from chibi_weaver.install import Student
from chibi_weaver.schemas import load_yaml_model

from .animation import DRAWINGS
from .assemble import OUTPUT, assemble, check_duplicates, save_report
from .design import designs
from .ingest import ingest
from .plan import Plan, prepare
from .review import compare, proof

app = typer.Typer(no_args_is_help=True, help="Plan, cut, preview and install illustrated students.")

Slugs = Annotated[
    list[str] | None, typer.Option("--slug", help="Student ID. Repeat in sheet order.")
]
All = Annotated[bool, typer.Option("--all", help="All designs in classmates.txt, in file order.")]


def selection(slugs, everyone):
    if bool(slugs) == everyone:
        raise ValueError("Choose --slug (repeatable) or --all")
    return Plan(slugs=list(designs()) if everyone else slugs)


def summary(report, folder):
    typer.echo(f"{len(report['students'])} students. Review: {folder / report['pages'][0]}")
    for slot, group in report["silhouettes"].items():
        typer.echo(
            f"{slot}: {group['distinct']}/{group['students']} distinct torso outlines including installed students"
        )
        if group["review"]:
            typer.echo(f"Review similar poses: {group['review']}")
    for note in report["warnings"]:
        typer.echo(note)
    if report["review_outfits"]:
        typer.echo(f"Review outfit colours: {report['review_outfits']}")
    typer.echo(f"Report: {folder / 'report.json'}")


@app.command("plan")
def plan_command(
    slugs: Slugs = None,
    everyone: All = False,
    output: Annotated[Path, typer.Option("--output", "-o")] = TOOL / "output/cast",
    references: Annotated[Path | None, typer.Option(exists=True, file_okay=False)] = None,
):
    """Freeze sheet order and prepare reference boards and prompts. No network calls."""
    try:
        plan = selection(slugs, everyone)
        prepare(output, plan, references)
    except (ValueError, OSError, KeyError) as exc:
        raise typer.BadParameter(str(exc)) from exc
    typer.echo(
        f"{len(plan.slugs)} students. Prompts: {output / 'prompts'}. Put PNGs in {output / 'sheets'}."
    )


@app.command("proof")
def proof_command(
    job: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    outfit: str = "uniform",
    source: Annotated[Path | None, typer.Option(exists=True, file_okay=False)] = None,
):
    """Review the first front sheet, before producing the other nine."""
    if outfit not in OUTFITS:
        raise typer.BadParameter("Expected uniform or race-outfit")
    try:
        pages, group = proof(Plan.read(job), source or job / "sheets", job, outfit)
        typer.echo(f"Review faces and silhouettes: {job / pages[0]}")
        if group["review"]:
            typer.echo(f"Review similar poses: {group['review']}")
        check_duplicates({"silhouettes": {outfit: group}})
    except (ValueError, OSError, KeyError) as exc:
        raise typer.BadParameter(str(exc)) from exc


@app.command("ingest")
def ingest_command(
    job: Annotated[Path, typer.Argument(exists=True, file_okay=False)],
    source: Annotated[Path | None, typer.Option(exists=True, file_okay=False)] = None,
    replace: bool = False,
):
    """Cut ten transparent sheets per group into local two-outfit drawings."""
    try:
        plan = Plan.read(job)
        drawings = job / "drawings"
        ingest(plan, source or job / "sheets", drawings, replace=replace)
        report = compare(plan.slugs, drawings, job)
        save_report(job, report)
        summary(report, job)
        check_duplicates(report)
    except (ValueError, OSError, KeyError) as exc:
        raise typer.BadParameter(str(exc)) from exc


@app.command("build")
def build_command(
    slugs: Slugs = None,
    everyone: All = False,
    job: Annotated[Path | None, typer.Option(exists=True, file_okay=False)] = None,
    student: Annotated[Path | None, typer.Option(exists=True, dir_okay=False)] = None,
    preview: Annotated[bool, typer.Option("--preview", help="Also render animated GIFs.")] = False,
    apply: bool = False,
    replace: bool = False,
):
    """Rebuild checked-in drawings or a staged job. Dry run unless --apply is given."""
    try:
        if job and (slugs or everyone):
            raise ValueError("Use --job alone for the staged selection")
        folder = job / "build" if job else OUTPUT
        report = assemble(
            Plan.read(job) if job else selection(slugs, everyone),
            folder,
            preview=preview,
            student=load_yaml_model(student, Student) if student else None,
            apply=apply,
            replace=replace,
            drawings=job / "drawings" if job else DRAWINGS,
        )
    except (ValueError, OSError, KeyError) as exc:
        raise typer.BadParameter(str(exc)) from exc
    summary(report, folder)
    sizes = report["png_bytes"]
    result = "changed" if report["applied"] else "would change"
    typer.echo(
        f"{len(report['files'])} files {result}. Changed PNGs: {sizes['before']} -> {sizes['after']} bytes."
    )
