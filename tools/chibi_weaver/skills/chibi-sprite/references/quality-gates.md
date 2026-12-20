# 验收和局部返修

学园学生先在[个人原稿流程](cast.md)中看 `faces-*.png` 和 `review-*.png`。比较同一服装的躯干轮廓与完整剪影。即使 PNG 内容不同，换色或整体平移后仍可能是同一姿势。运行 `audit-stage` 时，`silhouettes` 按服装列出不同躯干轮廓数和需要对照的编号。

## 校验顺序

```sh
profile=profiles/pixel_64.yaml
uv run chibiweaver qa output/work/frames --profile "$profile" --campus -o output/work/base-report.json
uv run chibiweaver qa output/work/run-frames --profile "$profile" --spec output/work/run.yaml -o output/work/run-report.json
uv run chibiweaver audit-stage -o output/stage-audit.json
uv run chibiweaver preview ../../content/characters/special-week-uniform ../../content/characters/special-week-race-outfit -o output/special-week.gif
```

- 对完整基础帧执行 `--campus`，对单个动作或通用组合使用一次或多次 `--spec`。检查空帧、缺帧、多余帧、越界、抖动和锚点。每帧 64×64、至多 32 个可见色、透明度 0 或 255。可见像素最后一行为 y=60，裁剪下界为 61。重心比较使用外接框中心，动作中横向跨度至多 2 px。
- 打包后检查 `actor.json` 中全部方向与顺序、实际裁切、5 列 4 行布局、左上角头像。`audit-stage` 还会逐个检查已安装的可选动作。检查报告中的 `errors`、`warnings`、`unexpected` 和 `review_outfits`。
- `head_palette_distance` 比较两套站姿四个方向的头部配色，超过 0.55 提示复核。帽饰、发带和调色均可能引发提示。跨服装识别、左右方向、脚步相位、动作自然度由人判断。静止重复帧与头高偏移也需目检。
- 用 `preview` 同步播放多套基础动作。重点看侧面是否被镜像、背面马尾和耳饰是否接对、脚底是否滑动、首尾是否连贯、缩小时是否仍像同一个人。道具要随手移动，坐下要弯膝，入睡要闭眼。

## 返修

```sh
uv run chibiweaver unpack ../../content/characters/special-week-uniform -o output/repair/frames
```

先保存失败报告。`unpack` 需要结构完整的原图集和空目标目录。损坏图集从原始帧工作副本恢复。仅替换问题方向或动作的对应键，保留未改动帧。错误左右或造型回到参考稿，切错格回到原图和规格，色键残边回到抠图。每次修改后重查整个包并生成预览。
