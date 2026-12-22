#!/usr/bin/env python3
"""
ReadBible Kids — 3-Layer Asset Pipeline
Converts 1:1 high-res masters into lightweight 512px WebP assets + auto-generates asset-registry.json.

Usage:
  python Kids/scripts/build-kids-assets.py

Input:
  Kids/masters/bg/{slug}.{jpg,png,webp}    -> Kids/assets/bg/{slug}.webp (512px WebP)
  Kids/masters/char/{slug}.{jpg,png,webp}  -> Kids/assets/char/{slug}.webp (512px transparent WebP cutout)
  Kids/assets/prop/{slug}.svg              -> kept as-is, registered in asset-registry.json

Output:
  Kids/data/asset-registry.json
"""

from collections import deque
from pathlib import Path
import json
import sys

try:
    from PIL import Image
except ImportError:
    print("Error: Pillow (PIL) is required. Install with: pip install Pillow", file=sys.stderr)
    sys.exit(1)

KIDS_DIR = Path(__file__).resolve().parent.parent
MASTERS_BG = KIDS_DIR / "masters" / "bg"
MASTERS_CHAR = KIDS_DIR / "masters" / "char"
ASSETS_BG = KIDS_DIR / "assets" / "bg"
ASSETS_CHAR = KIDS_DIR / "assets" / "char"
ASSETS_PROP = KIDS_DIR / "assets" / "prop"
DATA_DIR = KIDS_DIR / "data"

CARD_SIZE = 512
IMG_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

# Friendly Korean labels for known asset slugs
KNOWN_LABELS = {
    "bg_field": "유대 들판 · 목초지",
    "bg_mount_sinai": "시내산 · 광야",
    "bg_sea_galilee": "갈릴리 호수",
    "bg_temple": "예루살렘 성전",
    "bg_night_sky": "별이 빛나는 밤하늘",
    "bg_palace": "왕궁",
    "bg_indoor": "따뜻한 실내",
    "char_david_shepherd": "목동 다윗",
    "char_moses": "모세",
    "char_jesus": "예수님",
    "char_noah": "노아",
    "char_daniel": "다니엘",
    "char_paul": "바울",
    "char_common_child": "공용 어린이",
    "char_common_king": "공용 왕",
    "char_common_prophet": "공용 선지자",
    "char_common_disciple": "공용 제자",
    "char_common_angel": "공용 천사",
    "prop_five_stones": "물매와 돌 다섯 개",
    "prop_two_tablets": "십계명 두 돌판",
    "prop_ark": "노아의 방주",
    "prop_rainbow": "언약의 무지개",
    "prop_lamb": "어린 양",
    "prop_loaves_fish": "오병이어",
    "prop_cross": "십자가",
    "prop_lamp": "등불",
}


def remove_white_bg_rgba(im: Image.Image) -> Image.Image:
    """Flood-fill remove solid white outer background (#FFFFFF) with soft 1px anti-alias feather."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # If image already has meaningful transparency, preserve it as-is
    alpha_extrema = rgba.getchannel("A").getextrema()
    if alpha_extrema[0] < 250:
        return rgba

    vis = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    def is_bg(r, g, b):
        return r >= 238 and g >= 238 and b >= 238 and (max(r, g, b) - min(r, g, b)) <= 16

    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or vis[y][x]:
            continue
        r, g, b, _ = px[x, y]
        if is_bg(r, g, b):
            vis[y][x] = True
            px[x, y] = (r, g, b, 0)
            q.append((x + 1, y))
            q.append((x - 1, y))
            q.append((x, y + 1))
            q.append((x, y - 1))

    # Soft 1px feather along transparent border to eliminate white halo
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r >= 215 and g >= 215 and b >= 215:
                if any(px[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    lum = (r + g + b) / 3.0
                    new_a = int(max(0, min(255, (250.0 - lum) * 6.0)))
                    px[x, y] = (r, g, b, new_a)
    return rgba


def build_bg_assets():
    ASSETS_BG.mkdir(parents=True, exist_ok=True)
    if MASTERS_BG.exists():
        for src in sorted(MASTERS_BG.iterdir()):
            if src.suffix.lower() not in IMG_EXTS:
                continue
            slug = src.stem
            dst = ASSETS_BG / f"{slug}.webp"
            im = Image.open(src).convert("RGB")
            im512 = im.resize((CARD_SIZE, CARD_SIZE), Image.LANCZOS)
            im512.save(dst, "WEBP", quality=80, method=6)
            print(f"[bg]   {src.name} -> {dst.name} ({dst.stat().st_size:,} bytes)")


def build_char_assets():
    ASSETS_CHAR.mkdir(parents=True, exist_ok=True)
    if MASTERS_CHAR.exists():
        for src in sorted(MASTERS_CHAR.iterdir()):
            if src.suffix.lower() not in IMG_EXTS:
                continue
            slug = src.stem
            dst = ASSETS_CHAR / f"{slug}.webp"
            im = Image.open(src)
            cutout = remove_white_bg_rgba(im)
            im512 = cutout.resize((CARD_SIZE, CARD_SIZE), Image.LANCZOS)
            im512.save(dst, "WEBP", quality=82, method=6)
            print(f"[char] {src.name} -> {dst.name} ({dst.stat().st_size:,} bytes)")


def write_registry():
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    def collect(folder: Path, ext: str, rel_prefix: str):
        items = []
        if not folder.exists():
            return items
        for f in sorted(folder.iterdir()):
            if f.suffix.lower() != ext:
                continue
            slug = f.stem
            items.append({
                "id": slug,
                "label": KNOWN_LABELS.get(slug, slug),
                "path": f"{rel_prefix}/{f.name}",
                "bytes": f.stat().st_size,
            })
        return items

    registry = {
        "version": 1,
        "cardSize": CARD_SIZE,
        "fallbacks": {
            "bg": "bg_field",
            "char": "char_common_child",
            "prop": "prop_lamb",
        },
        "bg": collect(ASSETS_BG, ".webp", "Kids/assets/bg"),
        "char": collect(ASSETS_CHAR, ".webp", "Kids/assets/char"),
        "prop": collect(ASSETS_PROP, ".svg", "Kids/assets/prop"),
    }
    total_bytes = sum(x["bytes"] for k in ("bg", "char", "prop") for x in registry[k])
    registry["totalBytes"] = total_bytes

    out_path = DATA_DIR / "asset-registry.json"
    out_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[reg]  Wrote {out_path} ({len(registry['bg'])} bg, {len(registry['char'])} char, {len(registry['prop'])} prop, total {total_bytes / 1024:.1f} KB)")


if __name__ == "__main__":
    build_bg_assets()
    build_char_assets()
    write_registry()
