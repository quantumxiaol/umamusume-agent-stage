# 接入 Stage

所有命令从 `tools/chibi_weaver` 执行。安装命令默认仅列出变更。审核输出后，在需要写入时追加 `--apply`。目标已存在还需明确 `--replace`。所有候选先留在 `output/`。

## 教职员单套工作装

先核对 `../../src/game/staff.json` 和 `identities/<slug>.yaml` 中的姓名及 `staff` 槽，再按[工作装说明](../../../docs/staff-art.md)预览和重建。角色包直接使用 `<slug>`，无服装后缀。检查 `uv run chibiweaver audit-stage --slug hayakawa-tazuna` 和游戏内 **C → 动作预览**。教职员的值勤点与日程由游戏维护，不在学生作息表、寝室或扩展动作名单中登记。

## 学园个人原稿

默认按[个人原稿流程](cast.md)制作和验收。一次生成两套基础包及其动作。在校生使用 `cast build --job output/pair --apply --replace`。新生用单人任务，追加下方格式的 `--student output/student.yaml`。身份、两套原稿、动作、床位和日程一同写入，失败时回滚。使用这条路径时无需再次执行 `install-stage`。

## 已有独立基础包时登记学生

为每套分别打包。示例中的 `new-student` 改成目标 slug，服装槽为 `uniform` 和 `race-outfit`。

```sh
for look in uniform race-outfit; do
  uv run chibiweaver qa "output/$look/frames" --campus --profile profiles/pixel_64.yaml || break
  uv run chibiweaver bundle "output/$look/frames" --actor-id "new-student-$look" --outfit-id "$look" -o "output/enroll/$look" || break
done
uv run chibiweaver preview output/enroll/uniform output/enroll/race-outfit -o output/enroll.gif
```

检查两套包的 actor.json、atlas.json 和 atlas.png。actor_id 为包名，可加版本后缀。每套基础图集 320×256，锚点 (32,61)，`idle/down/000` 位于 (0,0)。禁止用缺省站姿替代基础帧。

新学生登记文件 `output/student.yaml` 示例。先核对 `../../src/game/campus-life.json`。选择符合角色设定、已有一名住户的空床位，日程与爱好分别从对应列选择。没有合适房间时先处理房间设计。

```yaml
slug: new-student
name: 新同学
room: ritto_604
morning: classroom
training: gym
evening: library
pastime: study
```

```sh
uv run chibiweaver install-stage output/enroll --student output/student.yaml
```

应用时同时写入两个角色包、students.json 和 campus-life.json。新增学生也要保留 `identities/<slug>.yaml` 便于复用。给现有学生换基础图时登记内容必须与现有记录一致，预检使用 `--replace`。只换一套时把另一套原样放到工作目录。复核原先的扩展动作是否仍与新衣服匹配。训练员只有 `trainer` 一个基础包，不使用学生登记命令。

## 复用在校生的动作定位

先看[重建命令与覆盖范围](../../../README.md#重建在校生的动作)。无声铃鹿、特别周和东海帝皇使用 `pilots.py` 里的定位，`poses.yaml` 中的 26 位学生由 `roster.py` 处理。优先用 `--slug` 和 `--outfit` 缩小重建范围。更换原图后先检查遮眼的刘海、饰品方向、鞋尖与尾巴的边界。未标定的造型先按原图重新定位。

若角色列在 `classmates.txt`，用 `uv run chibiweaver cast build --slug oguri-cap --preview` 预检，替换示例编号。对照正面参考核对 `output/intake/clips/` 中两套预览，侧面、背面与步态需要人工判断。这里的 `--apply --replace` 会覆盖所选角色的身份、两套基础包和动作，重建前先检查手工返修。仅对照素材目录时运行 `uv run python catalog.py`。

## 导入多人原稿

已有的 107 位学生可以直接从 `drawings/<slug>.png` 重建。每张图宽 320、高 128，行序为制服、决胜服，列序为正面招牌站姿、左、右、背面、正面放下手臂。保留招牌站姿，用最后一列制作双手持物、睡觉和正面走跑动作。重新画脸时，在 `expressions.txt` 核对眼睛与嘴的位置。坐标基于高度 56 像素、脚底第 60 行的基准图，字段定义在文件开头。

保留了最初整批原稿并确认名单顺序没变时，仍可运行 `uv run python ingest_cast.py --source output/studio`。该命令按 `classmates.txt` 的顺序分组，每组最多 24 人，每行 6 位。最后一组靠左排列。先核对顺序，避免名单排序变化导致人物错配。

| 图稿 | 文件名示例 |
| --- | --- |
| 制服正面 | `block00.png`、`block24.png` |
| 决胜服正面 | `wardrobe0.png`、`wardrobe24.png` |
| 其余朝向与放手姿势 | `uniform-left0.png`、`race-outfit-rest24.png` 等，方向为 `left`、`right`、`up`、`rest` |

默认切到 `output/studio/drawings`。新任务优先用 `cast plan` 保存顺序，再用 `cast ingest` 导入。转入 `drawings` 前，按选角列表实际大小并排看站姿，缩小后要能看出肩线、头部倾斜、双手位置、发尾和神态的区别。检查发饰在转身后是否还在同一侧，阅读时有没有多出一双手，跑动时鞋子是否落地，眨眼时是否盖住刘海。对比制服和决胜服的身份特征，粗略的头部调色板距离只能帮助挑出需要人工复核的图。

## 只增加一个动作

```sh
uv run chibiweaver motion-spec run -o output/work/run.yaml
uv run chibiweaver install-motion output/work/run-frames --bundle special-week-uniform --motion run
```

动作输入可以是含 `run/down/000.png` 等帧的目录或已排好的透明 PNG。运行时按包名和动作加载 `../../src/art/motions/<bundle>/<motion>.png`。扩展动作不写进基础图集。缺失时继续播放原有动作。

## 应用后

运行 `uv run chibiweaver audit-stage` 和 `uv run pytest`。回项目根执行 `pnpm check`。在游戏中按 C 看头像与换装，按 V 跟随角色，确认日程、床位、四向走动、交谈与动作切换。交付清单应标明仍需目检的内容。
