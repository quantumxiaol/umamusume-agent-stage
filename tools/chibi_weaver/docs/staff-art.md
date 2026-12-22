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

## 训练员外观

男、女训练员沿用手纲的 59 像素身高、脚底锚点和单套工作装的五格顺序。玩家身份始终是 `trainer`，经典 T 单独保留。两条原稿为 [男训练员](../drawings/staff/trainer-man.png)和[女训练员](../drawings/staff/trainer-woman.png)。男训练员整理红领带，女训练员披长发、抬手致意。侧面和背面的发型、衣褶为本项目设计。导入时保留领带、金色饰品和鞋子的颜色。

```sh
uv run python staff.py --trainers
uv run python staff.py --trainers --apply --replace
uv run chibiweaver audit-stage --slug trainer-man
uv run chibiweaver audit-stage --slug trainer-woman
```

预览在 `output/trainers/staff.gif`。导入新稿时给第一条命令和确认后的第二条命令都加上 `--source output/trainers/source.png`，上排男训练员，下排女训练员。两个形象包写入 `content/characters/trainer-man/` 与 `content/characters/trainer-woman/`，不修改教职员或学生名册。

<details>
<summary>训练员原稿使用的内置 ImageGen 提示词</summary>

第一轮以手纲、理事长的五格原稿为参考。

```text
Redraw this two-row academy RPG staff sheet as a single transparent PNG of two new original human adult trainers. Use reference 1 (the green secretary) as the precise pixel density, slim chibi proportions, outline weight and pose order for BOTH rows. Reference 2 is for the soft, bright Japanese pixel art style. Change their designs completely as follows, no hats, no animal ears, no tails.
Exactly TWO straight rows of FIVE full-body, isolated pixel sprites each, aligned on a regular grid, WIDE 5:2 aspect ratio, equal spacing and ample transparent padding around every figure. All ten have the same height and foot baseline in their respective row, both feet and hair tips within each cell. Crisp hand-clustered Japanese 16 bit RPG pixels designed for 59 pixels height and about 23 pixels width per person. Dark plum thin single pixel silhouettes, warm skin shading, delicate bright eyes with highlights and small friendly smile. Slender legs clearly separated, approximately 2.55 heads tall like reference 1, narrow shoulders. No captions, numbers, grid marks, floor or shadows. Genuine transparent alpha.
Both rows left to right: 1) standing FRONT facing us in a friendly signature pose, 2) standing in strict SIDE profile facing LEFT, 3) standing in strict SIDE profile facing RIGHT, 4) standing REAR view looking away, 5) relaxed standing FRONT facing us with both hands down. Hands down in all but the first column. No 3/4 views. Same character and outfit in all five poses of each row.
TOP row: personable young adult male trainer, handsome tousled short dark blue-black hair with little side-swept locks, amber brown eyes. Crisp white long sleeve collared dress shirt tucked in, a prominent long rich crimson necktie down the center to his belt, midnight navy tailored long trousers, dark brown belt with gold buckle and brown leather dress shoes. First pose only confidently adjusting his necktie with one hand.
BOTTOM row: kind, elegant young adult woman trainer with very LONG loose shiny chestnut brown hair cascading all the way down to her waist, visible at BOTH sides of her body even from front, lightly curled ends, side-swept bangs and small gold barrette. Teal eyes. Ivory fitted long-sleeve blazer over white blouse with coral red silk neck bow, gold buttons, dark navy knee length pencil skirt, charcoal tights and dark red low pumps. In first pose only she smiles and lifts one hand in a small friendly wave. Keep loose long hair visible down her back from every view.
```

定稿以第一轮的双排原稿及手纲的五格原稿为参考。

```text
Refine image 1 (the slim two-row human trainers turnaround, male in white shirt with red long tie and female with long brown hair and red neck bow). KEEP ITS SAME SLENDER BODY AND HEAD PROPORTIONS and refine into beautiful retro Japanese 16-bit pixel art as in the secretary of reference 2. Exactly 2 rows by 5 columns of 10 figures total with transparent background. No text or ground. 5:2 aspect ratio.
Use the slender body, narrow head width, leg length and standing positions of Image 1, and match the small sharp dark pixel outline, twinkling eyes, simple pixel highlights, clear saturated colors of the green secretary of Image 2. Aim for 59px tall adult trainers with hair only 21 px wide, 2.85 HEADS tall, SLIM, not squat, give them long legs as in reference 1. Make eyes bright with strong dark brown pixel outlines and visible twinkles, a single pixel curved smile. Make silhouette a clean 1px plum-black line on all edges including the white shirt. Larger pixel clusters and pure colors. Use deep midnight blue-black hair with periwinkle reflections, amber brown eyes for man, LONG loose waist length rich chestnut wavy hair with gold clip and emerald teal eyes for woman. Keep bright red long necktie from collar to belt on man, white shirt, long navy trousers brown shoes. Keep red bow, ivory blazer, dark navy knee length skirt, charcoal tights, red pumps on woman.
Each row FIVE separate, equally spaced and identically dressed figures complete head to toes, same height. 1 FRONT greeting adjusting tie for man / waving for woman. 2 exact LEFT profile hands down. 3 exact RIGHT profile hands down. 4 REAR facing away. 5 FRONT hands down. No hats, no animal ears or tails. Truly transparent alpha.
```

</details>
