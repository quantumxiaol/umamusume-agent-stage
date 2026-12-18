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

## 六套试点动画

在本目录运行 `uv run python pilots.py`，用仓库内已有的三位学生、两套服装制作试片。打开 `output/pilots/<包名>.gif` 检查四向跑步、坐姿、道具和表情。生成器为这六套图集单独设定了眼睛、耳朵、腿部和衣摆的像素位置。更换原图后需要复核这些位置，其他角色按技能流程单独制作。

默认只写入本地预览目录。`--apply --replace` 会更新六套已安装动作，包括可能手动修过的图。只需修一个动作时请用 `install-motion`。基础图集保持独立。

本工具与示例属于非官方、非商业粉丝项目。示例角色和作品相关权利归原权利人所有，参见项目根目录声明。
