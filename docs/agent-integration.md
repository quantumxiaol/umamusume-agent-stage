# 特雷森学园与 umamusume-agent 的接入方案

游戏与本地 `umamusume-agent` 已通过 **Stage API v1** 离线联调。浏览器负责走路、碰撞、作息、时间、奖励和存档。导演负责在交谈或剧情节点提出动作和对白。训练员、学生两种玩家身份都已验证。游戏入口仍按本地日程运行，尚未启用在线对话。

## 已核对的接口

扩展前的基线为 `umamusume-agent` 的 `6cce062`。此前向[部署中的 Space](https://huggingface.co/spaces/quantumxiaol/umamusume-agent) 只读查询了两项能力，均返回 HTTP 200。匿名查询第一项返回 401。下表是当时的观测值。新增能力只在本地验证过，客户端连接时应重新协商。

| 接口 | 实测或源码约定 |
| --- | --- |
| [GET /capabilities](https://quantumxiaol-umamusume-agent.hf.space/capabilities) | 实测 `stage_api=1`、`browser_owner_token=1`、`director_max_participants=4` |
| [GET /stage/capabilities](https://quantumxiaol-umamusume-agent.hf.space/stage/capabilities) | 实测 `agent_stage_api.v1`、`live_stage.v1`、`agent_stage_turn.v1`，导演动作上限 4 |
| `POST /stage/sessions` | 源码定义。传 `character_names`、`custom_scene` 或场景模板。返回会话、所属用户和参与者 |
| `POST /stage/turn` | 源码定义。传 `session_id`、`user_uuid`、`events`、`actor_bindings`、`live_stage`。返回 `turn_index`、`events`、`stage_actions` 和 `scene_state` |

线上声明的动作包括 `actor.move_to`、`actor.approach`、`actor.travel_to_scene`、`actor.follow`、`actor.stop_follow`、`actor.face`、`actor.face_actor`、`actor.stop` 和 `dialogue.say`。服务在导演动作后追加对白。若有四个动作加一句话，要保留第五条对白。只播放一次，避免从 events 和 stage_actions 重复显示。

## 本仓库已做的离线验证

[适配器](../src/agent/stage.ts) 从真实 Campus 对象生成开场请求与单人回合。测试使用训练员或特别周在大厅与无声铃鹿谈话。

1. 用中文名创建会话。服务端逻辑 ID 为 `player` 的参与者可能也是学生。校验玩家身份后，将另一位学生的 `participants[].actor.actor_id` 绑定到游戏中的 `silence-suzuka`。29 位学生的中文名已和本地角色卡核对。保持两边的 ID 独立。
2. 把当前区域、人物、设施锚点和出口打包为 `live_stage.v1`。当前只有一名 player 和一名 agent，其他学生继续由脚本控制。通过 `scene_event` 补充日期、时钟、同伴经历，随后提交玩家对白。物品栏、完整存档和密钥都不进入场景。
3. 在冻结的回合内预览 `dialogue.say`、`actor.face` 和 `actor.move_to`。例如图书馆桌座对应 `read_19_28`，浏览器根据当前碰撞网格算出可走近的路径。忽略未授权角色、未知锚点、其它会话、区域或回合的动作。预览不会写回游戏。

普通 `pnpm test` 使用固定响应。若同级目录里有装好依赖的 Agent，可在本仓库运行跨项目测试。

```sh
TRACEN_AGENT_PYTHON=../umamusume-agent/.venv/bin/python pnpm test tests/stage.test.ts
```

[测试](../tests/stage.test.ts) 会运行 [Python 校验脚本](../tools/check_stage_contract.py)。脚本用内存中的 HTTP 客户端访问真实 FastAPI 路由，加载本地角色卡，执行身份和绑定校验、导演计划解析与对白组装。模型输出采用固定样例，历史写进临时目录。重试学生回合时要拿到完全相同的结果，且模型调用次数保持不变。第二轮会上报“桌座已满”，检查角色能看到受阻原因，待确认列表随之清空。

## 本地 Stage 扩展

跨仓库测试对应 `umamusume-agent` 提交 `10103df`。完整请求示例见该仓库的 `docs/stage_api.md`。普通角色扮演接口继续使用原来的提示词和历史目录。

| 环节 | 接入方式 |
| --- | --- |
| 能力协商 | 将 `GET /stage/capabilities` 的响应交给 `supportsGameTurns`。旧服务只走训练员路径，学生保留本地交互 |
| 学生身份 | 把能力对象传给 `sessionRequest`，按需添加 `player_character_name`。服务端从角色卡解析玩家，阻止重复出演 |
| 可靠回合 | 给 `turnRequest` 传唯一 `client_turn_id` 和本地 `world_revision`。限定 `allowed_actions`。同一请求可在活动会话的重放窗口内重试，冲突返回 409 |
| 动作回执 | `previewTurn` 需要当前游戏版本。换人、换区或版本不符时丢弃旧提议。预览保留动作 ID。执行后由游戏在下一轮通过 `action_results` 报告完成、受阻、中断或失败 |
| 断线恢复 | 用 `GET /stage/sessions/{session_id}` 对账。会话过期且服务支持恢复时，用 `recoveryRequest` 构造 `POST /stage/sessions/recover` 请求，只带已确认的短前情。重新绑定角色，丢弃旧动作 |

接下来需要把预览接到游戏内的一对一互动。玩家主动开始交谈后暂停本地时钟，为目标角色临时保留控制权。回复按纯文本渲染。移动结束、取消、断线或读档时恢复日程。切图、切换角色、读档时推进游戏版本。合练、野餐等邀约继续由本地校验时间、体力和奖励。模型不能直接发放金币、写好感或改存档。

## 传输与部署

- 先采用 HTTPS + JSON，一次交谈一个回合。收到 401 回到本地互动，429 遵守 Retry-After，超时后用脚本对白继续。在服务支持去重前，避免自动重放已经发出的生成请求。[HF 的免费实例可能休眠](https://huggingface.co/docs/hub/spaces-overview)，网络等待期间要允许退出对话。
- 当前 Space 要求服务访问密钥。建议经受限的同源网关转发指定的 Stage 路由，服务端保存 `X-API-Key`，限制来源、身份、频率和请求体大小。浏览器侧的 `X-User-Token` 是独立的用户归属凭据，沿用 Agent 的匿名身份逻辑，回合使用会话返回的 `user_uuid`。密钥不要进入 Pages、存档或 [Vite 客户端变量](https://vite.dev/guide/env-and-mode)。
- 若增加流式接口，可用 POST + SSE 分段显示对白，收到已确认的最终事件再执行动作。需要标准前端事件时可评估 [AG-UI](https://docs.ag-ui.com/introduction)。[MCP](https://modelcontextprotocol.io/docs/learn/architecture) 适合给导演提供工具和资料，[A2A](https://a2a-protocol.org/latest/topics/what-is-a2a/) 适合独立 Agent 服务协作。这三个协议都可以留到相应需求出现时再引入。
