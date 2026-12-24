# 创建像素布景

先读每个地点的旁白和实际出场人物。选一个能马上认出地点的轮廓，再选随台词发生变化的细节。比如展望台的塔台和围栏属于背景，飞机在起飞那句才爬升。把剧目专属的布景定义写到本机 `draft/films/plans/` 下的演出文件。

## 用 JSON 画一个新地点

把下面的对象放进演出方案。把 `promise` 替换为剧本里实际存在的场景 ID。这份布景在公园长椅旁用手绘像素格画了一个小信封。

```json
{
  "sets": {
    "postGarden": {
      "light": "dusk",
      "layers": [
        "sky", "hills", "city", "meadow",
        {"prop": "cherry", "x": 76, "y": 137, "w": 155, "h": 137},
        "pavement",
        {"prop": "bench", "x": 109, "y": 154, "w": 90, "h": 47},
        {"fill": "#764239", "x": 390, "y": 104, "w": 5, "h": 53},
        {
          "x": 375, "y": 90, "scale": 3,
          "palette": {"k": "#582f31", "p": "#fff9c7", "r": "#de5641"},
          "pixels": [
            ".kkkkkkkkk.",
            "kkpppppppkk",
            "kpkpppppkpk",
            "kppkrrrkppk",
            "kppprrrpppk",
            "kpppprppppk",
            "kkkkkkkkkkk"
          ]
        }
      ],
      "effects": ["petals"],
      "foreground": [{"prop": "roses", "x": 21, "y": 200}]
    }
  },
  "scenes": {
    "promise": {"set": "postGarden", "distance": 47}
  }
}
```

## 构图

- 画布为 480 × 270，左上为原点，坐标向右、向下增大。中心人物脚底在 (240, 169) 附近，头像上方的对话气泡约在 y = 98。字幕占用 x = 48 至 432、y = 189 至 258。将叙事道具放在字幕上方。近景会围绕人物放大。
- `layers` 按顺序由远及近铺底，其后绘制 `effects`、演员和手中物品，最后覆盖 `foreground`。静态图层缓存到离屏画布。不要把花台、围栏画在演员脸前。
- `prop` 从 Stage 的 `src/art/sprites.ts` 读取，坐标是底边中点，可省略尺寸。常用素材包括 `tree`、`cherry`、`linden`、`oak`、`hedge`、`roses`、`lamp`、`bench`、`gazebo`、`stand`、`hall`、`dormRed`、`dormBlue`、`station`、`desk`、`shelf`、`bakery`、`cafe`。
- `fill` 矩形和 `pixels` 网格以左上角定位。颜色写六位十六进制 RGB，矩形可加两位透明度。`pixels` 中每个符号对应 `palette`，点号留空，`scale` 为正整数。
- 光线 `light` 可选 `day`、`dusk`、`night`、`snow`。同一地点换光线后检查阴影、室内灯光和玻璃反射。

## 图层与动态效果

| 类别 | 绘图名称 |
| --- | --- |
| 远景和地面 | `sky hills city meadow pavement brick wood tatami stone sand snow sea` |
| 运动设施 | `grandstand track cinder gates crowd rail fence tunnel trackStage` |
| 城市和室内 | `wall office runway cinema bookcases steps press shrine noren lodge hut` |
| 装饰和道具 | `clock lanterns lights christmas lottery gelato table lowTable` |
| 环境动态 | `snowfall windowSnow lightsOn sparks waters petals cheers fireworks` |
| 剧情动态 | `jet paperPlane replay raffle` |

机场用 `jet`，在起飞台词加 `takeoff: true`。烟花可用 `burst: true` 把爆发时间对准一句开头。纸飞机和抽奖分别用 `paper: true`、`roll: true`。布景启用 `replay` 时，在 `cue.replayActor` 里指定演员 ID、`cast` 别名或图集目录名。比如 `narita_brian` 默认取校服，`narita-brian-race-outfit` 取决胜服。角色需要有奔跑动作。关屏时设置 `powerOff: true`，此时可省略演员。

## 增加新的绘图能力

1. 先用现有图层、图集或像素网格尝试构图。需要新结构时在 [pixel-sets.js](../assets/pixel-sets.js) 新增绘制函数并登记到 `layers`。用 `box`、`band`、`line`、`oval`、`bevel` 等绘图函数，避免引入剧本专用台词 ID。
2. 动画函数在 [stage-effects.js](../assets/stage-effects.js) 的 `effects` 登记。读取传入的台词和秒数，使用固定种子的随机序列。分段恢复或直接渲染同一帧时画面应一致。演出 JSON 仅存数据。
3. 在真实台词上运行 `--preview`，再用 `--from`、`--to` 导出完整运动过程。新布景逐一检查亮暗、遮挡、走动、前后层，再做全片。
