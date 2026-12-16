# ChibiWeaver · 角色制作

来自同作者的 chibi_weaver（36353be）。保留角色制作命令、约束、示例、测试及技能。角色包统一存放在 ../../content/characters/。旧地图实验和浏览器演示不参与本工具构建。

在本目录用 Python 3.12 和 uv 运行工具。

```sh
uv sync --locked
uv run pytest
uv run chibiweaver --help
uv run chibiweaver validate-spec examples/admire_vega/visual.uniform.yaml --motion examples/motions/stand-4dir.yaml --profile profiles/pixel_64.yaml
```

制作流程见 [chibi-sprite](skills/chibi-sprite/SKILL.md)，数据格式见 [runtime](docs/runtime.md)。先在 output/ 试打包。游戏使用同名的 uniform 与 race-outfit 两个角色包，在 ../../src/game/students.json 登记标识与中文名。更新后回项目根目录执行 pnpm check。

本工具与示例属于非官方、非商业粉丝项目。示例角色和作品相关权利归原权利人所有，参见项目根目录声明。
