import json
from pathlib import Path

from PIL import Image

from chibi_weaver.runtime import ActorManifest, build_actor_manifest, export_actor_bundle


def atlas_payload(motion: str = "idle", frames_per_direction: int = 1) -> dict[str, object]:
    frames = {}
    index = 0
    for direction in ("down", "left", "right", "up"):
        for frame_index in range(frames_per_direction):
            frames[f"{motion}/{direction}/{frame_index:03d}"] = {
                "frame": {"x": index * 64, "y": 0, "w": 64, "h": 64}
            }
            index += 1
    return {"frames": frames}


def test_one_frame_idle_becomes_stand_with_explicit_fallbacks() -> None:
    manifest = build_actor_manifest(
        atlas_payload(),
        actor_id="Test Actor",
        display_name="测试角色",
        outfit_id="uniform",
    )
    assert manifest.actor_id == "test_actor"
    assert set(manifest.animations) == {"stand", "walk", "idle"}
    assert manifest.animations["stand"].directions
    assert manifest.animations["walk"].fallback == "stand"
    assert manifest.animations["idle"].fallback == "stand"


def test_multiframe_idle_is_preserved() -> None:
    manifest = build_actor_manifest(atlas_payload(frames_per_direction=3), actor_id="actor")
    assert len(manifest.animations["idle"].directions["down"]) == 3
    assert manifest.animations["idle"].fps == 2
    assert manifest.animations["idle"].fallback is None


def test_export_actor_bundle(tmp_path: Path) -> None:
    root = tmp_path / "frames"
    for direction in ("down", "left", "right", "up"):
        path = root / "stand" / direction / "000.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        Image.new("RGBA", (64, 64), (20, 40, 60, 255)).save(path)

    manifest = export_actor_bundle(root, tmp_path / "bundle", actor_id="actor")
    assert isinstance(manifest, ActorManifest)
    with Image.open(tmp_path / "bundle/atlas.png") as image:
        assert image.mode == "P"
        assert image.convert("RGBA").getpixel((0, 0)) == (20, 40, 60, 255)
    assert (tmp_path / "bundle/atlas.json").exists()
    loaded = json.loads((tmp_path / "bundle/actor.json").read_text())
    assert loaded["animations"]["walk"]["fallback"] == "stand"


def test_export_preserves_more_than_256_colours(tmp_path: Path) -> None:
    frames = tmp_path / "frames"
    original = Image.new("RGBA", (64, 64))
    original.putdata([(x * 4, y * 4, 31, 255) for y in range(64) for x in range(64)])
    for direction in ("down", "left", "right", "up"):
        path = frames / "stand" / direction / "000.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        original.save(path)
    export_actor_bundle(frames, tmp_path / "bundle", actor_id="actor")
    with Image.open(tmp_path / "bundle/atlas.png") as result:
        assert result.mode == "RGBA"
        assert result.crop((0, 0, 64, 64)).tobytes() == original.tobytes()


def test_campus_actor_bundles_are_loadable() -> None:
    project_root = Path(__file__).parents[1]
    bundle_roots = sorted((project_root.parents[1] / "content" / "characters").glob("*/actor.json"))
    assert bundle_roots
    for actor_path in bundle_roots:
        bundle_root = actor_path.parent
        manifest = ActorManifest.model_validate_json(actor_path.read_text(encoding="utf-8"))
        atlas = json.loads((bundle_root / manifest.atlas.data).read_text(encoding="utf-8"))
        image_path = (bundle_root / manifest.atlas.image).resolve()
        assert image_path.is_file()
        for animation in manifest.animations.values():
            for frames in animation.directions.values():
                assert set(frames).issubset(atlas["frames"])
