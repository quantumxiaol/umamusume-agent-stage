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

[136 位学生](../../docs/student-catalog.md)各有制服和决胜服，每套包含 13 个动作。四向跑步每个方向 4 帧，另外 12 个动作各有 2 帧正面图。可在本机生成和检查候选图。

| 角色 | 预检命令 | 预览位置 |
| --- | --- | --- |
| 无声铃鹿、特别周、东海帝皇 | `uv run python pilots.py` | `output/pilots/<包名>.gif` |
| 原有名单中另外 26 位 | `uv run python roster.py` | `output/roster/<包名>.gif` |
| 新增 107 位学生 | `uv run python assemble.py --preview` | `output/intake/clips/<包名>.gif` |
| 新增学生示例 | `uv run python assemble.py --slug oguri-cap --preview` | `output/intake/clips/oguri-cap-race-outfit.gif` |
| 单套示例 | `uv run python roster.py --slug rice-shower --outfit race-outfit` | `output/roster/rice-shower-race-outfit.gif` |

[poses.yaml](poses.yaml) 按服装保存眼睛、嘴、耳尖、衣摆、靴子和尾巴的位置。遮住的眼睛标为 `null`，部分正面图的尾巴完全藏在身后，用 `peek` 标出同套侧面图的尾尖。更换基础图集后请重新定位，并逐帧复查跑步、眨眼、摆尾以及持物时的手部。

[classmates.txt](classmates.txt) 按角色记录新增学生的发色、眸色、发型、刘海、挑染、饰品位置、决胜服款式和配色。[pixel_student.py](pixel_student.py) 根据这些记录绘制四向像素角色，生成定位信息后复用动作工具。侧身、背面和动作由正面参考推定。运行 `assemble.py` 无需原始立绘、模型或网络。省略 `--preview` 可以跳过预览动图。

默认只写本地候选目录。加 `--apply` 安装，覆盖已安装的文件还需 `--replace`。`pilots.py` 和 `roster.py` 仅更新动作，`assemble.py` 会同时重建所选学生的身份档案、两套基础图集和动作。批量覆盖会替换选中范围内的手工修图。只需修一个动作时请用 `install-motion`。

## 核对立绘目录

```sh
uv run python catalog.py
uv run python catalog.py --source ../../../umamusume-anime/characters --output ../../docs/student-catalog.md
```

[核对脚本](catalog.py)默认读取与 Stage 并列的 `umamusume-anime/characters`，不写入该仓库。每个角色只计一次，单独列出非学生和无图目录。缺少立绘、登记、作息、床位或动作时，报告中会列出待核对项并返回失败状态。只有这个步骤需要参考目录。

本工具与示例属于非官方、非商业粉丝项目。示例角色和作品相关权利归原权利人所有，参见项目根目录声明。
