# ChibiWeaver 2.1 · 角色制作

本目录维护同作者 chibi_weaver 的学园版本。使用 Python 3.12 和 uv，在本目录运行。

```sh
uv sync --locked
uv run pytest
uv run chibiweaver audit-stage
uv run chibiweaver preview ../../content/characters/special-week-uniform ../../content/characters/special-week-race-outfit -o output/special-week.gif
uv run chibiweaver look identities/special-week.yaml --outfit uniform -o output/work/visual.yaml
uv run chibiweaver motion-spec run -o output/work/run.yaml
```

[制作技能](skills/chibi-sprite/SKILL.md)涵盖建档、换装、新动作、返修、验收和安装。人物档案放在 [identities](identities)，草稿和预览放在本地 `output/`。学园基础角色包位于 [content/characters](../../content/characters)，扩展动作规格由[游戏与工具共用](../../src/art/motions.json)。

[安装说明](skills/chibi-sprite/references/stage.md)包含双服装预检、房间日程和单动作安装。命令默认预检，加 `--apply` 才写入。通用输出见[运行时](docs/runtime.md)。

## 重建在校生的动作

29 位学生各有制服和决胜服，每套包含 13 个动作。四向跑步每个方向 4 帧，另外 12 个动作各有 2 帧正面图。两个脚本只读取项目内已有的基础图集，在本机制作和检查候选图。

| 角色 | 预检命令 | 预览位置 |
| --- | --- | --- |
| 无声铃鹿、特别周、东海帝皇 | `uv run python pilots.py` | `output/pilots/<包名>.gif` |
| 其余 26 位学生 | `uv run python roster.py` | `output/roster/<包名>.gif` |
| 单套示例 | `uv run python roster.py --slug rice-shower --outfit race-outfit` | `output/roster/rice-shower-race-outfit.gif` |

[poses.yaml](poses.yaml) 按服装保存眼睛、嘴、耳尖、衣摆、靴子和尾巴的位置。遮住的眼睛标为 `null`，部分正面图的尾巴完全藏在身后，用 `peek` 标出同套侧面图的尾尖。更换基础图集后请重新定位，并逐帧复查跑步、眨眼、摆尾以及持物时的手部。

默认只写入本地预览目录。加 `--apply` 安装新动作，覆盖已安装的动作还需 `--replace`。批量覆盖会替换选中范围内的手工修图。只需修一个动作时请用 `install-motion`。基础图集保持独立。

本工具与示例属于非官方、非商业粉丝项目。示例角色和作品相关权利归原权利人所有，参见项目根目录声明。
