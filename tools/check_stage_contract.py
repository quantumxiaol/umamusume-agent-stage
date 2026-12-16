"""Offline test run by tests/stage.test.ts with umamusume-agent's own Python environment."""
import asyncio
import json
import sys
from types import SimpleNamespace

from umamusume_agent.dialogue.models import ActorRef
from umamusume_agent.director.models import SceneEvent
from umamusume_agent.stage.models import (
    CreateStageSessionRequest, StageTurnRequest, StageMoveAction,
)
from umamusume_agent.stage.service import StageSceneService


async def check():
    pair = json.load(sys.stdin)
    create = CreateStageSessionRequest.model_validate(pair["create"])
    turn = StageTurnRequest.model_validate(pair["turn"])
    assert create.custom_scene.initial_state.location
    binding, = turn.actor_bindings
    actor = ActorRef(actor_id=binding.agent_actor_id, actor_type="umamusume",
                     display_name=create.character_names[0])
    session = SimpleNamespace(
        characters={actor.actor_id: actor}, character_actor_ids=[actor.actor_id],
        player=ActorRef(actor_id="player", actor_type="trainer", display_name="训练员"),
    )

    class OfflineDirector:
        async def execute_single_character_stage_turn(self, session, input_events, **options):
            stage = options["stage_context"]
            target = next(a for a in stage["anchors"] if "read" in a["tags"])
            return [SceneEvent(event_type="character_reply", actor=actor, dialogue="一起看书吧。")], [
                StageMoveAction(type="actor.move_to", actor_id=binding.stage_actor_id, anchor_id=target["id"])
            ]

    result = await StageSceneService(OfflineDirector()).execute_turn(
        session, turn.events, live_stage=turn.live_stage, actor_bindings=turn.actor_bindings,
    )
    print(json.dumps([a.model_dump(mode="json",exclude_none=True) for a in result.actions]))


if __name__ == "__main__":
    asyncio.run(check())
