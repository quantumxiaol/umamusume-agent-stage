# 身份档案与换装

学园个人原稿由 [briefs.yaml](../../../briefs.yaml)、[classmates.txt](../../../classmates.txt) 和 [expressions.txt](../../../expressions.txt) 描述。按[个人原稿流程](cast.md)更新来源，再用 `cast build` 生成两套身份资料。直接修改这批学生的输出 YAML 会在下次构建时被覆盖。

从 `identities/<slug>.yaml` 开始，结构见 `src/chibi_weaver/schemas.py`。新角色参照 `identities/silence-suzuka.yaml` 建档。`slug` 使用小写英文短横线标识，`name` 与学园中文名一致。

- `identity` 固定 body、skin、eyes、hair、ears、tail，记录刘海、发色分区、眼睛、耳形、尾尖、体型及饰品的解剖学左右。正面对观众时角色左耳在画面右侧。
- `outfits` 中的每套造型包含 `outfit`、`signature_features`、`identity_invariants`、`reference_images` 和必要的 `notes`。把固定身体特征保留在 identity。只有尾部造型允许按服装覆盖。标出推断的遮挡和背面。训练员的造型键是 `trainer`。
- 按图给参考指定角色，如 identity、turnaround、uniform、race_outfit、pose 或 style。参考路径相对工具根。图集需按 atlas.json 读取站姿，先看各方向再选择要提供给绘图工具的图像。姿势参考只提供动作。
- 换装的 replacement 文件只写 OutfitSpec 字段，如 outfit_id、top、bottom、shoes、palette、signature_details。核对新服装专属饰品，旧版参考用于保持人物比例。

```sh
uv run chibiweaver look identities/special-week.yaml --outfit uniform -o output/work/visual.yaml
uv run chibiweaver look identities/special-week.yaml --outfit uniform --replacement output/work/new-outfit.yaml -o output/work/new.yaml
```

`look` 展开为单套 VisualSpec。修改草稿后用 `validate-spec` 检查。已确认的设定再合并回相应身份档案。
