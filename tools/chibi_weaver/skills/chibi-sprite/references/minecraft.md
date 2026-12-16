# Minecraft export

`uv run chibiweaver minecraft <frame.png> -o <directory>` maps every opaque pixel to the nearest
stable concrete or terracotta color. It writes:

- `sprite.nbt`: compressed Java Edition structure with a one-block-deep vertical mural;
- `sprite.mcfunction`: relative-coordinate `setblock` fallback;
- `materials.json`: exact block counts, dimensions, orientation, and file names;
- `preview.png`: the mapped block palette before building.

Transparent pixels become air by omission. Image-left maps to structure `+X`; image-bottom maps to
structure `Y=0`; the mural occupies `Z=0` and faces positive Z.

For a datapack on Java 1.21 or later, copy the NBT file to
`<world>/datapacks/<pack>/data/<namespace>/structure/<name>.nbt`, reload, then run
`/place template <namespace>:<name> <x> <y> <z>`. The datapack must also contain a `pack.mcmeta`
compatible with the exact game version.

For a direct per-world install, the path depends on the game version:

- Java 1.21.x: `<world>/generated/<namespace>/structures/<name>.nbt`;
- Java 26.1 and later: `<world>/generated/<namespace>/structure/<name>.nbt`.

Restart the world after a direct copy, then use the same `/place template` command. Test large
structures in a copy of the world. A 64x64 sprite can contain thousands of blocks and the
mcfunction places them in one tick; split or throttle it before use on a production server.

This export is a flat pixel mural, not inferred 3D sculpture. A true 3D character requires an
explicit voxel design or several reviewed orthographic views and should be a separate pipeline.
