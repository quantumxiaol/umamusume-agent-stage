"""Compare character artwork in the optional anime checkout with the playable Stage roster."""

import argparse
import json
import re
from collections import Counter
from pathlib import Path

from PIL import Image

from chibi_weaver.campus import OUTFITS, STAGE, TOOL, check_base, staff_names
from chibi_weaver.cast import pilots, roster
from chibi_weaver.motions import specs
from chibi_weaver.schemas import Identity, load_yaml_model

DEFAULT = STAGE.parent / "umamusume-anime/characters"
EXTRA = {
    "Trainer": "训练员（已有可扮演身份）",
    "admire_vega_sister": "爱慕织姬的妹妹（剧情插图）",
}


def load(path: Path):
    return json.loads(path.read_text(encoding="utf8"))


def scan(source: Path):
    students, excluded = {}, []
    staff = staff_names(STAGE)
    for folder in sorted(source.iterdir()):
        if not folder.is_dir() or folder.name.startswith("."):
            continue
        files = [
            p for p in folder.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".webp", ".png"}
        ]
        config = folder / "config.json"
        name = load(config).get("name_zh") if config.exists() else ""
        slug = re.sub(r"[._]+", "-", folder.name.lower())
        if slug in staff:
            if files:
                with Image.open(files[0]) as image:
                    image.verify()
            excluded.append((folder.name, name, "教职员" if files else "无图"))
            continue
        if not files:
            excluded.append((folder.name, name or "—", "无图"))
            continue
        if folder.name in EXTRA:
            excluded.append((folder.name, EXTRA[folder.name], "非在校学生"))
            continue
        if slug in students:
            raise ValueError(f"Duplicate source ID: {slug}")
        missing = []
        for prefix, label in (("ZF_", "制服"), ("JSF_", "决胜服")):
            outfit = [
                p for p in files if p.name.startswith(prefix) and not re.match(r"JSF_\d+_", p.name)
            ]
            if not outfit:
                missing.append(label + "参考图")
                continue
            with Image.open(outfit[0]) as image:
                image.verify()
        students[slug] = (name, folder.name, missing)
    return students, excluded


def report(source: Path):
    students, excluded = scan(source)
    names = load(STAGE / "src/game/students.json")
    campus = load(STAGE / "src/game/campus-life.json")
    rooms = campus["rooms"]
    beds = Counter(slug for ids in rooms.values() for slug in ids)
    original = {
        key.removesuffix("-uniform")
        for key in set(pilots.RIGS) | set(roster.landmarks())
        if key.endswith("-uniform")
    }
    old, added, pending = [], [], []
    staff = staff_names(STAGE)
    staff_rows = []
    for slug, name in staff.items():
        folder = slug.replace("-", "_")
        profile = TOOL / "identities" / f"{slug}.yaml"
        bundle = STAGE / "content/characters" / slug
        try:
            identity = load_yaml_model(profile, Identity)
            actor = load(bundle / "actor.json")
            checked, _ = check_base(bundle)
            valid = (
                (folder, name, "教职员") in excluded
                and not beds[slug]
                and slug not in campus["routines"]
                and slug not in names
                and (identity.slug, identity.name, set(identity.outfits)) == (slug, name, {"staff"})
                and (actor["actor_id"], actor["outfit_id"]) == (slug, "staff")
                and checked["passed"]
            )
        except (OSError, ValueError, KeyError):
            valid = False
        if valid:
            staff_rows.append(f"| {name} | `{folder}` | 工作装 | 四向站立、待机、步行 |")
        else:
            pending.append(f"- {name}（`{folder}`）　核对教职员立绘、登记和单套图集")
    total = len(students) + len(excluded)
    excluded = [row for row in excluded if row[0].replace("_", "-") not in staff]
    for slug, (name, folder, issues) in students.items():
        if not name or names.get(slug) != name:
            issues.append("核对登记姓名")
        if beds[slug] != 1 or slug not in campus["routines"]:
            issues.append("核对床位和作息")
        profile = TOOL / "identities" / f"{slug}.yaml"
        if not profile.is_file():
            issues.append("身份档案")
        else:
            identity = load_yaml_model(profile, Identity)
            if (identity.slug, identity.name) != (slug, name):
                issues.append("核对身份档案")
        for look in OUTFITS:
            key = f"{slug}-{look}"
            bundle = STAGE / "content/characters" / key
            if not all((bundle / f).is_file() for f in ("actor.json", "atlas.png", "atlas.json")):
                issues.append(look + " 基础图集")
            else:
                # Earlier bundles carry an English display label and a versioned ID.
                actor = load(bundle / "actor.json")
                actor_id = actor["actor_id"].replace("_", "-")
                outfit_id = actor["outfit_id"].replace("_", "-")
                if (actor_id != key and not actor_id.startswith(key + "-")) or outfit_id != look:
                    issues.append(look + " 图集编号")
            clips = {p.stem for p in (STAGE / "src/art/motions" / key).glob("*.png")}
            if missing := set(specs()) - clips:
                issues.append(look + " 缺 " + "、".join(sorted(missing)))
        if issues:
            pending.append(f"- {name or slug}（`{folder}`）　" + "、".join(issues))
            continue
        room = next(r for r, ids in rooms.items() if slug in ids)
        other = next((names[s] for s in rooms[room] if s != slug), "空床")
        house = "栗东寮" if room.startswith("ritto_") else "美浦寮"
        side = "左" if rooms[room][0] == slug else "右"
        row = f"| {name} | `{folder}` | {house} {room[-3:]} · {side}床 | {other} |"
        (old if slug in original else added).append(row)
    for slug in sorted(names.keys() - students.keys()):
        pending.append(f"- {names[slug]}（`{slug}`）　学园已有，未找到对应的学生立绘目录")

    lines = [
        "# 特雷森学园学生与教职员对照表",
        "",
        (
            f"对照 `umamusume-anime/characters` 下的 {total} 个目录，"
            f"已收录 **{len(old) + len(added)} 位学生** 和 **{len(staff_rows)} 位教职员**，"
            f"待核对 **{len(pending)} 位**。训练员另计。"
        ),
        "",
        "## 教职员",
        "",
        "| 姓名 | 立绘目录 | 服装 | 基础动作 |",
        "| --- | --- | --- | --- |",
        *staff_rows,
        "",
        "按 **C** 扮演，**J** 查看值勤，**V** 找人或跟随。两人在办公室值班，不分配学生床位。",
        "",
        "## 学生",
        "",
        (
            "按 **C** 搜索中文名或原目录名切换身份，点「动作预览」可比较两套服装。"
            "按 **V** 搜索后点选学生，可以看日程、找人或跟随。房号、床位和未明确的住宿安排为游戏设定。"
        ),
        "",
        (
            "同一角色的额外决胜服立绘不重复计人。每位已收录学生均核对两套参考图、中文名、身份档案、"
            f"床位、作息、两套基础图集和每套 {len(specs())} 种动作。"
            "新角色的侧身、背面和动作按正面立绘推定，像素造型简化了服饰细节。"
        ),
        "",
    ]
    for label, rows in (("原有学生", old), ("新增学生", added)):
        lines.extend(
            [
                f"## {label}（{len(rows)}）",
                "",
                "| 学生 | 立绘目录 | 游戏床位 | 室友 |",
                "| --- | --- | --- | --- |",
                *rows,
                "",
            ]
        )
    lines.extend(
        [
            "## 待核对",
            "",
            *(pending or ["有立绘的在校学生已全部收录。"]),
            "",
            "## 其他目录",
            "",
            "| 目录 | 角色 | 原因 |",
            "| --- | --- | --- |",
            *(f"| `{folder}` | {name} | {reason} |" for folder, name, reason in excluded),
            "",
            (
                "在 [ChibiWeaver](../tools/chibi_weaver/README.md) 目录运行 "
                "`uv run python catalog.py` 可重新核对。校验只读取本机素材，不需要模型或网络。"
            ),
        ]
    )
    return "\n".join(lines) + "\n", len(pending)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT)
    parser.add_argument(
        "--output", type=Path, help="Write a Markdown report instead of printing it"
    )
    args = parser.parse_args()
    if not args.source.is_dir():
        parser.error(f"Missing character directory: {args.source}")
    text, pending = report(args.source)
    if args.output:
        args.output.write_text(text, encoding="utf8")
    else:
        print(text, end="")
    return int(bool(pending))


if __name__ == "__main__":
    raise SystemExit(main())
