---
name: chibi-sprite
description: 制作、换装、修复、预览和验收 Q 版角色与像素行走图。用户提到 ChibiWeaver、四方向角色、sprite sheet、角色辨识度、耳饰左右、缺帧抖动、动作包、Phaser 图集或向 Tracen Stage 加入学生时使用。也支持通用 ActorBundle 和 Minecraft 像素画导出。
---

# Chibi Sprite

在仓库的 `tools/chibi_weaver` 目录运行命令。首次使用执行 `uv sync --locked`。中间产物保存到 `output/<任务>/`。先查 `identities/`、`../../content/characters/` 和 `../../src/art/motions/`。分清需保留的原始图集、用户给的参考图、待编辑的工作副本。

## 学园角色先用个人原稿

制作秋川理事长、骏川手纲时，先看[教职员工作装](../../docs/staff-art.md)。从 `drawings/staff/` 下的单行原稿执行 `uv run python staff.py` 预检。教职员使用独立名单和一套基础包，跳过学生登记流程。男、女训练员是同一玩家的两套外观，用 `uv run python staff.py --trainers` 单独预检，保留经典 T。

新增、重画或批量制作学园学生时，先读[个人原稿流程](references/cast.md)。已有 `drawings/<slug>.png` 时，先执行 `uv run chibiweaver cast build --slug <slug> --preview` 看当前效果。原有 29 位学生的动作定位见[学园接入](references/stage.md#复用在校生的动作定位)。

采用 `cast plan`、`cast proof`、`cast ingest`、`cast build` 的顺序。先看原立绘和早期角色的画风，再画有个人辨识度的正面。首张制服稿通过同尺寸和剪影对照后再制作其余九张图。不要复用同一身体、眼睛和手势再靠换色区分学生。服装变化要保留同一人的姿势和性格。双手放下的单独姿势用于持物、入睡和行走。

## 选择任务

| 模式 | 操作 |
| --- | --- |
| new-character | 学园学生使用[个人原稿流程](references/cast.md)。通用角色按[身份档案](references/visual-spec.md)建立人物档案，再完成四向站姿、待机和行走。 |
| new-outfit | 用 `look --replacement` 保留身体特征，重建服饰轮廓和遮挡。与原装并排复核。第三套服装可独立导出，游戏目前只有两个学生服装槽。 |
| new-motion | 用 `motion-spec` 取得动作规格。按[制图流程](references/generation.md)制作完整循环。动作独立交付，保留原基础包。 |
| repair | 按[验收流程](references/quality-gates.md)定位错误的包、方向及帧。用 `unpack` 解到空目录，仅修问题帧或受影响的整条动作。复查相邻帧和未改动帧。 |
| audit | 直接运行 `uv run chibiweaver audit-stage`，按需追加 `--slug special-week`。出具报告和动画预览，保留原资源。 |
| install-stage | 读[安装流程](references/stage.md)。先预检改动清单，确认任务包含落库时才应用，最后复查游戏。 |

## 制作和交付

1. 逐张查看参考，记录身份、服装、姿势或画风用途。标明推断的背面细节。左右均以角色自身为准，有非对称细节时为两侧分别制图。
2. 学园多人图以 `cast.json` 固定每格人物，换装和转向保持顺序。通用单人动作图以 MotionSpec 固定每列朝向、每行时间点。运行时负责坐标位移。
3. 按[制图流程](references/generation.md)处理图像，按[验收流程](references/quality-gates.md)检查最终导出。检查放大与游戏尺寸下的动图、人物特征和道具层次。数值通过后仍需目检。
4. 说明使用的参考、手工推断、通过与待复核项目、输出路径和是否写入 Stage。未经要求不发布、不提交工作目录内的中间文件。
5. 学园外的通用导出可用 `pack`、`bundle` 和其他渲染规格，参阅[通用运行时](../../docs/runtime.md)。仅在用户要 Minecraft 资源时读 [Minecraft](references/minecraft.md)。
