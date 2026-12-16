# Generation protocol

## Anchor pass

Generate one horizontal four-cell sheet ordered `down, left, right, up` on a flat chroma-key
background. Provide the original high-quality identity and outfit references. Ask for one neutral,
full-body, in-place character per cell with shared proportions and foot baseline.

Treat this as a redraw from references, not an edit of either reference image. Preserve design but
replace its pose and rendering language. Attach references with explicit roles.

Use the built-in image generation tool by default. For pixel sources, a hard flat chroma key is
preferred because `ingest-sheet` removes only border-connected key color and then forces binary
alpha. Do not request shadows, a floor, cell dividers, labels, or transparent effects.

## Review order

Review the unprocessed source first:

1. same head/body ratio and face across cells;
2. correct anatomical side for every asymmetric detail;
3. hair, ears, tail, and outfit silhouettes;
4. readable signature colors/details;
5. exact number and order of cells;
6. no cropping, extra limbs, props, labels, or cell borders.

Then ingest and inspect at 2x or 3x nearest-neighbor zoom. Palette reduction cannot repair a wrong
silhouette or swapped accessory.

## Animation pass

Use the approved four-direction anchor as the primary identity reference. Generate one complete
strip for each motion, not one request per frame. Keep feet anchored and animation in-place.

Recommended first pass:

- `idle`: four frames per direction;
- `walk`: six frames per direction;
- `blink`: two-frame eye overlay;
- `talk`: three mouth overlays;
- `ear_twitch`: three or four ear overlays;
- `tail_sway`: three or four tail overlays;
- `happy`, `shy`, `angry`, `surprised`: sparse overlays or short holds.

Regenerate only the smallest failing strip. Repeat all identity invariants on every correction.
