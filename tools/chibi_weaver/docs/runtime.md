# Actor Runtime v1

ChibiWeaver 的最小出演层只定义三个逻辑状态：

- `stand`：停止移动后的稳定站姿，四方向各至少一帧，必须存在；
- `walk`：角色发生位移时播放，缺少素材时显式回退到 `stand`；
- `idle`：停止一段时间后播放，缺少素材时显式回退到 `stand`。

运行时状态和世界行为彼此独立。WASD、指针或寻路 决定角色坐标，Actor Runtime
只根据“是否移动”和朝向选择动画，不让动画帧自身产生世界位移。

一个 ActorBundle 包含：

```text
actor/
├── actor.json
├── atlas.png
└── atlas.json
```

生成命令：

```bash
uv run chibiweaver bundle output/character/frames \
  --actor-id character_id \
  --display-name "Character Name" \
  --outfit-id uniform \
  -o output/character/runtime
```

帧目录可以逐步完善：

```text
frames/
├── stand/{down,left,right,up}/000.png
├── walk/{down,left,right,up}/000.png ...
└── idle/{down,left,right,up}/000.png ...
```

旧版四方向 Anchor 存在 `idle/<direction>/000.png` 时，打包器会将它作为 `stand`，
同时为尚未完成的 `walk` 和动态 `idle` 写入显式回退。加入真实动画帧后重新执行
`bundle` 即可，无需修改前端代码。

## 学园游戏资源

学园游戏通过 Canvas 2D 绘制 5 列 4 行的角色图集。开发时读取 `content/characters/<包名>/atlas.png`，构建时会按文件内容命名。请在原目录更新素材，保留两份 JSON 供工具和测试使用。游戏内的 idle、walk 每个方向各两帧，stand 每方向一帧。角色预览取左上角的 idle/down/000，帧大小为 64×64，脚底锚点为 (32, 61)。仅含静止帧的通用导出物可以用于检查，请在补齐全部动作后再放入游戏。

学园另有独立的可选动作层。每个动作对应 `src/art/motions/<包名>/<动作名>.png`，列顺序、行数和播放速率读取 `src/art/motions.json`。这层与 actor.json 分开更新。基础包和选装包分别按[安装说明](../skills/chibi-sprite/references/stage.md)验收。学生名册、床位和日程分别位于 `src/game/students.json` 和 `src/game/campus-life.json`。
