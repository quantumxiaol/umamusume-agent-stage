# Quality gates

Accept a frame set only when all automatic and visual checks pass.

## Automatic

- exact logical dimensions from RenderProfile;
- transparent background;
- only alpha 0 or 255 for pixel profiles;
- palette does not exceed the profile limit;
- no nontransparent pixel touches a canvas edge;
- bottom anchor drift is at most one logical pixel;
- horizontal center drift is at most two logical pixels;
- every expected frame exists and is non-empty.

Run `uv run chibiweaver qa <frames> --profile <profile> -o <report>`.

## Visual identity

- all directions read as one character rather than palette-swapped template bodies;
- hair length, front locks, ears, ear accessories, tail, and outfit silhouettes persist;
- character-side asymmetric details do not swap;
- tail is distinct from hair and connects from the lower back;
- eye, hair, skin, outfit, legwear, and shoe colors remain recognizable;
- at least one or two signature details survive at 1x logical size;
- side/back elements marked as inferred are internally plausible and consistent.

## Animation

- motion is in-place and feet do not skate;
- volume and height do not pulse between frames;
- ears, hair, tail, and accessories follow motion without changing design;
- the last-to-first transition has no visible jump;
- the engine preview uses nearest-neighbor integer scaling for pixel profiles.
