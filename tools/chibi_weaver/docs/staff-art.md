# 秋川理事长和骏川手纲的工作装

这次使用内置 ImageGen，按项目提供的两幅正面立绘制作透明像素原稿。第三张参考为 [小栗帽的原稿](../drawings/oguri-cap.png)，用于统一游戏里的比例、像素密度和朝向。两人的侧面、背面、步态和迎宾手势是为游戏补画的。

| 角色 | `umamusume-anime/characters` 下的参考图 | 原稿与识别细节 |
| --- | --- | --- |
| 秋川理事长 | `akikawa_yayoi/ZF_Akikawa-Yayoi.png` | [54 px 原稿](../drawings/staff/akikawa-yayoi.png)保留帽顶的小猫、蓝玫瑰和裙边。站定时举扇，行走时收扇 |
| 骏川手纲 | `hayakawa_tazuna/JSF-Hayakawa-Tazuna.png` | [59 px 原稿](../drawings/staff/hayakawa-tazuna.png)保留绿色套装、帽檐、低马尾和深色连裤袜。站定时抬手引导 |

每人一行五格，每格 64 × 64 像素，脚底最后一行是 y=60。依次为招牌正面、向左、向右、背面、双手放下的正面。单套工作装使用 `staff` 槽。只需保留这两条原稿、身份档案和游戏包即可离线重建。

## 重建与检查

在 `tools/chibi_weaver` 中执行以下命令。预检会列出待改动的文件，并在 `output/staff/staff.gif` 同步预览两位角色。

```sh
uv run python staff.py
uv run chibiweaver audit-stage --slug akikawa-yayoi
uv run chibiweaver audit-stage --slug hayakawa-tazuna
```

确认两个方向的发饰、帽顶和走路抬脚正确后，用 `uv run python staff.py --apply --replace` 写入 [秋川理事长](../../../content/characters/akikawa-yayoi)和[骏川手纲](../../../content/characters/hayakawa-tazuna)的游戏包。原稿经过调色板合并后，每包有四向站立、两帧待机和两帧步行，共 20 帧。按 **C → 动作预览** 检查实际大小。

重切大图时，把新图放在本地 `output/staff/source.png`，先执行 `uv run python staff.py --source output/staff/source.png`。首行为秋川，次行为手纲。检查预览后在同一命令后追加 `--apply --replace`，会同时更新两个角色的原稿和图集。大图、GIF 和审核报告留在 `output/`。

## 本次制图提示词

```text
Adapt these two supplied character portraits to a SINGLE transparent pixel-art RPG turnaround sprite sheet for my game. Image 1 is the exact school director design and outfit, image 2 the secretary design and outfit, image 3 is the reference for pixel art style, pose order and proportions ONLY. No animal ears, no horse tail on either staff member. Make a wide 5:2 PNG, exactly TWO rows of FIVE isolated full body sprites, all feet and hats well inside each cell, roomy clear padding, no cutoffs. Exactly ten figures. No background, no grid, no captions, no floor or shadows. High quality hand-clustered Japanese pixel art, crisp thin dark plum pixel outlines, expressive sparkling eyes, confident highlights, lively small chibi proportions 2.4 heads high, drawn for about 56 pixels native height as in image 3. Strong clear silhouettes. Maintain the exact outfit & headwear across each row.
Columns in BOTH rows from left to right: 1) front, facing us in her signature welcoming pose; 2) STRICT SIDE PROFILE facing LEFT, relaxed standing, arms down; 3) STRICT SIDE PROFILE facing RIGHT, relaxed standing, arms down; 4) rear, showing the back of the outfit, looking directly away; 5) straight FRONT facing us in a natural relaxed stance with both hands lowered. Both feet visible. No 3/4 views.
TOP ROW ONLY: five views of the petite, cheerful academy director in image 1. Long peach-orange loose hair, a single offwhite face-framing lock on viewer right when facing front, aqua violet eyes. Big WHITE brimmed sunhat with navy band, blue rose on her own right, tiny sleeping dark gray tuxedo kitten draped across hat top visible from ALL views, dark periwinkle cropped bolero with pink trim over ruffled cravat, flaring white bell dress with diagonal powder-blue stripes, white socks and blue Mary Janes. First cell only holds open white and sky blue folding fan at shoulder height on viewer LEFT, other hand on hip and bright open smile; fan is small, stays near body and has no writing. Other four cells hands at sides with fan put away.
BOTTOM ROW ONLY: five views of the taller kindly secretary in image 2. Smooth dark brown sidelocks, long brown hair tied low behind, emerald eyes, bright grass-green pillbox cloche hat with navy ribbon and tiny gold pin, fitted bright green double-breasted skirt suit with dark navy cuffs and wide navy sash, golden buttons, little golden yellow necktie, charcoal tights, green shoes with yellow bows. In first cell only she smiles with one palm held up near her shoulder on viewer RIGHT in a graceful guiding gesture. Other cells hands down. Keep legs clearly separated, professional and elegant. No accessories from the other row. Genuinely transparent alpha.
```
