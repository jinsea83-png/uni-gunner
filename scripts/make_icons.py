#!/usr/bin/env python3
"""택티컬 땅땅 특공대 — 앱 아이콘 생성.

`assets/app-icon.png`(1024~1254px 정사각) 하나로 안드로이드 런처 아이콘을 만든다.

  · mipmap-mdpi/hdpi/xhdpi/xxhdpi/xxxhdpi/ic_launcher.png          48 / 72 / 96 / 144 / 192
  · mipmap-*/ic_launcher_round.png                                 같은 크기, 원형 크롭
  · mipmap-*/ic_launcher_foreground.png (adaptive)                 108 / 162 / 216 / 324 / 432
  · mipmap-anydpi-v26/ic_launcher.xml, ic_launcher_round.xml       adaptive 아이콘 정의
  · values/ic_launcher_background.xml                              배경색(아트 가장자리 색)
  · assets/app-icon-512.png                                        스토어 등록용 512px

Capacitor 템플릿이 만든 기본 아이콘을 덮어쓰고, 템플릿 모양이 달라도 필요한 파일을 새로 만든다.
필요: Pillow
"""
import os
import pathlib
import sys

try:
    from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
except ImportError:  # pragma: no cover
    print("!! Pillow 가 없습니다:  pip install pillow")
    raise SystemExit(2)

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "app-icon.png"
RES = ROOT / "android" / "app" / "src" / "main" / "res"
ANDROID = ROOT / "android"

LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ADAPTIVE = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

ADAPTIVE_XML = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""

COLOR_XML = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">%s</color>
</resources>
"""


def load_src():
    if not SRC.exists():
        print("!! 아이콘 원본이 없습니다:", SRC)
        raise SystemExit(2)
    im = Image.open(SRC).convert("RGB")
    w, h = im.size
    s = min(w, h)
    if w != h:                                  # 정사각이 아니면 가운데를 정사각으로 자른다
        im = im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2))
    return im


def edge_color(im):
    """아이콘 테두리(가장자리 띠)의 평균색 — adaptive 배경색."""
    s = im.size[0]
    px = im.resize((32, 32), Image.LANCZOS).load()
    vals = []
    for i in range(32):
        for x, y in ((i, 0), (i, 31), (0, i), (31, i)):
            vals.append(px[x, y])
    r = sum(v[0] for v in vals) // len(vals)
    g = sum(v[1] for v in vals) // len(vals)
    b = sum(v[2] for v in vals) // len(vals)
    return (r, g, b)


def legacy_icon(im, size, round_icon=False):
    art = im.resize((size, size), Image.LANCZOS).convert("RGBA")
    if not round_icon:
        # 모서리를 살짝 다듬어 둥근 사각형으로 (구형 런처에서도 자연스럽게)
        mask = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).rounded_rectangle(
            (0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * 0.20), fill=255)
        mask = mask.resize((size, size), Image.LANCZOS)
        art.putalpha(mask)
    else:
        mask = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
        mask = mask.resize((size, size), Image.LANCZOS)
        art.putalpha(mask)
    return art


def adaptive_foreground(im, size):
    """108dp 캔버스 — 가운데 80%에 아트, 바깥은 아트를 흐리게 늘린 배경으로 이어 붙인다."""
    bg = im.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(size * 0.045))
    bg = ImageEnhance.Brightness(bg).enhance(0.82).convert("RGBA")
    inner = max(8, int(round(size * 0.80)))
    fg = im.resize((inner, inner), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (inner * 4, inner * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, inner * 4 - 1, inner * 4 - 1), radius=int(inner * 4 * 0.16), fill=255)
    mask = mask.resize((inner, inner), Image.LANCZOS).filter(ImageFilter.GaussianBlur(inner * 0.02))
    bg.paste(fg, ((size - inner) // 2, (size - inner) // 2), mask)
    return bg


def write_png(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG", optimize=True)
    return path


def main():
    if not ANDROID.is_dir():
        print("!! android/ 프로젝트가 없습니다 (npx cap add android 먼저)")
        return 2
    im = load_src()
    col = edge_color(im)
    hexcol = "#%02X%02X%02X" % col
    print("원본:", SRC, im.size, "배경색:", hexcol)

    made = []
    for dens, size in LEGACY.items():
        d = RES / ("mipmap-" + dens)
        made.append(write_png(legacy_icon(im, size), d / "ic_launcher.png"))
        made.append(write_png(legacy_icon(im, size, True), d / "ic_launcher_round.png"))
    for dens, size in ADAPTIVE.items():
        d = RES / ("mipmap-" + dens)
        made.append(write_png(adaptive_foreground(im, size), d / "ic_launcher_foreground.png"))

    anydpi = RES / "mipmap-anydpi-v26"
    anydpi.mkdir(parents=True, exist_ok=True)
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        (anydpi / name).write_text(ADAPTIVE_XML, encoding="utf-8")
        made.append(anydpi / name)

    values = RES / "values"
    values.mkdir(parents=True, exist_ok=True)
    (values / "ic_launcher_background.xml").write_text(COLOR_XML % hexcol, encoding="utf-8")
    made.append(values / "ic_launcher_background.xml")

    store = write_png(im.resize((512, 512), Image.LANCZOS), ROOT / "assets" / "app-icon-512.png")
    made.append(store)

    for p in made:
        print("  ", p.relative_to(ROOT))
    print("아이콘 %d개 생성 완료" % len(made))
    return 0


if __name__ == "__main__":
    sys.exit(main())
