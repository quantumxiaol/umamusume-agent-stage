# VisualSpec authoring

The schema lives in `src/chibi_weaver/schemas.py`. Start from an example under `examples/` and
validate it instead of guessing fields.

## Required identity layers

Record all of the following even for a highly abstract sprite:

- hair length and outer silhouette, plus front/side-lock shape;
- ear shape, accessory construction, and anatomical side;
- tail shape, volume, color, and tip color;
- upper-body and skirt/trouser silhouette;
- skin, hair, eye, outfit, tights, and shoe palette;
- one or two asymmetrical or signature details.

Color alone is insufficient: a shared body with a changed palette reads as a template swap.

## Side convention

Always record `character_left` and `character_right`. A front-facing character's anatomical right
usually appears on image-left, but that relation changes with viewpoint. State an invariant such as
`blue cover remains on character_right ear` and repeat it in generation prompts.

## Reference roles

- `identity`: face, proportions, hair, ears, tail, permanent accessories.
- `uniform` or `race_outfit`: garment construction and palette.
- `turnaround`: authoritative side/back construction.
- `pose`: action only; do not copy identity.
- `style`: rendering language only.

If there is no side/back reference, mark those views as inferred. Never present inferred garment or
tail construction as strict reproduction.

## Outfit variants

Use separate VisualSpec files for materially different outfits while keeping permanent identity
fields and invariants identical. This makes outfit drift visible in diffs and lets each outfit have
its own approved four-direction anchor.
