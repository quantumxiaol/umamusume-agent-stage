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
    features = "; ".join(visual.signature_features + visual.identity_invariants)
    outfit = visual.outfit.model_dump(exclude_none=True)
    return f"""Use case: stylized-concept
Asset type: production game sprite source sheet
Primary request: redraw the referenced character as a coherent {profile.mode} chibi sprite sheet for motion {motion.motion_id}
Input images: identity and outfit references listed in the VisualSpec; preserve their character design, not their original pose
Subject: {visual.display_name or visual.character_id}; body preset {visual.body}; outfit {outfit_label or visual.outfit.outfit_id or outfit}
Style/medium: hand-authored pixel art with deliberate pixel clusters, hard edges, no anti-aliasing, no painterly miniature look
Composition/framing: {len(motion.directions)} equal cells in one horizontal row ordered {directions}; exactly one full-body character centered in each cell; neutral in-place game pose; feet share one baseline; generous cell padding
Color palette: at most {profile.palette_limit or 32} colors across the whole sheet; preserve hair, skin, eyes, ears, outfit, tail, and accessory colors
Identity invariants: {features}
Direction rule: left and right mean the character's own facing direction; do not mirror asymmetric ear accessories, streaks, ribbons, or clothing details to the wrong anatomical side
Frame target: each final logical frame will be {profile.frame_width}x{profile.frame_height}; character height {profile.character_height}px; keep silhouette readable at that size
Scene/backdrop: perfectly flat solid {chroma_key} chroma-key background; one uniform color, no shadows, gradient, texture, floor plane, border, grid, labels, or separators
Constraints: ears and full tail visible; no cropping; no extra props; no text; no watermark; no duplicated body parts; each cell contains one character only; keep the same proportions and outfit construction in every direction
Avoid: smooth vector art; soft glow; semitransparent pixels; 3D rendering; high-resolution anime illustration merely reduced in size"""
