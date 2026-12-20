# 学园学生的个人原稿流程

在 `tools/chibi_weaver` 运行。所有试稿都留在 Git 忽略的 `output/`。命令本身不请求模型，也不自动提交。

## 1. 确定角色和新稿的用途

先看用户提供的立绘与[九位学生对照图](../../../../../docs/character-art.png)。保持早期角色的比例、轮廓线和色块密度。让神态、重心、手势和头发体积能在 64 像素下区分人物。已有原稿只需重建时，可直接执行下列命令。

```sh
uv run chibiweaver cast build --slug oguri-cap --preview
```

结果在 `output/intake/`。新画或重画时按编号维护以下文件。新生的编号使用小写英文和连字符。

| 文件 | 在何时填写 |
| --- | --- |
| [briefs.yaml](../../../briefs.yaml) | 制图前写 `portrait` 和 `costume`，记录招牌表情、动作、饰物和主要服装。每个人的描述要有可观察的差异。 |
| [classmates.txt](../../../classmates.txt) | 构建前定下身份、发型、配色和服饰。按表头填写 13 列。发饰按正面画面标记，L/R 为画面左/右，B 为双侧，C 为中央。 |
| [expressions.txt](../../../expressions.txt) | 正面稿画完后，依照第 3 步的放大图记录两套表情坐标和高度。 |

## 2. 准备固定顺序的工作目录

```sh
job=output/pair
uv run chibiweaver cast plan --slug biko-pegasus --slug biwa-hayahide \
  --references ../../../umamusume-anime/characters -o "$job"
```

`--slug` 可以重复，顺序写进 `cast.json` 并用于整个任务。也可以用 `--all` 选中设计表中的全部学生。每组至多 24 人，每行至多 6 人，从左到右、从上到下。单人任务使用 1×1。后续分组编号为 24、48 等。名单有变动时开新目录，保留原任务清单。

`ref0.png` 每格从左到右为面部、制服和主决胜服。来源目录使用 `ZF_*`、`JSF_*`，排除带数字编号的其他决胜服。未指定 `--references` 时，从已保存的个人原稿制作参考。逐一查看输入图，确认角色、服装和左右。另有 `style.png` 供比例和画风参考。

## 3. 先验收正面

使用内置图像生成工具时，给出已查看过的参考图、`style.png` 和 `prompts/block00.txt`，请求透明 PNG，保存到 `sheets/block00.png`。按提示词文件名保存同名 PNG。先验收制服正面，返修后再画其他视角。

```sh
uv run chibiweaver cast proof "$job"
# 制服通过后，用制服正面和参考图按 wardrobe0.txt 换装。
uv run chibiweaver cast proof "$job" --outfit race-outfit
```

看 `faces-*.png` 中的现有站姿、候选图、剪影和放大脸部。对照本人立绘核验刘海遮眼、耳饰位置、眼神、肩线、手势和尾巴。单独看轮廓几乎相同的角色需并排复查。相同整身剪影会报错。同一原稿只换调色或身高也会被检查。

坐标图以 56 像素高为基准，左上角为原点，x 向右、y 向下。每套依次记录画面左眼 x、右眼 x、左眼 y、嘴 y。最后一列可选，`l/r` 表示刘海遮眼，`w/v` 表示单眼闭合，`c` 表示双眼闭合，`g` 表示眼镜，`t` 表示右眼高两像素。例子来自微光飞驹。

```text
biko-pegasus 53 27 35 24 28 28 36 23 27
```

53 是最终角色高度。允许 50 到 58，默认切图高度 56。改变身高要重新切图。不要把放大后的屏幕像素坐标填进表格。

## 4. 双服装、四个朝向和放下双手的正面

每套以自己的正面图为输入，用对应的 `left`、`right`、`up`、`rest` 提示词分别绘制。左右朝向独立画，背面保留头发层次和装饰方向。放下双手的正面用于阅读、进食、睡觉及向前走跑，避免跟招牌手势重叠。每组十张图齐全后再切分。

```sh
uv run chibiweaver cast ingest "$job"
uv run chibiweaver cast build --job "$job" --preview
```

多人图默认在 `$job/sheets/`，已有另一处的图可在 `proof` 和 `ingest` 上指定 `--source`。格数、位置、透明度或连通区域异常时检查对应人物和源图。贴边提示需检查耳尖、鞋底或长发有无截断。切图后每人得到 320×128 的原稿，按行分别为制服与决胜服。两列手势之间保留左、右、背面三张图。返修单个格子可直接改工作目录的 `drawings/<slug>.png`。重新整批切分用 `cast ingest "$job" --replace`，这会覆盖工作目录的手工修图。

## 5. 看成品，再写入

- 看 `build/review-*.png` 和 `build/clips/*.gif`，检查换装辨识度、四向、落脚和眨眼。正式图与候选图一致时前两列会相同。检查读书和进食时手臂的位置，睡觉时刘海应保留。
- `build/report.json` 列出预计变动、PNG 前后字节数、需要对照的角色编号和头部色差。即使数值通过也要目检。确认本次任务包含安装，再为已有角色执行下列命令。

```sh
uv run chibiweaver cast build --job "$job" --apply --replace
uv run chibiweaver audit-stage
uv run pytest
```

新生使用单人任务，按[学园接入](stage.md#已有独立基础包时登记学生)准备 `student.yaml`。预检和安装都传入 `--student "$job/student.yaml"`，安装时追加 `--apply`。首次登记会校验床位和日程。已有学生的素材更新不改存档、室友或日程。

按 C 检查选角和动作预览，按 V 检查人物列表。提交前用 `git status --short` 核对清单。只提交定稿原图、角色配置、运行时图集和动作等实际改动。参考拼图、预览、未采用的版本和原始多人图保留在本地工作目录。
