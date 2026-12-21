# ChibiWeaver 2.2 · 角色制作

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

## 教职员工作装

[秋川理事长和骏川手纲](docs/staff-art.md)各有一套工作装，使用独立的四向基础图集。在本目录运行 `uv run python staff.py` 可从 [五格原稿](drawings/staff)重建并预览，输出在 `output/staff/staff.gif`。确认后用 `uv run python staff.py --apply --replace` 安装。两人登记在 [staff.json](../../src/game/staff.json)，无需学生床位、爱好或第二套服装。

## 从个人原稿制作学生

用 `chibiweaver cast` 制作学园角色。先画制服正面，缩到选角列表大小检查轮廓、表情和姿势。满意后再换装、补转向、做动作。命令只在本机准备参考、提示词、切图和动画，绘制新图时由创作者或内置图像生成工具完成。

从仓库原稿重建两位学生时，下列命令会生成审核页 `output/intake/review-01.png` 和动作 GIF。不会修改游戏或存档。

```sh
uv run chibiweaver cast build --slug biko-pegasus --slug biwa-hayahide --preview
```

重画或新增时，先在一个空工作目录准备参考和任务清单。示例读取本机提供的立绘。已有原稿时可省略 `--references`，改用仓库内的正面图。

```sh
uv run chibiweaver cast plan --slug biko-pegasus --slug biwa-hayahide \
  --references ../../../umamusume-anime/characters -o output/pair
# 按 prompts/block00.txt 画制服正面，保存到 output/pair/sheets/block00.png
uv run chibiweaver cast proof output/pair
# 确认正面后按 wardrobe0.txt 绘制决胜服
uv run chibiweaver cast proof output/pair --outfit race-outfit
# 补齐左右、背面和放下双手的正面，共十张透明 PNG
uv run chibiweaver cast ingest output/pair
uv run chibiweaver cast build --job output/pair --preview
```

检查 `build/review-*.png` 和 `build/report.json`。报告列出目标文件、改动的 PNG 字节数、相同轮廓和换装色差。完整剪影重复会停止安装，只有躯干一致时提示人工对照。学园已有学生确认替换时运行 `uv run chibiweaver cast build --job output/pair --apply --replace`。用 `--job` 读取工作目录中的候选原稿，用 `--slug` 读取正式原稿。

[逐步操作与新生登记](skills/chibi-sprite/references/cast.md)说明如何准备个人设定、校准眼睛和嘴、生成预览，以及只将通过验收的文件提交到 Git。

## 重建在校生的动作

[136 位学生](../../docs/student-catalog.md)各有制服和决胜服，每套包含 13 个动作。四向跑步每个方向 4 帧，另外 12 个动作各有 2 帧正面图。可在本机生成和检查候选图。

| 角色 | 预检命令 | 预览位置 |
| --- | --- | --- |
| 无声铃鹿、特别周、东海帝皇 | `uv run python pilots.py` | `output/pilots/<包名>.gif` |
| 原有名单中另外 26 位 | `uv run python roster.py` | `output/roster/<包名>.gif` |
| 新增 107 位学生 | `uv run chibiweaver cast build --all --preview` | `output/intake/clips/<包名>.gif` |
| 新增学生示例 | `uv run chibiweaver cast build --slug oguri-cap --preview` | `output/intake/clips/oguri-cap-race-outfit.gif` |
| 单套示例 | `uv run python roster.py --slug rice-shower --outfit race-outfit` | `output/roster/rice-shower-race-outfit.gif` |

[poses.yaml](poses.yaml) 按服装保存眼睛、嘴、耳尖、衣摆、靴子和尾巴的位置。遮住的眼睛标为 `null`，部分正面图的尾巴完全藏在身后，用 `peek` 标出同套侧面图的尾尖。更换基础图集后请重新定位，并逐帧复查跑步、眨眼、摆尾以及持物时的手部。

### 新增学生的造型和动作

[选角前后对照](../../docs/character-art.png)展示了九位学生的正面站姿。[制作记录](docs/cast-art.md)收录了各组学生的排列顺序和生成提示词。每位学生的原稿单独放在 [drawings](drawings)，按 `<slug>.png` 命名，每格 64 × 64 像素。第一行是制服，第二行是决胜服。每行依次是正面招牌动作、左侧、右侧、背面、双手放下的正面。选角、待机和对话保留个人姿势，持书、用餐、睡眠和向前移动使用双手放下的图。左右侧分别绘制，保留不对称的刘海和发饰。

[角色设计记录](classmates.txt)保存发色、眸色、发型、挑染、饰品位置和决胜服配色。[表情定位](expressions.txt)分别记录两套服装的眼睛、嘴和被刘海遮挡的区域。更换原稿后要同步核对定位。角色高度是画面构图选择，侧面、背面和步态由参考立绘推定。

运行 `chibiweaver cast build` 只依赖仓库里的原稿与标记，可离线重建两套图集和动作，省略 `--preview` 可以跳过动图。基础图集与扩展动作都使用无损索引色编码。原稿和预览图不会随游戏启动加载。

[角色绘制说明](briefs.yaml)以角色编号保存招牌姿势和服装细节。日常返修只需选择对应学生。原有 `assemble.py` 和 `ingest_cast.py` 仍可用，前者默认选中整批名单，后者按 `classmates.txt` 的当前顺序重切旧稿。

默认只写本地候选目录。加 `--apply` 安装，覆盖已安装的文件还需 `--replace`。`pilots.py` 和 `roster.py` 仅更新动作，`cast build` 会同时重建所选学生的身份档案、两套基础图集和动作。批量覆盖会替换选中范围内的手工修图。只需修一个动作时请用 `install-motion`。

## 核对立绘目录

```sh
uv run python catalog.py
uv run python catalog.py --source ../../../umamusume-anime/characters --output ../../docs/student-catalog.md
```

[核对脚本](catalog.py)默认读取与 Stage 并列的 `umamusume-anime/characters`，不写入该仓库。每个角色只计一次，分列学生、教职员和其他目录。核对学生的立绘、登记、作息、床位和动作，另查教职员的原图、单套身份和基础图集。缺项或误分配床位时，报告中会列出待核对项并返回失败状态。重建已收录的角色无需参考目录。

本工具与示例属于非官方、非商业粉丝项目。示例角色和作品相关权利归原权利人所有，参见项目根目录声明。
