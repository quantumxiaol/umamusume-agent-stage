"""Offline integration test for tests/stage.test.ts. Uses the Agent's Python environment."""

import asyncio
import json
import logging
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx

os.environ["UMAMUSUME_SKIP_ENV_FILES"] = "1"

from umamusume_agent.config import config
from umamusume_agent.server.app import create_app
from umamusume_agent.server.services import build_services


def completion(payload):
    message = SimpleNamespace(content=json.dumps(payload, ensure_ascii=False))
    return SimpleNamespace(choices=[SimpleNamespace(message=message, finish_reason="stop")])


async def check(pair, root):
    # Keep real cards, ownership checks, prompts, parsing and HTTP routes. No socket,
    # model key, real browser credential or persistent history is used.
    settings = SimpleNamespace(**{key: getattr(config, key) for key in dir(config) if key.isupper()})
    settings.API_ACCESS_KEY = ""
    settings.API_RATE_LIMIT_ENABLED = False
    settings.ENABLE_TTS = False
    settings.LLM_JSON_ENABLED = True
    settings.LLM_JSON_OUTPUT_MODE = "auto"
    settings.DIRECTOR_COMPACTION_ENABLED = False
    settings.OUTPUTS_DIRECTORY = str(root / "outputs")
    settings.DIALOGUE_HISTORY_DIRECTORY = str(root / "dialogue")
    settings.DIRECTOR_HISTORY_DIRECTORY = str(root / "director")
    if letter := pair.get("letter"):
        generate = AsyncMock(return_value=completion({"action": "走向操场", "dialogue": "收到你的来信了。"}))
        llm = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=generate)))
        services = build_services(settings=settings, llm_client=llm, tts_client=object())
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=create_app(services=services)),
            base_url="http://testserver", headers={"X-User-Token": "11" * 32},
        ) as client:
            response = (await client.post("/stage/letter", json=letter)).raise_for_status().json()
            assert response == {"text": "收到你的来信了。"}
            assert not services.stage_sessions and generate.await_count == 1
            return response
    request = pair["turn"]
    binding, = request["actor_bindings"]
    invite = "activity.invite" in request.get("allowed_actions", [])
    if pair.get("revisit"):
        action = {"type": "actor.face", "actor_id": binding["stage_actor_id"], "facing": "left"}
        line = "我看看。"
    elif pair.get("company"):
        action = {"type": "actor.follow", "actor_id": binding["stage_actor_id"],
                  "target_actor_id": request["live_stage"]["actors"][0]["actor_id"], "distance_tiles": 2}
        line = "嗯，我跟着你走。"
    elif invite:
        action = {"type": "activity.invite", "actor_id": binding["stage_actor_id"], "kind": pair.get("kind", "shopping")}
        line = pair.get("line", "今天下午四点在晴见花铺见，一起逛街吧？")
    else:
        tag = pair.get("anchor", "read")
        anchor = next(a for a in request["live_stage"]["anchors"] if tag in a["tags"])
        action = {"type": "actor.move_to", "actor_id": binding["stage_actor_id"], "anchor_id": anchor["id"]}
        line = pair.get("line", "一起看书吧。")
    generate = AsyncMock(side_effect=[
        completion({"action": "无", "dialogue": line}),
        completion({"stage_actions": [action]}),
        completion({"action": "无", "dialogue": "好，我们就在这里吧。"}),
        completion({"stage_actions": []}),
        completion({"action": "无", "dialogue": "这里是二楼走廊。"}),
        completion({"stage_actions": []}),
    ])
    llm = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=generate)))
    services = build_services(settings=settings, llm_client=llm, tts_client=object())
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(services=services)),
        base_url="http://testserver", headers={"X-User-Token": "11" * 32},
    ) as client:
        caps = (await client.get("/stage/capabilities")).raise_for_status().json()
        session = (await client.post("/stage/sessions", json=pair["create"])).raise_for_status().json()
        # Replace the TS fixture's two server-assigned fields, leaving the binding intact.
        request.update(session_id=session["session_id"], user_uuid=session["user_uuid"])
        result = (await client.post("/stage/turn", json=request)).raise_for_status().json()
        if "client_turn_id" in request:
            replay = (await client.post("/stage/turn", json=request)).raise_for_status().json()
            assert replay == result
        assert generate.await_count == 2
        if lunch := pair.get("lunch"):
            prompt = generate.await_args_list[0].kwargs["messages"][-1]["content"]
            assert lunch in prompt and "饱腹" in prompt and "12:15" in prompt
        if follow_up := pair.get("followUp"):
            follow_up.update(session_id=session["session_id"], user_uuid=session["user_uuid"])
            receipt, = follow_up["action_results"]
            receipt["action_id"] = result["stage_actions"][0]["action_id"]
            reply = (await client.post("/stage/turn", json=follow_up)).raise_for_status().json()
            assert reply["turn_index"] == 2
            expected = pair.get("expected") or ("玩家已接受邀约" if invite else receipt["reason"])
            assert expected in reply["events"][0]["content"]
            assert expected in generate.await_args_list[2].kwargs["messages"][-1]["content"]
            state = (await client.get("/stage/sessions/" + session["session_id"])).raise_for_status()
            assert state.json()["pending_actions"] == []
            if revisit := pair.get("revisit"):
                revisit.update(session_id=session["session_id"], user_uuid=session["user_uuid"])
                reply = (await client.post("/stage/turn", json=revisit)).raise_for_status().json()
                assert reply["turn_index"] == 3

                def packet(index):
                    return json.loads(generate.await_args_list[index].kwargs["messages"][-1]["content"])

                # The character receives just the receipt and new dialogue in
                # turn two. Only the server patches the director's live_stage.
                assert "主楼大厅" in packet(0)["new_visible_events"][0]["text"]
                assert "主楼大厅" not in str(packet(2)["new_visible_events"])
                assert "二楼走廊" in str(packet(4)["new_visible_events"])
                assert packet(1)["live_stage"]["scene_id"] == "main_lobby"
                assert "live_stage" not in packet(3)
                assert "actors_by_id" in packet(3)["live_stage_patch"]
                assert packet(5)["live_stage"]["scene_id"] == "corridor"
        return {"caps": caps, "session": session, "result": result}


if __name__ == "__main__":
    logging.disable(logging.INFO)
    with TemporaryDirectory() as tmp:
        print(json.dumps(asyncio.run(check(json.load(sys.stdin), Path(tmp)))))
