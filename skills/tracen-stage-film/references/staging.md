# 像素演出方案

源 JSON 负责文字、对白次序和音频。独立演出文件只描述需要额外安排的内容。渲染器从 Stage 的 `content/characters`、`src/art/motions` 和 `content/scenery` 取素材。

## 可用输入

- 脚本字段 `projectId` 可选。每句都要有全篇唯一的字符串 `id`、`type`（`dialogue` 或 `narration`）、双语字幕和 `audio`。音频解码为 48 kHz 单声道 PCM，最终输出双声道 AAC。没有音频路径且明确安排留白时，用该句的 `silenceMs` 指定 100 至 60000 毫秒的时长。路径写错不会静默跳过。
- 逐句的 `sceneId`、`characters`、`background` 覆盖场景默认值。分场 ID 依次取场景的 `sceneId`、`id` 和 `scene-1` 等序号。平铺剧本用每句的 `sceneId`，否则用背景键或 `default`。
- `speakerId` 对应演员。显示名优先取 `speakerLabel`，其次为 Stage 名册。默认训练员名牌为「训练员 · 我」。`narration`、`Voice-over`、`Narrator` 以及 `showSpeaker: false` 用居中字幕，隐藏说话者名牌和气泡。
- `--root` 默认从剧本向上找到最近的 `draft/`，以它的父目录为根。没有这一层时取剧本所在目录。音频与插图均从该目录内读取。支持本机 PNG、JPEG、WebP 及 `scripts/background_catalog.json` 的背景别名。

## 演出文件示例

```json
{
  "projectId": "example",
  "gapMs": 100,
  "cast": {"student": "silence-suzuka-uniform", "Trainer": "trainer"},
  "scenes": {
    "arrival": {"set": "rail", "actors": ["student", "Trainer"]},
    "rest": {"set": "bench", "actors": ["student", "Trainer"], "distance": 42}
  },
  "shots": [
    {"startLineId": "line02", "endLineId": "line03", "close": true}
  ],
  "cues": {
    "line01": {"gaze": "sea"},
    "line02": {"reaction": "surprised"},
    "line04": {"enter": true}
  }
}
```

- 如果指定 `projectId`，必须与源剧本相同。所有场景和台词引用均会核对。使用 `defaultScene` 指定没有单独编排的场景。
- `cast` 的键是原始演员 ID，值是 Stage 图集文件夹名。缺省时将大小写、点、下划线和空格统一成小写连字符，学生优先校服。指定决胜服用对应的 `-race-outfit`。训练员可选 `trainer`、`trainer-man`、`trainer-woman`。外观不改变配音。
- `set` 可选 `rail`（夜航甲板）、`bench`（避风长椅）、`door`（舱门）或 `backdrop`（剧本的背景图或场景的 `background`）。也可以引用 `sets` 中新绘制的场景，详见[创建像素布景](pixel-sets.md)。没有指定或自动匹配到方案时用 `backdrop`。建议先看实际站位，尤其注意背景中的桌椅和地平线。
- `actors` 从左向右排列，默认沿用 `characters[].speakerId` 的数组顺序。原视频立绘像素坐标不会自动变成格子坐标。通常一至两人，最多五人，长椅最多两人。`distance` 是相邻角色在 480×270 像素舞台上的水平间距，范围 26 至 100。特殊的 `seatFaces` 是坐姿面部相对站姿的像素偏移，只对已经核对过图集的角色使用。经典 T 有专用长椅姿势。
- `shots` 根据首尾台词 ID 设置整段提示，后写的范围覆盖前面，`cues` 精确到某句并优先。`close` 切近景，`gaze: "sea"` 让角色看海再转身，`enter` 走到座位，`walk` 从左侧走入，`bubble: false` 隐藏气泡。可用表情包括 `happy`、`sad`、`angry`、`surprised`、`blink`、`ear_twitch`。头像开口跟随配音强度。图集没有对应动作时保留基础姿势。

## 多场景、演员和章节

- 每个场景可给 `cast` 和 `cue`。全篇 `cast`、场景 `cast`、单句 `cue.cast` 后者优先。运动服等附加像素服装通过 `wardrobe` 按演员 ID 指定，可选 `gingham`、`track`、`violet`、`yukata`，为本片的像素体型绘制，换人后须重新检查。标准校服和决胜服用原图集。
- `offstage` 在顶层列出画外角色 ID。若台词类型为 dialogue，这些人会以麦克风图标和原始署名出现。台上发言的角色必须出现在 `actors` 里。真正的旁白仍居中显示。可在场景或单句的 `actors` 里明确保留旁白时的在场人物。
- `cue.facing` 和 `cue.pose` 都使用数组，按在场演员顺序填写。单人也要使用数组，比如 `["left"]`。可省略末尾位置，或用 `null` 保留默认值。朝向可选 `up`、`down`、`left` 或 `right`。`seated` 安排长椅坐姿。`pose` 可用角色已有的单列正面动作，如 `["read"]` 或 `[null, "tail_sway"]`。奔跑使用 `run`，半身睡眠图集 `sleep` 不能用作独立姿势。
- `item` 可选 `four`、`three`、`sundae`、`lipstick`、`cake`、`can`，`holder` 为从零计数的持物者下标。发言人原有的 jump、tilt、nod 会按原动作时间播放。
- `cue.run` 由近及远为每个演员指定一对起止横坐标。例如 `[[155,260],[245,228]]` 表示前景选手反超。只给含奔跑图集的演员使用。布景包含 `track` 时，跑道、护栏和远看台会分层横移。`finish: true` 加入冲线标志。不同句之间手动衔接起点与终点。
- `chapters` 是按顺序给定的 `{"startLineId":"line01","title":"第一章"}` 数组，从第一句开始。章名写入 MP4 元数据，画面中不会出现。片段会重算章节时间。
- `reel` 是试看片的有序台词范围，如 `[["line01","line01"],["line03","line04"]]`。每段包含两端，不能重叠，可重排。配置后加 `--reel` 即可生成独立试看片，不能同时指定 `--from` 或 `--to`。

## 文件与复核

分镜预检写到 `<输出>.preview/stills/`。成片工作目录为 `<输出>.work/`。里面的 `render/` 保存逐句字幕、临时 PCM 和已编码分段，均属于本机素材。

视频固定每帧 800 个音频采样。字幕的首、中、尾帧与原始字幕图对比，语音逐句与混音前 PCM 对比。相关性检查用于发现字幕错位或声音串句，语义、表演和构图仍需人工抽查。出现异常时从 `audit.json` 里的台词 ID 定位，先试渲对应几句。
