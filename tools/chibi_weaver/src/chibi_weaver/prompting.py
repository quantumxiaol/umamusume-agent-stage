from __future__ import annotations

from chibi_weaver.schemas import MotionSpec, RenderProfile, VisualSpec


def build_generation_prompt(
    visual: VisualSpec,
    motion: MotionSpec,
    profile: RenderProfile,
    outfit_label: str | None = None,
    chroma_key: str = "#00FF00",
) -> str:
    directions = ", ".join(direction.value for direction in motion.directions)
    columns, rows = len(motion.directions), motion.frame_count
    features = "; ".join(visual.signature_features + visual.identity_invariants)
    outfit = visual.outfit.model_dump_json(exclude_none=True)
    identity = visual.model_dump_json(
        include={"hair", "eyes", "skin", "ears", "tail"}, exclude_none=True
    )
    style = (
        "Hand-authored pixel clusters with hard edges and no antialiasing."
        if profile.mode == "pixel"
        else "High-resolution chibi illustration with clean silhouettes and smooth contours."
    )
    palette = f"Use at most {profile.palette_limit} colors." if profile.palette_limit else ""
    timing = "loop seamlessly" if motion.loop else "play once"
    notes = " ".join(motion.pose_notes)
    position = (
        "Stay in place, feet on one baseline."
        if motion.in_place
        else "Follow the specified trajectory."
    )
    return f"""Draw a game sprite sheet for {visual.display_name or visual.character_id} ({visual.body}).
Layout: {columns} columns x {rows} rows, exactly {len(motion.keys)} equal cells. One full body per cell.
Columns left to right: {directions}. Down faces the viewer, up faces away.
Rows top to bottom: successive poses of {motion.motion_id}, {rows} frame(s) per direction at {motion.fps:g} fps, {timing}.
All directions on one row show the same phase. {position} {notes}
Keep size, identity, outfit and construction consistent across every view. Use the references for identity and clothing.
Anatomical left/right always belong to the character. Never mirror asymmetric details.
Identity: {identity}
Outfit {outfit_label or visual.outfit.outfit_id or ""}: {outfit}
Key details: {features}
Style: {style} {palette}
Each cell targets {profile.frame_width}x{profile.frame_height}, height {profile.character_height}px for a standing figure.
Leave clear padding around the full silhouette including hair, ears, accessories and tail.
Solid {chroma_key} background only. Keep that color out of the character.
No shadows, labels, lines between cells, scenery, cropping or duplicated body parts."""
