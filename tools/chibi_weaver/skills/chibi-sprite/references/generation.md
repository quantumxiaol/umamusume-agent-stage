# 一份动作规格贯穿制图与切帧

学园学生先读[个人原稿流程](cast.md)。用 `cast plan` 和 `cast proof` 验收正面，再补转向。以下规格适用于通用单人动作和单动作返修。

先确定 MotionSpec。`directions` 的数组顺序就是列顺序，`frame_count` 是每方向的帧数，也是行数。同一行的所有方向处于同一相位。以下文件位于 `examples/motions/`。

| Stage 基础动作 | 规格 | 列 × 行 | 总帧 |
| --- | --- | --- | --- |
| stand | stand-4dir.yaml | 4 × 1 | 4 |
| idle | idle-2frame-4dir.yaml | 4 × 2 | 8 |
| walk | walk-2frame-4dir.yaml | 4 × 2 | 8 |

通用 `walk-4dir.yaml` 使用 6 行，共 24 帧，单独导出。学园扩展动作以 `../../src/art/motions.json` 为准。例如 `uv run chibiweaver motion-spec run -o output/work/run.yaml` 得到四向四相跑步，`read` 则只有向下两帧。每种扩展动作使用单独的 frames 目录。

## 从参考到定稿

用 `look` 展开造型，再为需要的动作运行下列命令。基础动作依次更换 motion 文件和原图名称，输出到同一个干净的 frames 根目录。

```sh
motion=examples/motions/stand-4dir.yaml
profile=profiles/pixel_64.yaml
uv run chibiweaver validate-spec output/work/visual.yaml --motion "$motion" --profile "$profile"
uv run chibiweaver make-prompt --visual output/work/visual.yaml --motion "$motion" --profile "$profile" -o output/work/stand.txt
```

查看原图和生成的提示词。需绘制新稿时用内置图像生成工具带上用户提供的身份和服装参考。以通过审核的四向站姿为后续动作基准。一次生成一整组相位，先目检格数、方向和动作顺序。保留发尾、耳饰与边缘空隙。禁止地面阴影、标注和格线。检查背景色与衣物是否冲突，换色时同步调整提示与切图参数。原图已有干净透明通道时可直接导入。

```sh
uv run chibiweaver ingest-sheet output/work/stand.png --profile "$profile" --spec "$motion" --key-color '#00FF00' -o output/work/frames
```

`--spec` 已包含动作名、行列和顺序。单次导入的 qa-report.json 只覆盖刚切出的帧。需要固定眼色、饰品色时用 `--fixed-colors '#RRGGBB,#RRGGBB'` 填入实际颜色。必要时用 `lock-palette` 输出到独立副本，再比较原稿。最后执行[完整验收](quality-gates.md)。
