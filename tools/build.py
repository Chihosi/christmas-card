#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
星光圣诞贺卡 · 可复现构建（仅标准库）

  python tools/build.py

输入：仓库根目录（运行必需文件，见 RUNTIME_FILES / RUNTIME_DIRS）
输出：dist/christmas-card/        离线分发包（可直接压缩发送）
      dist/christmas-card.zip    同一份内容的压缩包
      dist/MANIFEST.json         文件清单与 SHA-256

打包规则：
  * 只收「运行必需」文件，仓库自身的 tests/ tools/ docs/ README 等不进分发包；
  * photos/ 只收 card-config.js 里登记过的图片，未登记的孤儿文件会被排除并列出；
  * vendor/ 全量收录（含 three.js 的 LICENSE —— MIT 要求许可随分发保留）；
  * ZIP 内时间戳固定，重复构建得到逐字节相同的产物。
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = DIST / "christmas-card"
ZIP = DIST / "christmas-card.zip"
MANIFEST = DIST / "MANIFEST.json"
ZIP_LABEL = "christmas-card"
FIXED_TIME = (2026, 1, 1, 0, 0, 0)

# 运行必需的单文件（相对仓库根）
RUNTIME_FILES = [
    "index.html", "editor.html", "card-config.js",
    "app.js", "audio.js", "envelope-material.js", "island.js", "materials.js",
    "ornaments.js", "parade-fireworks.js", "presets.js", "reindeer.js", "styles.css",
    "serve.ps1", "serve.py", "stop-server.ps1",
    "start.bat", "编辑贺卡.bat", "停止服务.bat",
    "LICENSE",
]

# 运行必需的目录（全量收录）
RUNTIME_DIRS = ["vendor"]

# 只收已登记照片的目录
PHOTO_DIR = "photos"

USAGE = """# 星光圣诞贺卡 · 离线分发包使用说明

本目录由 `python tools/build.py` 生成，包含运行贺卡所需的全部文件。

## 启动与停止

- Windows：双击 `start.bat` 看贺卡；双击 `编辑贺卡.bat` 改文案、音乐、照片。
- 浏览器会自动打开 `http://127.0.0.1:8766/`。
  **不要直接双击 `index.html`**：页面使用 ES module，浏览器在 `file://` 下会拦截。
- 停止：关闭黑色命令行窗口；或双击 `停止服务.bat`（按 8766 端口精准结束，未运行时不报错）。
- macOS / Linux：在本目录执行 `python3 serve.py`，再打开终端里提示的地址。
- 端口固定为 **8766**，写在 `serve.ps1`、`serve.py`、`start.bat`、`编辑贺卡.bat`、`stop-server.ps1`。
  如需改端口，须同时修改这 5 处。

## 定制内容放在哪里

| 内容 | 位置 |
|---|---|
| 文案 / 称呼 / 纪念日 / 登顶烟花文字 | `card-config.js`，或用编辑台可视化修改 |
| 4 张拍立得照片 | `photos/0.jpg` ~ `photos/3.jpg`，路径登记在 `card-config.js` 的 `polaroids[].photo` |
| 背景音乐 | 根目录 `bgm.mp3`（或 `bgm.<扩展名>`），并在 `card-config.js` 的 `bgm` 填路径 |

改完保存后刷新页面即可生效：配置内容变化会让程序忽略旧的浏览器本地状态。
仓库自带的文案与照片都是示例数据，请替换成你自己的内容。

## 数据与隐私

- 进度、收藏、上传的媒体只存在**本机浏览器** localStorage / IndexedDB，不随包分发、不跨设备。
- 本包**未加密**。若内容属于私人信件或照片，请只点对点发送，不要上传到公开网盘或网站。
- 备份：直接复制整个文件夹。迁移到新电脑时，浏览器本地进度不会跟随。

## 背景音乐

分发包**不含任何音频文件**，默认使用页面内置的程序化钢琴曲。
想用自己的音乐：把音频放到本目录并命名为 `bgm.mp3`，再把 `card-config.js` 的 `bgm` 改成 `"./bgm.mp3"`。
请只使用你自己录制、已获授权或明确可自由使用的音频。

## 已知限制

1. `index.html` 保留 3 个 Google Fonts 外链（非阻塞加载，断网自动降级为系统字体）。
   如需严格零外网，移除 `<head>` 中那 3 行 `<link>` 即可。
2. `serve.py` 绑定 `0.0.0.0` / `::`，会枚举并打印局域网 IP；`serve.ps1` 只绑定 `127.0.0.1`。
   走 Python 路径时，同一 Wi-Fi 内其他设备可能访问到贺卡内容。
3. `app.js` 为单类模块，职责耦合；`serve.py` 与 `serve.ps1` 双实现并存。

## 烟花特效

- 麋鹿巡游与登顶时播放分层烟花：升空拖尾 + 火箭头光晕 → 中心爆闪光晕 + 冲击波细环 →
  主体轮廓 / 环形飞散火星 / 星尘三层粒子；颜色由白热渐变到本色，再冷却为琥珀余烬。
- 爆型含球形 / 环形 / 双环 / 螺旋 / 柳枝五种，节奏为「疏 → 密 → 三连发 → 大齐放」。
- 登顶后依次炸开并拼出的文字由 `card-config.js` 的 `finaleText` 决定；
  底部「重看登顶」可无限次重播：盘旋登顶的 9 秒里同步播放与开场完全相同的整套巡游烟花
  （同一编排谱 / 同一视觉参数 / 同一触发时刻），树顶定格后才是文字烟花。
- 文字烟花采用「整句统一时序」：所有字依次炸开后，先等最后一个字完全成形，整句话完整
  停留约 2.2 秒，再由全部字一起淡出消失；先炸开的字不会在整句拼完前被清除。
  整句完整拼出的瞬间所有字齐放一次并伴随收束和弦。
- 光晕贴图为程序化生成，全部特效离线渲染，不产生任何外网请求。

## 回归测试

    node tests/run-tests.mjs

覆盖 JS 语法、配置合并、文字烟花逻辑与性能、安全静态断言、资源完整性、烟花视觉增强、
烟花节奏场景、登顶回放烟花同步一致性、文字完整呈现时序、窄屏拍立得版式共 10 组。
"""


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def registered_photos() -> set[str]:
    """读取 card-config.js 里登记的照片路径（photos/xxx）。"""
    text = (ROOT / "card-config.js").read_text(encoding="utf-8")
    found = set()
    for m in re.finditer(r'"photo"\s*:\s*"([^"]+)"', text):
        rel = m.group(1).strip()
        if rel:
            found.add(rel.lstrip("./"))
    return found


def main() -> int:
    missing = [f for f in RUNTIME_FILES if not (ROOT / f).is_file()]
    if missing:
        raise SystemExit("缺少运行必需文件: " + ", ".join(missing))

    registered = registered_photos()
    DIST.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    excluded: list[str] = []
    files: list[tuple[str, bytes]] = []

    def take(rel: str) -> None:
        data = (ROOT / rel).read_bytes()
        target = OUT / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)          # 二进制写入，避免 Windows 把 \n 转成 \r\n
        files.append((rel, data))

    for rel in RUNTIME_FILES:
        take(rel)

    for d in RUNTIME_DIRS:
        for src in sorted((ROOT / d).rglob("*")):
            if src.is_file():
                take(src.relative_to(ROOT).as_posix())

    photo_dir = ROOT / PHOTO_DIR
    if photo_dir.is_dir():
        for src in sorted(photo_dir.iterdir()):
            if not src.is_file():
                continue
            rel = src.relative_to(ROOT).as_posix()
            if rel in registered:
                take(rel)
            else:
                excluded.append(rel + "  (未在 card-config.js 登记)")

    # 使用说明随包分发
    usage_bytes = USAGE.encode("utf-8")
    (OUT / "使用说明.md").write_bytes(usage_bytes)
    files.append(("使用说明.md", usage_bytes))
    files.sort(key=lambda x: x[0])

    manifest = {
        "source": "repository root",
        "file_count": len(files),
        "total_bytes": sum(len(d) for _, d in files),
        "excluded": excluded,
        "registered_photos": sorted(registered),
        "files": [
            {"path": rel, "bytes": len(data), "sha256": sha256(data)}
            for rel, data in files
        ],
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    if ZIP.exists():
        ZIP.unlink()
    with zipfile.ZipFile(ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel, data in files:
            info = zipfile.ZipInfo(f"{ZIP_LABEL}/{rel}", date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, data)
    with zipfile.ZipFile(ZIP) as z:
        crc_bad = z.testzip()
        zip_entries = len(z.namelist())

    print("检查项                       实测")
    print("-" * 58)
    print(f"打包文件                     {len(files)} 个")
    print(f"字节合计                     {manifest['total_bytes']} B")
    print(f"排除项                       {len(excluded)} 个: " + (", ".join(excluded) or "无"))
    print(f"已登记照片                   {len(registered)} 张")
    print(f"ZIP 条目                     {zip_entries}")
    print(f"ZIP 体积                     {ZIP.stat().st_size} B")
    print(f"ZIP CRC                      {'OK' if crc_bad is None else 'BAD: ' + str(crc_bad)}")
    print(f"MANIFEST                     {MANIFEST.relative_to(ROOT)}")
    print("-" * 58)
    return 0 if crc_bad is None else 1


if __name__ == "__main__":
    raise SystemExit(main())
