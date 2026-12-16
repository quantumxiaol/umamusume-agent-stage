---
name: chibi-sprite
description: Create identity-consistent Q-version and pixel-art characters from design references, then normalize, validate, animate, pack, or export them for Phaser and Minecraft. Use when Codex needs to inspect character art, author a VisualSpec, generate four-direction chibi anchors or sprite strips, preserve asymmetric ears/accessories/hair/tails/outfits, build 48x64 or 64x64 sprites, make GIF/atlas outputs, or turn pixel art into a Minecraft Java structure.
---

# Chibi Sprite

## Tracen Campus workspace

Run the Python commands below from `tools/chibi_weaver` after `uv sync --locked`.
Use `output/` for work in progress. The game already contains complete, reusable
character bundles in `../../content/characters`. Check that directory before making art.
For existing characters preserve the source pixels, anatomical sides and frame names.
For a new student, register the slug and the Chinese display name in
`../../src/game/students.json`. Supply `<slug>-uniform` and `<slug>-race-outfit` bundles.
Each directory contains `actor.json`, `atlas.json` and `atlas.png`. The campus uses
64×64 frames anchored at (32,61), in a five-column atlas. Supply four stand frames
and two frames per direction for both walk and idle. Keep `idle/down/000` in cell (0,0)
for the portrait. Validate both outfits with `uv run pytest`, then run `pnpm check`
at the workspace root and preview the result with the in-game C menu.

Separate visual inference from deterministic production. Use image generation to redraw the
character; use `uv run chibiweaver` for every measurable property of the deliverable.

## Workflow

1. Inspect every reference image. Classify its role as identity, outfit, pose, or style. Treat
   `character_left` and `character_right` as anatomical sides, never image sides.
2. Create or update a VisualSpec. Preserve at least hair silhouette, ears and ear accessories,
   tail, outfit silhouette, main palette, eye color, and one or two signature details. Read
   [references/visual-spec.md](references/visual-spec.md) when authoring a spec.
3. Validate the VisualSpec, MotionSpec, and RenderProfile before generation:

   ```bash
   uv run chibiweaver validate-spec <visual.yaml> --motion <motion.yaml> --profile <profile.yaml>
   ```

4. Build a labeled reference canvas if several images must travel together, then create the
   deterministic prompt:

   ```bash
   uv run chibiweaver reference-canvas <images...> -o <reference-canvas.png>
   uv run chibiweaver make-prompt --visual <visual.yaml> --motion <motion.yaml> \
     --profile <profile.yaml> -o <prompt.txt>
   ```

5. Read [references/generation.md](references/generation.md), then use the built-in image
   generation tool with the original references and prompt. Generate the four-direction neutral
   anchor first. Check the anchor against the supplied references before animating.
6. Ingest the flat chroma-key source sheet. Explicitly state its grid and direction order:

   ```bash
   uv run chibiweaver ingest-sheet <sheet.png> --profile <profile.yaml> \
     --columns 4 --rows 1 --directions down,left,right,up --motion stand -o <frames-dir>
   ```

7. Inspect the normalized frames at nearest-neighbor integer zoom. Correct design mistakes in the
   generated source, not in palette or alignment code. Read
   [references/quality-gates.md](references/quality-gates.md) before accepting an anchor.
8. After checking the anchor, generate one complete strip per body-changing motion. Derive blink,
   talk, ear-twitch, tail-sway, and emote overlays from approved frames where practical.
9. Pack runtime assets only after QA passes:

   ```bash
   uv run chibiweaver qa <frames-dir> --profile <profile.yaml> -o <qa-report.json>
   uv run chibiweaver pack <frames-dir> -o <build-dir> --fps 8
   ```

   For the smallest playable actor contract, export an ActorBundle:

   ```bash
   uv run chibiweaver bundle <frames-dir> --actor-id <actor-id> -o <actor-dir>
   ```

   The general exporter can record a fallback for missing animations. Only install complete
   20-frame bundles in the campus game.

10. For a Minecraft mural/structure, read
    [references/minecraft.md](references/minecraft.md), then run:

    ```bash
    uv run chibiweaver minecraft <approved-frame.png> -o <minecraft-dir>
    ```

## Guardrails

- Keep Q-version proportion and pixel rendering as separate decisions. Never call a shrunken HD
  illustration finished pixel art.
- Never generate animation frames independently. Lock an approved anchor and generate a complete
  strip so proportions and palette share one context.
- Never mirror an asymmetric character to manufacture the opposite direction.
- Keep animation in-place with a bottom-center foot anchor. Let the engine move world position.
- Call the one-frame four-direction neutral anchor `stand`; reserve `idle` for an actual loop.
- Default to 64x64 for identity-rich characters. Use 48x64 only after confirming signature
  accessories, eyes, skirt/legwear, and shoes remain legible.
- Do not start with run, dance, combat, sitting, and sleep. Prove `idle`, `walk`, `blink`, `talk`,
  `ear_twitch`, and `tail_sway` first.
