# 新生造型制作记录

这批 107 位学生使用内置 ImageGen，参照项目提供的制服和决胜服立绘制作。每组先画正面站姿，再按同一顺序换装。转向和放下手臂的提示词对两种服装各执行一次，分别以对应的正面图为输入。最后一组第一行六人、第二行五人，空出右下角。

[原稿](../drawings)包含每人的两套四向图和两张放下手臂的正面图，侧面和背面为项目推定。完整重建步骤见[接入说明](../skills/chibi-sprite/references/stage.md#导入多人原稿)。原始多人图不参与离线重建。下方保留各批次的提示词，重复使用的指令合并列出。

![九位学生的旧版制服、新版制服和决胜服](../../../docs/character-art.png)

## 制服正面

前三张参考按顺序提供角色身份、已有像素画风和比例。使用以下主提示词，换行后追加对应分组的说明。末组将 3:2 换成 3:1，将 4 equal rows, 24 换成 2 equal rows, 11。

```text
Create a SINGLE professional pixel-art RPG sprite sheet for the user's campus game. Image 1 is the student's character reference contact sheet, one different horse-eared girl in EACH CELL, row-major. In each reference cell use the LEFT large character portrait for hair and personality and the small full length uniform figure for uniform. Use images 2 and 3 ONLY to calibrate rendering style, detail and body proportions. Ignore the other outfit in the reference, labels and any text.
The result is a clean landscape 3:2, exactly 6 equal columns and 4 equal rows, 24 DIFFERENT isolated FRONT-facing standing sprites in the exact order of the identity chart in Image 1, one whole figure per square, everything from horse ear tip to both shoes inside, all heads aligned from the top of their row and feet aligned on the same baseline. 15% empty gutter between figures, zero overlaps. Background truly transparent. No guides, text, borders, decorations, effects, drop shadows or entourage.
Each one a lovely handcrafted 16-bit pixel art character in miniature at about 56px native height scaled up with crisp nearest pixel edges. Match the early in-game village RPG sprites in references 2 & 3. Roughly 2.4 heads tall each, slender legs, petite shoulders with gentle weight shift, lively shiny pixel eyes, fine dark chromatic outlines, detailed directional hair highlights, nuanced shade clusters and bright accents. They all wear the same neat lavender sailor blouse with white double trim, puffed sleeves and navy sailor bow with gold brooch, short white pleated skirt with purple double trim, long white socks and brown loafers. A horse tail in her hair color. Preserve each girl's individual ear accessories, accurate coat markings, asymmetrical fringes, unique eye color & shape, hair volume, height and mannerism. Each stands comfortably with a DISTINCT idle pose and personality from her own portrait, small expressive gestures, one confident on a hip, a shy one clasping her hands, another adjusting her glasses, etc. No repeated faces or same pose lineup. Exactly one of each, all looking towards us.
```

## 转向和放下手臂

两种服装共用以下四条指令。末组将每条指令中的 “a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows.” 替换为 “a wide two-row character sheet of 11 figures, with exactly 6 across the first row and FIVE across the second, bottom right cell blank.”。

### left

```text
Edit the reference pixel sprite sheet into a matching alternate view for a four-direction RPG. One transparent PNG, a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows.
Turn ALL sprites to face LEFT in a true 90-degree profile. Every single character nose, knees, shoe toes must point to the LEFT edge of the image. All tails trail to screen RIGHT. Show the one visible eye on the near side. In this orientation, hair decorations shown on the RIGHT of the front-facing reference are near us and need to be seen. Hide far-side ornaments behind the hair.
One entire sprite per grid cell. Keep the grid and every character in EXACTLY the same slot. Preserve each student's distinctive hairstyle, length, volume, streaks, hats, horse ears, colors, costumes, shoes and scale. Keep the same adorable 2.4 heads tall proportions and rich, miniature, hand-crafted 16-bit RPG pixel style with crisp colored outlines. Each one is standing in a stable relaxed grounded pose, arms casually down, hands empty, feet close to each other. Keep both shoes on the same baseline. Transparent padding all the way between and around sprites including between rows. No touching, no clipping, no missing people. Absolutely no text, numbers, reference chart, gridlines, ground shadows or background. Transparent PNG.
```

### right

```text
Edit the reference pixel sprite sheet into a matching alternate view for a four-direction RPG. One transparent PNG, a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows.
Turn ALL sprites to face RIGHT in a true 90-degree profile. Every single character nose, knees, shoe toes must point to the RIGHT edge of the image. All tails trail to screen LEFT. Show the one visible eye on the near side. In this orientation, hair decorations shown on the LEFT of the front-facing reference are near us and need to be seen. Hide far-side ornaments behind the hair.
One entire sprite per grid cell. Keep the grid and every character in EXACTLY the same slot. Preserve each student's distinctive hairstyle, length, volume, streaks, hats, horse ears, colors, costumes, shoes and scale. Keep the same adorable 2.4 heads tall proportions and rich, miniature, hand-crafted 16-bit RPG pixel style with crisp colored outlines. Each one is standing in a stable relaxed grounded pose, arms casually down, hands empty, feet close to each other. Keep both shoes on the same baseline. Transparent padding all the way between and around sprites including between rows. No touching, no clipping, no missing people. Absolutely no text, numbers, reference chart, gridlines, ground shadows or background. Transparent PNG.
```

### up

```text
Edit the reference pixel sprite sheet into a matching alternate view for a four-direction RPG. One transparent PNG, a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows.
Turn ALL sprites to face UP, REAR VIEW. All figures face fully away from us. Show the backs of their heads, flowing rear hair shapes, backs of jackets, tails and backs of shoes. Zero visible faces or eyes. Reverse the visible side of every asymmetrical hair ornament when looking from behind.
One entire sprite per grid cell. Keep the grid and every character in EXACTLY the same slot. Preserve each student's distinctive hairstyle, length, volume, streaks, hats, horse ears, colors, costumes, shoes and scale. Keep the same adorable 2.4 heads tall proportions and rich, miniature, hand-crafted 16-bit RPG pixel style with crisp colored outlines. Each one is standing in a stable relaxed grounded pose, arms casually down, hands empty, feet close to each other. Keep both shoes on the same baseline. Transparent padding all the way between and around sprites including between rows. No touching, no clipping, no missing people. Absolutely no text, numbers, reference chart, gridlines, ground shadows or background. Transparent PNG.
```

### rest

```text
Edit the pixel-art sheet from this project to make the FRONT-facing REST pose needed for a campus RPG. One transparent PNG. a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows.
Keep every character in the same position. Keep each of their outfits, unique hair silhouettes, asymmetric ornaments, frills, glasses, ears, tails, fine pixel detailing, body proportions and colors exactly as in this sheet. Only change the pose: ALL STANDING FACING THE VIEWER, gently smiling with their own OPEN eyes, standing upright on both feet, arms at their sides, elbows at the waist and hands resting beside the hips. Both arms DOWN on every figure. No held items, no waving or salutes, no bubbles, no winking. Front views only. Center each entire full-body figure comfortably in its cell with clear transparent space around each figure, no touching, no clipping, no missing figures. Keep the delicate 2.4-head proportions of the reference, with clearly readable eyes and crisp miniature pixel-art linework. No text, shadows, grid, scenery or lettering. Keep transparent alpha.
```

## 第 1 组

- `admire-groove`、`agnes-digital`、`agnes-tachyon`、`air-groove`、`air-messiah`、`air-shakur`
- `bamboo-memory`、`believe`、`biko-pegasus`、`biwa-hayahide`、`bubble-gum-fellow`、`buena-vista`
- `calstone-light-o`、`cesario`、`copano-rickey`、`daiichi-ruby`、`daitaku-helios`、`dantsu-flame`
- `daring-heart`、`daring-tact`、`dream-journey`、`duramente`、`durandal`、`eishin-flash`

### 制服补充说明

```text
Row 1 navy bob with snowy blaze and blue headband / strawberry twin tails giant red bow, hands together / unruly auburn with cowlick, mischievous half-lids and hand to chin / plum asymmetric bob, white streak over one eye, gold ear medal / olive blonde long neat hair, pink glasses / edgy near-black spikes covering one eye.
Row 2 orange shag, tied white bandanna ends / dusty purple short pixie cut small navy/red sidecap / cheerful spiky brown pixie arms open / HUGE wavy white cloud hair with glasses / windswept red mane blowing blue gum bubble / wavy chocolate brown gold bow.
Row 3 sleek black hair with white diagonal fascinator and two yellow ears / blue-black bob with wide white forelock / red double buns with golden decor arms up / burgundy curls with big red side bow / dark blue high ponytail, electric blue highlights and peace sign / cinnamon fluffy bob with green hair clip and wave.
Row 4 flowing chestnut, hand to brow / dark grey outward curls and pale teal ribbons / ash black windblown mane wide white streak with glasses / fierce dark-brown long windswept mane, gold ear band / blonde princess wavy hair with red ear bows and tiara / short black bob, white blaze, flower.
```

### 决胜服

```text
Replace ONLY clothing of each fully dressed sprite in image 1. EXACTLY a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows. Use image 1 for exact faces, expressions, hair, horse ears, hair accessories and poses, tail, size, pixel render style and layout. Use matching costume from right side of each reference box in image 2. ALL 11 or 24 outfits different from purple school uniforms; complete colorful detailed costume changes. Retain the same adorable pixel style, individual hair and unique facial features, pose and hand gestures for each person. Make sure that no school uniforms remain. Each full-body sprite has both shoes fully visible. Keep generous horizontal and vertical gaps between sprites. Absolutely no new characters, props, lettering, borders, text or shadows. Truly transparent background. Here are the outfits in exact row order, read left to right, each outfit separated by slash.
Row1: black puff blouse teal layered teal-blue asymmetric gown black tights / white hot pink and turquoise ruffled idol dress mismatched aqua pink legwarmers / long white lab coat over yellow sweater dark brown slacks / deep indigo & gold structured military blouse with navy pleats and long black socks / pale lime ruffles with full yellow puff sleeves & bright royal blue corset black tights / black and yellow open sports jacket over yellow tank top black shorts.
Row2: green long split coat with wide white cuffs, black shorts / blue and sky-blue pink-trim tracksuit jacket with voluminous blue pants / red white and blue striped athletic leotard blue shorts blue gloves / dark fuchsia black regal dress and thigh high stockings / yellow cropped jacket over dark charcoal bodysuit with white belt skirt / maroon and gold tartan waistcoat pleated skirt black stockings.
Row3: black and gold military cape tunic shorts contrasting black and white stockings / white fitted military jacket with teal cape, navy skirt white stockings / red, orange and yellow layered festival dress / long voluminous deep purple gown red bows golden hem / bright blue and yellow sports belted top and miniskirt / black cropped jacket over peach sports top leggings coral sash.
Row4: black and yellow patterned jacket gold bow white skirt / white flared dress ultramarine trim, sky blue cape, black tights / floor length charcoal grey open coat red lining red and black trousers / black kimono coat long tails red obi gold trim / golden vest white pants and tall black boots / black and white German maid dress with burgundy stripes and red frills.
```

## 第 2 组

- `el-condor-pasa`、`epiphaneia`、`espoir-city`、`fenomeno`、`fine-motion`、`fuji-kiseki`
- `furioso`、`fusaichi-pandora`、`gold-city`、`gold-ship`、`gran-alegria`、`haru-urara`
- `hishi-akebono`、`hishi-amazon`、`hishi-miracle`、`hokko-tarumae`、`ikuno-dictus`、`inari-one`
- `ines-fujin`、`jungle-pocket`、`k-s-miracle`、`katsuragi-ace`、`kawakami-princess`、`king-halo`

### 制服补充说明

```text
Exact identities, left to right, keeping the sprite order in image 1.
Row 1 brown high ponytail & red eye mask open smile / brunette forelock white high ponytail hand reaching / light orange twintails wink and black bows, energetic / spiky indigo purple hair dark officer cap giving a salute / light brown hair red side bouquet with yellow ribbon and cheerful two fists / sharp black pixie blue eyes white blaze hand on chest.
Row 2 copper bob with white wing cap waving / voluminous long light blonde twin ringlets and little red cap / sleek blonde long hair with blue bow elegantly brushing hair / platinum silver long smooth hair dark burgundy cylindrical hat with round headphones, smug peace sign / short chestnut with white headband and two red ears, hands open / hot pink joyful ponytail with dark pink ribbon, fist in sky.
Row 3 tall chestnut twin tails generous and warm / fierce with tan skin, ultralong indigo hair, red ear bow and gold jewelry / dove gray wavy short hair with two white ears striped blue / brunette twin long braids, red headband, teal ear wraps / sleek shoulder-length red copper with glasses, arm on hip / short energetic two spiky dark ponytails purple flower.
Row 4 side brown ponytail white-pink visor, hand to brim / shaggy light brown gold and white blaze, one fist / pale sky blue chin-length mop hides one eye, serene / black tied up with white blaze, red ribbon crosses arms / long red-brown hair tiara winking / rich reddish-brown styled curled ringlets blue ear wraps, hand on waist.
```

### 决胜服

```text
Replace ONLY clothing of each fully dressed sprite in image 1. EXACTLY a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows. Use image 1 for exact faces, expressions, hair, horse ears, hair accessories and poses, tail, size, pixel render style and layout. Use matching costume from right side of each reference box in image 2. ALL 11 or 24 outfits different from purple school uniforms; complete colorful detailed costume changes. Retain the same adorable pixel style, individual hair and unique facial features, pose and hand gestures for each person. Make sure that no school uniforms remain. Each full-body sprite has both shoes fully visible. Keep generous horizontal and vertical gaps between sprites. Absolutely no new characters, props, lettering, borders, text or shadows. Truly transparent background. Here are the outfits in exact row order, read left to right, each outfit separated by slash.
Row1: Lucha red long coat with yellow chest panel blue shorts black tights / cropped navy jacket white emerald pleated skirt, one white legging / bulky black and scarlet streetwear jacket dark pleat skirt and long socks / dark navy police suit, pants and black boots / white pea coat with forest green trim black skirt white sneakers / glamorous black tuxedo with gold lapels cummerbund and flared trousers.
Row2: white blue ginger military sailor minidress with blue gloves / sunny pink, yellow and white frosted layered party dress red bow / black leather cropped jacket black shorts with gold sash one thigh boot / long red double breasted naval tunic, gold piping, puffy white boots / black and red harlequin dance costume with gold buttons black short pants / pink and white running tracksuit pink shorts white striped socks.
Row3: puffy blue & white waitress flared dress with red ribbon / dark blue and gold two piece track dress high sports boots / pale blue and white sundress with gold trim long blue bow tails black tights / red and snowy-white dirndl dress red corset, long black gloves / green velvet white long-tailed equestrian jacket with black trousers / asymmetrical purple kimono short layered skirt with gold sash.
Row4: bright pink and lime sports top pink pleated skirt / cropped yellow tiger print jacket green underlayer black shorts lime sock / prince style royal blue long jacket gold trimmings trousers / black cropped biker jacket with red stripe and dark blue shorts / huge bright pink regal dress with ribbons / emerald green and cobalt aristocratic puff sleeve mini dress with dark stockings.
```

## 第 3 组

- `kiseki`、`lucky-lilac`、`maruzensky`、`marvelous-sunday`、`matikane-fukukitaru`、`matikane-tannhauser`
- `meisho-doto`、`mejiro-ardan`、`mejiro-bright`、`mejiro-dober`、`mejiro-palmer`、`mejiro-ramonu`
- `mejiro-ryan`、`mr-c-b`、`nakayama-festa`、`narita-brian`、`narita-taishin`、`narita-top-road`
- `nishino-flower`、`no-reason`、`north-flight`、`oguri-cap`、`orfevre`、`phalaenopsis`

### 制服补充说明

```text
Row 1 short dark teal messy locks little gold hat / hip-length wine-red sleek hair and gold ear stars hands near lips / long flowing auburn hair long bangs black bow, hand in hair / dark brunette twin ponytails with bright star accessories, both arms up / orange short messy hair lopsided blue cap yellow flower with pink clip / ash brown soft waves skewed blue flat cap, one hand up.
Row 2 brown bob with snowy forehead blaze and tiny blue accessory timidly clasping hands / long flowing icy-blue bangs and red ribbon / voluminous curly rich brown cascade with green ribbons / serious plum long side part, large green hairbow / wavy ponytail gold accent white streak winking, peace sign / mature black swept updo green rose accessory and long tail.
Row 3 short sporty dark brown spiky cut white central spike / glamorous wild windblown brown, white mini top hat with green bow / long brown shaggy with grey knit cap, scowl arms crossed / long dark purple stern with white bandage across nose and gold ear loop / petite short asymmetric brown hair, folded arms / blonde hair blunt bob with pink tips and red ear band hand on hip.
Row 4 tiny indigo bob with blunt bangs magenta hair ribbon / dark red-brown hair, bangs, red samurai hachimaki one arm out / short wavy caramel with tilted purple hat, holding brim / very long silver hair and white bangs, gold diamond pattern headband and blue ear ornament calm hand to chest / haughty flowing copper hair with broad white blaze, asymmetrical crown / black curly side ponytail with pink floral accessories.
```

### 决胜服

```text
Replace ONLY clothing of each fully dressed sprite in image 1. EXACTLY a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows. Use image 1 for exact faces, expressions, hair, horse ears, hair accessories and poses, tail, size, pixel render style and layout. Use matching costume from right side of each reference box in image 2. ALL 11 or 24 outfits different from purple school uniforms; complete colorful detailed costume changes. Retain the same adorable pixel style, individual hair and unique facial features, pose and hand gestures for each person. Make sure that no school uniforms remain. Each full-body sprite has both shoes fully visible. Keep generous horizontal and vertical gaps between sprites. Absolutely no new characters, props, lettering, borders, text or shadows. Truly transparent background. Here are the outfits in exact row order, read left to right, each outfit separated by slash.
Row1: cream green-belt short jacket brown cargo shorts / black garnet fancy dress and black thigh-highs / bright red long-sleeved jacket skirt and gold accents with tall red boots / intense strawberry and yellow multi-layer ruffled short dress / bright blue-white lucky cat shrine sports outfit and red accents / navy cropped blouse with white overcoat and brown cape, navy skirt, brown boots.
Row2: vivid blue flared dress with orange accents and white tights / refined navy and light aqua white frilly dress / teal bell skirt with white corset puff sleeves / short teal green dress with white lace, long dark socks / cropped white and gold athletic top green miniskirt dark long socks / glamorous floor-length black evening gown with powder blue sleeves.
Row3: pale green-white pinstripe baseball jacket and white pants / green and yellow cropped military jacket, long white pants / teal trenchcoat, black pants and boots / cream gold military blazer pleated dark grey tartan skirt black thigh boots / white and hot pink cropped shirt and black shorts with red plaid tied at waist, black leggings / violet and pink sports dress black socks and violet boots.
Row4: vivid daffodil and pink dress, white short sleeves / bright red samurai jacket with aqua sash and long flaps, red boots / crimson waistcoat with teal neck ribbon, black puffed sleeves black tights / white and blue military jacket with red tie navy flared skirt and tall grey boots / black-red cape with gold piping gold red jacket black shorts and one dark boot / dark navy kimono with white pink floral sleeves red sash.
```

## 第 4 组

- `red-desire`、`rhein-kraft`、`rose-kingdom`、`royce-and-royce`、`rulership`、`sakura-bakushin-o`
- `sakura-chiyono-o`、`sakura-laurel`、`satono-crown`、`seeking-the-pearl`、`seiun-sky`、`shinko-windy`
- `sirius-symboli`、`sounds-of-earth`、`stay-gold`、`super-creek`、`sweep-tosho`、`symboli-kris-s`
- `symboli-rudolf`、`t-m-opera-o`、`taiki-shuttle`、`tamamo-cross`、`tanino-gimlet`、`tap-dance-city`

### 制服补充说明

```text
Row 1 flowing reddish hair, white lace headband loop ahoge hands praying / chestnut short messy ponytail pumping fist / black bob red streak and blood-red rose over one eye / braided brown ponytail purple ears and glasses / asymmetrical gray bangs hide an eye, black ear wraps / chestnut high ponytail red headband, huge proud smile.
Row 2 brown feathery bob pink cherry blossoms / elegant short red bob, finger to chin / dark grey wavy one-side ponytail with white ornament reaching / mature tan with long brown hair red sunglasses atop head both hands behind / sleepy silver-ash short windswept hair yellow flower and green tips, stretching / wild spiky short brown with white blaze both hands up like claws.
Row 3 handsome dark auburn shag reaching toward viewer / wavy medium brown hair with blue wing ornament, theatrical gesture / long dark shaggy windblown with golden black ear / long chestnut soft waves with royal blue ribbon, gentle smile touch cheek / chestnut twin tails and HUGE purple witch hat covering ears / very long black with deep tan skin stern expression, tall black ears.
Row 4 long chestnut with dramatic white comet streak, aristocratic crossed arms / short vivid copper hair and little gold crown hands on hips / blonde curl ponytail, blue eyes, waving / cool gray waist-length white blaze red ear covers blue head band gold medal shouting raising fist / wine red hair with long bangs and one eyepatch adjusting / ash brown curls with white streak red accents one hand high.
```

### 决胜服

```text
Replace ONLY clothing of each fully dressed sprite in image 1. EXACTLY a 3:2 landscape sheet of EXACTLY 24 figures with 6 columns x 4 rows. Use image 1 for exact faces, expressions, hair, horse ears, hair accessories and poses, tail, size, pixel render style and layout. Use matching costume from right side of each reference box in image 2. ALL 11 or 24 outfits different from purple school uniforms; complete colorful detailed costume changes. Retain the same adorable pixel style, individual hair and unique facial features, pose and hand gestures for each person. Make sure that no school uniforms remain. Each full-body sprite has both shoes fully visible. Keep generous horizontal and vertical gaps between sprites. Absolutely no new characters, props, lettering, borders, text or shadows. Truly transparent background. Here are the outfits in exact row order, read left to right, each outfit separated by slash.
Row1: dark wine and white gown with red velvet boots / white frilly apron over bright red dress mint cape and white boots / white cavalry coat with red and gold braid black stockings / orange flared dress with purple black accents / black fitted tuxedo with white ruffle green vest and gold trim, black trousers / white and pink hero jacket with black shorts and red boots.
Row2: pink floral kimono layered skirt and black stockings / coral pink dress white stockings / black and emerald gold-lined military coat with green tights / white-and-red frilled flamenco dress and red heels / pale sage and white short dress with thigh white socks / black olive sports jacket with shorts & striped socks.
Row3: deep teal tailcoat with red sash and dark green trousers / short formal navy cape over beige suit with red trim / tan desert explorer coat cream scarf black trousers / blue-white formal evening dress dark blue ombre skirt, thigh boots / black purple witch jacket gold trim red shirt shorts / dark bottle green and gold split tailcoat, tall black boots.
Row4: emerald military officer jacket with crimson gold trimmed cape and white skirt / theatrical magenta prince outfit gold epaulettes and white leggings / green and tan fringed western two-piece with brown boots / blue and red jacket with voluminous white pants, blue sneakers / dark navy white fencing jacket black slacks / white and red asymmetrical ruffled flamenco dress.
```

## 第 5 组

- `tosen-jordan`、`transcend`、`tsurumaru-tsuyoshi`、`twin-turbo`、`vodka`、`winning-ticket`
- `wonder-acute`、`yaeno-muteki`、`yamanin-zephyr`、`yukino-bijin`、`zenno-rob-roy`

### 制服补充说明

```text
This sheet has only ELEVEN characters. Rectangular, SIX across the top row, FIVE across the second. Only two rows.
Row 1 chocolate brown baggy twin tails blue ribbons / choppy short chestnut bangs with red glasses smiling, hand touching glasses / fluffy bob with broad white forelock / wild neon blue twin ponytails with aqua streaks, pale blue goggles on top of head and oversized jagged grin / dark mahogany short wild windswept spikes with lone long thin side strand, green ear ring hand reaching / short dark ash black hair and big white blaze, black ear bands, punch the air smiling.
Row 2 long wavy warm grey hair with white streak both palms open / short auburn white streak ear flower tied red ribbons / mid-length natural brown hair spiky leaf-like ornament dreamy look / cute honey brown bob white cap with coral edge fists up / grey navy straight bangs and twin long braids big round glasses little book hat touching chin. Last cell bottom right totally empty. No other sprites.
```

### 决胜服

```text
Replace ONLY clothing of each fully dressed sprite in image 1. EXACTLY a wide two-row character sheet of 11 figures, with exactly 6 across the first row and FIVE across the second, bottom right cell blank. Use image 1 for exact faces, expressions, hair, horse ears, hair accessories and poses, tail, size, pixel render style and layout. Use matching costume from right side of each reference box in image 2. ALL 11 or 24 outfits different from purple school uniforms; complete colorful detailed costume changes. Retain the same adorable pixel style, individual hair and unique facial features, pose and hand gestures for each person. Make sure that no school uniforms remain. Each full-body sprite has both shoes fully visible. Keep generous horizontal and vertical gaps between sprites. Absolutely no new characters, props, lettering, borders, text or shadows. Truly transparent background. Here are the outfits in exact row order, read left to right, each outfit separated by slash.
Row1: black green open crop jacket lime sash navy shorts black high boots / white red and cyan techwear jacket black leggings / long purple gold kimono top with blush-pink skirt / black electric blue neon green oversized graffiti jacket and pink shorts, dark tights / cropped black leather biker jacket neon yellow green straps and dark shorts / bright red green athletic jersey black shorts knee socks colorful sneakers.
Row2: pink white frilly ball gown with train black stockings / black red martial arts jacket with red pleats and black knee bands / dark navy bodice with flowing pink and sky-blue layered dress / white and deep navy dress with big puffy sleeves and brown boots / tartan bottle-green and navy scholar's coat, yellow pleated skirt.
```
