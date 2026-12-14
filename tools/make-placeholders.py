#!/usr/bin/env python3
"""生成 4 张占位照片（photos/0.jpg ~ photos/3.jpg）。

仓库里的照片全部由本脚本生成，不含任何真人、真实地点或第三方素材，
因此可以安全地随开源仓库分发。二次开发时：

    * 换成自己的照片 —— 直接用同名文件覆盖 photos/0.jpg ~ photos/3.jpg 即可；
    * 换占位风格   —— 改下面的 THEMES 后重新运行本脚本。

用法（在项目根目录执行）：

    python tools/make-placeholders.py

依赖：Pillow、numpy（仅生成占位图时需要，运行贺卡本身不需要）。
输出固定随机种子，重复运行得到逐字节相同的文件。
"""
from __future__ import annotations

import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "photos"

W, H = 960, 540          # 与示例照片一致的横构图
SS = 2                   # 超采样倍数：先画 2 倍再缩小，得到平滑边缘
SEED = 20261225          # 固定种子，保证可复现

# 四张占位图的主题。配色取自 presets.js 中对应拍立得的渐变，
# 这样占位图与站点夜空氛围一致，示例效果不违和。
THEMES = [
    {
        "name": "first-snow",
        "stops": ["#0d1b3e", "#243b6b", "#5c4b7d"],
        "glow": [(0.30, 0.22, 0.42, (150, 190, 255), 0.30)],
        "flakes": 26, "stars": 40, "beams": 0, "bubbles": 0,
    },
    {
        "name": "warm-cocoa",
        "stops": ["#2b1829", "#562b44", "#8c4f5e"],
        "glow": [(0.62, 0.68, 0.46, (255, 196, 150), 0.34)],
        "flakes": 0, "stars": 24, "beams": 0, "bubbles": 18,
    },
    {
        "name": "starlight-walk",
        "stops": ["#0f2027", "#203a43", "#2c5364"],
        "glow": [(0.50, 0.30, 0.36, (170, 225, 235), 0.26)],
        "flakes": 0, "stars": 70, "beams": 3, "bubbles": 0,
    },
    {
        "name": "christmas-wish",
        "stops": ["#1a1438", "#37255c", "#734b6d"],
        "glow": [(0.70, 0.26, 0.40, (236, 200, 255), 0.28)],
        "flakes": 16, "stars": 60, "beams": 0, "bubbles": 0,
    },
]


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def vertical_gradient(stops: list[str], w: int, h: int) -> np.ndarray:
    """三段纵向渐变，返回 float32 的 (h, w, 3)。"""
    cols = [np.array(hex_rgb(s), dtype=np.float32) for s in stops]
    y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    top = cols[0][None, :] * (1 - y) + cols[1][None, :] * y
    mid = cols[1][None, :] * (1 - y) + cols[2][None, :] * y
    # 前 55% 用 top→mid，后 45% 用 mid→bottom，衔接处连续
    blend = np.clip((y - 0.45) / 0.20, 0.0, 1.0)
    col = top * (1 - blend) + mid * blend
    return np.repeat(col[:, None, :], w, axis=1)


def add_glow(base: np.ndarray, cx: float, cy: float, radius: float,
             color: tuple[int, int, int], strength: float) -> np.ndarray:
    """叠加一个径向柔光。cx / cy / radius 为 0~1 的相对坐标。"""
    h, w, _ = base.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    px, py, pr = cx * w, cy * h, radius * max(w, h)
    dist = np.sqrt((xx - px) ** 2 + (yy - py) ** 2) / pr
    falloff = np.clip(1.0 - dist, 0.0, 1.0) ** 2.2
    tint = np.array(color, dtype=np.float32)[None, None, :]
    return base + (tint - base) * (falloff[:, :, None] * strength)


def draw_flake(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float,
               color: tuple[int, int, int, int], width: int) -> None:
    """六瓣雪花：每瓣一条主干 + 两层 V 形分叉。"""
    for arm in range(6):
        ang = arm * math.pi / 3
        ex, ey = cx + math.cos(ang) * r, cy + math.sin(ang) * r
        draw.line([(cx, cy), (ex, ey)], fill=color, width=width)
        for node, scale in ((0.42, 0.34), (0.70, 0.24)):
            bx, by = cx + math.cos(ang) * r * node, cy + math.sin(ang) * r * node
            for side in (-1, 1):
                bang = ang + side * math.pi / 3
                draw.line([(bx, by), (bx + math.cos(bang) * r * scale,
                                      by + math.sin(bang) * r * scale)],
                          fill=color, width=max(1, width - 1))


def draw_spark(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float,
               color: tuple[int, int, int, int]) -> None:
    """四角星芒 + 中心亮点。"""
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
    for ang in (0, math.pi / 2):
        dx, dy = math.cos(ang) * r * 3.4, math.sin(ang) * r * 3.4
        draw.line([(cx - dx, cy - dy), (cx + dx, cy + dy)],
                  fill=color, width=max(1, int(r * 0.7)))


def render(theme: dict, rng: random.Random) -> Image.Image:
    w, h = W * SS, H * SS

    # 1) 渐变背景 + 柔光
    base = vertical_gradient(theme["stops"], w, h)
    for cx, cy, radius, color, strength in theme["glow"]:
        base = add_glow(base, cx, cy, radius, color, strength)

    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    # 2) 竖向光柱（路灯感）
    if theme["beams"]:
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        for _ in range(theme["beams"]):
            bx = rng.uniform(0.12, 0.88) * w
            top = rng.uniform(0.0, 0.25) * h
            spread = rng.uniform(26, 54) * SS
            ld.polygon([(bx - spread * 0.25, top), (bx + spread * 0.25, top),
                        (bx + spread, h), (bx - spread, h)],
                       fill=(214, 240, 250, 30))
        img = Image.alpha_composite(img, layer.filter(ImageFilter.GaussianBlur(18 * SS)))

    # 3) 暖色气泡（热气感）
    if theme["bubbles"]:
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        for _ in range(theme["bubbles"]):
            bx, by = rng.uniform(0.08, 0.92) * w, rng.uniform(0.20, 0.98) * h
            br = rng.uniform(14, 46) * SS
            alpha = int(rng.uniform(16, 46))
            ld.ellipse([bx - br, by - br, bx + br, by + br],
                       fill=(255, 214, 186, alpha))
        img = Image.alpha_composite(img, layer.filter(ImageFilter.GaussianBlur(10 * SS)))

    # 4) 星点
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for _ in range(theme["stars"]):
        sx, sy = rng.uniform(0, 1) * w, rng.uniform(0, 0.82) * h
        sr = rng.uniform(1.0, 2.6) * SS
        alpha = int(rng.uniform(110, 235))
        if rng.random() < 0.16:
            draw_spark(ld, sx, sy, sr * 1.1, (255, 248, 228, alpha))
        else:
            ld.ellipse([sx - sr, sy - sr, sx + sr, sy + sr],
                       fill=(235, 242, 255, alpha))
    img = Image.alpha_composite(img, layer)

    # 5) 雪花
    if theme["flakes"]:
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        for _ in range(theme["flakes"]):
            fx, fy = rng.uniform(0.04, 0.96) * w, rng.uniform(0.06, 0.94) * h
            fr = rng.uniform(10, 30) * SS
            alpha = int(rng.uniform(120, 220))
            draw_flake(ld, fx, fy, fr, (240, 247, 255, alpha), max(2, int(fr * 0.09)))
        img = Image.alpha_composite(img, layer.filter(ImageFilter.GaussianBlur(0.6 * SS)))

    # 6) 暗角
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx, ny = (xx / w - 0.5) * 2, (yy / h - 0.5) * 2
    vignette = 1.0 - 0.30 * np.clip(np.sqrt(nx ** 2 + ny ** 2) - 0.55, 0, 1) ** 1.6
    arr = np.asarray(img.convert("RGB"), dtype=np.float32) * vignette[:, :, None]

    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
    return out.resize((W, H), Image.LANCZOS)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for index, theme in enumerate(THEMES):
        rng = random.Random(SEED + index)          # 每张独立但固定的随机序列
        path = OUT / f"{index}.jpg"
        render(theme, rng).save(path, "JPEG", quality=88, optimize=True)
        print(f"已生成 {path.relative_to(ROOT)}  ({theme['name']}, "
              f"{path.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
