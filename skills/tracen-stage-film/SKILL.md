---
name: tracen-stage-film
description: 将 umamusume-anime 剧本和现有配音制作成 4K60 像素 RPG 视频。支持为新剧情绘制像素布景和道具，编排角色、奔跑、口型、夜景特效和中日双语字幕，导出无播放 UI 的分章节成片、片段和试看片。
---

# 特雷森像素剧场

交付可以播放的本地 MP4。保留场景、在场人物、头像、姓名、中日双语对白和居中旁白。标题、菜单、播放按钮、进度条和游戏 HUD 都不进画面。

## 找到正确的版本

1. 读取剧本结构、演员、场景、相邻的制作说明及交付记录。若只给了旧视频名，在 `umamusume-anime/draft` 内搜索文件名、`projectId` 和 `final_check.json`，核对版本、配音目录与有意静音的行。不要把重录版和初稿混用。
2. 使用顶层 `lines` 或分场的 `scenes[].lines`，以每句的 `audio` 为准。中日字幕分别取 `subtitleZh` 和 `subtitleJa`，语音合成标签不进画面。保留原有顺序，台词 ID 可能不按数字递增。
3. 如果只给了 Markdown，先在同目录找已拆好的剧本和配音。缺少时按已有上游创作与配音流程准备，说明缺失的台词和素材。渲染器不调用 TTS 或 Agent。仅对明确的无声段落指定 `silenceMs`。

## 编排新剧目

- 先看[演出格式](references/staging.md)。在 Stage 根目录的 `draft/films/plans/` 创建 `*.stage.json`，与剧本使用相同的 `projectId` 即可自动匹配。另给 `--stage` 时以指定文件为准。
- 遇到新地点，按[创建像素布景](references/pixel-sets.md)在独立的 `*.stage.json` 内画出该地点。提取标志性建筑、故事道具和光线，组合多层场景。可复用 Stage 图集、用字符网格画新像素物件，或在技能绘图模块中增加可复用的场景和动态效果。将同一地点早晚或不同机位的变化放在独立布景中。
- 对应台词 ID 编排站位、衣装、朝向、动作、对白反应与少量镜头切换。确认旁白期间应留在画面的人物。配角只有声音时显式配置 `offstage`。对长篇按首句写 `chapters`，如需速览按剧情顺序或预告片顺序编写 `reel`。
- 剧本、配音、演出方案和剧目专属素材只保存在本机的 `draft/`。技能目录仅放可复用的代码、文档和通用示例。不要将具体剧目的文件、台词或预览图提交到 Git 或上传到 GitHub。默认输出到 **Stage 仓库根目录的 `outputs/`**，已被 Git 忽略。即使从其他项目调用，默认位置也相同。显式 `--out` 相对调用目录解析。

## 渲染与验收

仓库的 `.agents/skills/tracen-stage-film` 链接到 `skills/tracen-stage-film`。运行需要 Node 24、Stage 项目安装的 Playwright、Chromium 和 sharp，以及 PATH 中的 FFmpeg 和 ffprobe。长片的字幕抽检会用 FFmpeg 的 `-/filter:v` 读取滤镜文件。

- 在 Stage 仓库中直接运行 `node skills/tracen-stage-film/scripts/render.mjs --help`。全局安装时可将技能目录软链接到 `~/.codex/skills/tracen-stage-film`，这样技能会跟随仓库更新。
- 整个技能目录也能复制到其他位置。复制后若从 Stage 以外的目录运行，先执行 `export TRACEN_STAGE_ROOT="/实际路径/umamusume-agent-stage"`。渲染器优先使用这个变量，再检查技能所属的仓库和当前工作目录。`--root` 单独指定剧本及配音的素材根目录。
- 下面示例在 `umamusume-anime` 根目录运行，按实际安装位置调整 `film`。

```sh
film=~/.codex/skills/tracen-stage-film/scripts/render.mjs
script=draft/example/script.json
node "$film" --script "$script" --preview
node "$film" --script "$script"
```

- 方案在其他位置或缺少 `projectId` 时加 `--stage 路径.stage.json`。按需加 `--root` 指定素材根目录。句间停顿默认 100 ms，`--gap` 可覆盖。使用 `--from ID --to ID` 导出连续片段，含首尾两句。给片段和试看片自动附加不同的文件名。
- 先检查分镜。确认角色、特殊道具、长句换行和遮挡，尤其留意道具与脸的位置。需要成片时继续渲染并核对最终视频。只要求试看片时可单独交付 `--reel`。
- 默认软件编码。支持的 Mac 上可用 `--encoder hardware`。中断后重跑相同命令会复用已校验且内容匹配的片段。进程异常退出时，渲染器会自动回收已失效的进程锁。若报告锁定，先确认持锁进程状态。已有同名成片时优先另取文件名，明确要替换才加 `--replace`。
- 核对 `<输出>.work/verification.json`、`audit.json` 和 `timeline.json`，从最终 MP4 抽看不同地点和关键动作。交付文件链接、时长及验证范围，并说明替代布景、简化服装、留白或缺失动作。
