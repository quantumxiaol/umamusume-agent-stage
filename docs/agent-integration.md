# 特雷森学园与 umamusume-agent 的接入方案

建议复用现有 **Stage API v1**。浏览器负责走路、碰撞、作息、时间、奖励和存档。Hugging Face 上的导演在一次交谈或剧情节点里提出动作和对白。先让一名训练员和一位学生在同一张地图上完成一个回合。

## 已核对的接口

本地对照 `umamusume-agent` 的 `6cce062`。向[部署中的 Space](https://huggingface.co/spaces/quantumxiaol/umamusume-agent) 只读查询了两项能力，均返回 HTTP 200。匿名查询第一项返回 401。以下是本次观测值，客户端上线时应重新协商。

| 接口 | 实测或源码约定 |
| --- | --- |
| [GET /capabilities](https://quantumxiaol-umamusume-agent.hf.space/capabilities) | 实测 `stage_api=1`、`browser_owner_token=1`、`director_max_participants=4` |
| [GET /stage/capabilities](https://quantumxiaol-umamusume-agent.hf.space/stage/capabilities) | 实测 `agent_stage_api.v1`、`live_stage.v1`、`agent_stage_turn.v1`，导演动作上限 4 |
| `POST /stage/sessions` | 源码定义。传 `character_names`、`custom_scene` 或场景模板。返回会话、所属用户和参与者 |
| `POST /stage/turn` | 源码定义。传 `session_id`、`user_uuid`、`events`、`actor_bindings`、`live_stage`。返回 `turn_index`、`events`、`stage_actions` 和 `scene_state` |

线上声明的动作包括 `actor.move_to`、`actor.approach`、`actor.travel_to_scene`、`actor.follow`、`actor.stop_follow`、`actor.face`、`actor.face_actor`、`actor.stop` 和 `dialogue.say`。服务在导演动作后追加对白。若有四个动作加一句话，要保留第五条对白。只播放一次，避免从 events 和 stage_actions 重复显示。

## 本仓库已做的离线验证

[适配器](../src/agent/stage.ts) 从真实 Campus 对象生成开场请求与单人回合。它没有网络请求，游戏入口未启用 AI。首个例子选训练员在大厅与无声铃鹿谈话。

1. 用中文名创建会话。读取服务端返回的 `participants[].actor.actor_id`，通过角色绑定对应到游戏中的 `silence-suzuka`。29 位学生的中文名已和本地角色卡核对。保持两边的 ID 独立。
2. 把当前区域、人物、设施锚点和出口打包为 `live_stage.v1`。当前只有一名 player 和一名 agent，其他学生继续由脚本控制。通过 `scene_event` 补充日期、时钟、同伴经历，随后提交玩家对白。物品栏、完整存档和密钥都不进入场景。
3. 在冻结的回合内预览 `dialogue.say`、`actor.face` 和 `actor.move_to`。例如图书馆桌座对应 `read_19_28`，浏览器根据当前碰撞网格算出可走近的路径。忽略未授权角色、未知锚点、其它会话、区域或回合的动作。预览不会写回游戏。

普通 `pnpm test` 使用固定响应。若同级目录里有装好依赖的 Agent，可在本仓库运行跨项目测试。

```sh
TRACEN_AGENT_PYTHON=../umamusume-agent/.venv/bin/python pnpm test tests/stage.test.ts
```

[测试](../tests/stage.test.ts) 会运行 [Python 校验脚本](../tools/check_stage_contract.py)。脚本使用后端真实的 Pydantic 模型和 StageSceneService 做绑定校验与对白组装，替换掉会调用模型的导演。线上未创建会话、未发送对白。真实生成质量、耗时与运行时动作执行还需联调。

## 建议在 umamusume-agent 先改什么

| 顺序 | 位置 | 改动与验证 |
| --- | --- | --- |
| 1 | `stage/models.py`、`director/service.py`、`stage/context.py` | 让创建会话支持可选的玩家角色。保留逻辑 ID `player`，由服务端角色卡提供身份、称呼和角色类型。同步调整单角色提示词和导演上下文中写死的训练员称呼。验证特别周和训练员会得到不同称呼，玩家不会同时作为 NPC 出现 |
| 2 | `server/stage_routes.py`、`stage/service.py` | 在能力接口声明增量功能。增加 `client_turn_id` 和 `world_revision` 并原样回传，按用户、会话和回合去重。增加 `allowed_actions`，仅生成客户端支持的动作。保留一次完整 JSON 回合的返回形式 |
| 3 | `stage/models.py`、`stage/context.py` | 给动作加 ID，下一轮允许传入执行回执，如已抵达、路障、被课表打断。角色只有在收到成功回执后，才能把提议当成已发生的事。加一条测试覆盖玩家在等待时已离开大厅 |
| 4 | `server/stage_routes.py`、`server/sessions.py` | Stage 会话放在独立的内存集合，当前没有 Stage 专用恢复路由。失效后先重建短会话，仅恢复必要的已确认剧情和伙伴记忆。复用导演恢复逻辑时要验证会话归属和角色绑定 |

初次联调时先限制同屏一名同学。玩家主动开始交谈后暂停本地时钟，为目标角色临时保留控制权。回复必须按纯文本渲染。移动结束、取消、断线或读档时恢复日程。后续的合练邀请、野餐邀约可作为新提议类型，沿用本地活动的时间、体力和奖励校验。禁止模型直接发放金币、写好感或改存档。

## 传输与部署

- 先采用 HTTPS + JSON，一次交谈一个回合。收到 401 回到本地互动，429 遵守 Retry-After，超时后用脚本对白继续。在服务支持去重前，避免自动重放已经发出的生成请求。[HF 的免费实例可能休眠](https://huggingface.co/docs/hub/spaces-overview)，网络等待期间要允许退出对话。
- 当前 Space 要求服务访问密钥。建议经受限的同源网关转发指定的 Stage 路由，服务端保存 `X-API-Key`，限制来源、身份、频率和请求体大小。浏览器侧的 `X-User-Token` 是独立的用户归属凭据，沿用 Agent 的匿名身份逻辑，回合使用会话返回的 `user_uuid`。密钥不要进入 Pages、存档或 [Vite 客户端变量](https://vite.dev/guide/env-and-mode)。
- 若增加流式接口，可用 POST + SSE 分段显示对白，收到已确认的最终事件再执行动作。需要标准前端事件时可评估 [AG-UI](https://docs.ag-ui.com/introduction)。[MCP](https://modelcontextprotocol.io/docs/learn/architecture) 适合给导演提供工具和资料，[A2A](https://a2a-protocol.org/latest/topics/what-is-a2a/) 适合独立 Agent 服务协作。这三个协议都可以留到相应需求出现时再引入。
