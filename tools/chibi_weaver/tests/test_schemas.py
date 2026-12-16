from pathlib import Path

import pytest
from pydantic import ValidationError

from chibi_weaver.schemas import MotionSpec, RenderProfile, VisualSpec, load_yaml_model

ROOT = Path(__file__).parents[1]


def test_example_specs_validate() -> None:
    visual = load_yaml_model(ROOT / "examples/admire_vega/visual.uniform.yaml", VisualSpec)
    motion = load_yaml_model(ROOT / "examples/motions/idle-4dir.yaml", MotionSpec)
    profile = load_yaml_model(ROOT / "profiles/pixel_64.yaml", RenderProfile)
    assert visual.character_id == "admire_vega_uniform"
    assert len(motion.directions) == 4
    assert profile.frame_width == 64


def test_pixel_profile_rejects_antialias() -> None:
    with pytest.raises(ValidationError):
        RenderProfile(
            profile_id="bad",
            mode="pixel",
            frame_width=64,
            frame_height=64,
            character_height=54,
            antialias=True,
            resampling="lanczos",
        )
