#!/usr/bin/env python3
"""Draw the admindash4 favicon and save it.

Design (unique to this dashboard, drawn from scratch — no copied art):
a deep-indigo rounded square, like a tiny app window, holding a
miniature dashboard: two small panels on the top row (the right one
cyan, the accent colour) and one wide panel along the bottom, plus a
small amber dot in the corner — the "you have a new post" light.

Outputs (into frontend/static/, which build.mjs copies into dist/):
  * favicon.ico  — 16/32/48/64 px, served at /static/favicon.ico
    (and at /favicon.ico via the main.rs route)
  * apple-touch-icon.png — 180x180 for iOS home-screen bookmarks

Re-run any time: `python3 scripts/make-favicon.py`.
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "..", "frontend", "static")

SIZE = 512


def draw(size: int) -> Image.Image:
    """Draw the mark at `size` px (drawn big, then downscaled by ICO/PNG)."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size / 512.0  # scale factor for every coordinate below

    def r(x):
        return x * s

    # --- background: rounded square, indigo -> violet gradient --------
    # PIL has no gradient fill, so paint it as horizontal bands.
    top = (23, 18, 64)       # #171240 deep indigo
    bottom = (91, 75, 196)   # #5b4bc4 violet
    for y in range(size):
        t = y / max(size - 1, 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (size, y)], fill=c + (255,))

    # Round the corners by punching transparent corners out.
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(r(112)), fill=255)
    img.putalpha(mask)

    # --- the dashboard glyph ------------------------------------------
    # Two small panels top, one wide panel bottom, all white with
    # different opacities; the top-right panel is the cyan accent.
    white = (255, 255, 255)
    d.rounded_rectangle([r(96), r(96), r(248), r(248)], radius=int(r(36)),
                        fill=white + (235,))
    d.rounded_rectangle([r(264), r(96), r(416), r(248)], radius=int(r(36)),
                        fill=(56, 189, 248, 255))  # cyan accent
    d.rounded_rectangle([r(96), r(264), r(416), r(416)], radius=int(r(36)),
                        fill=white + (150,))
    # A thin white "text" line inside the wide panel.
    d.rounded_rectangle([r(128), r(304), r(320), r(328)], radius=int(r(12)),
                        fill=white + (235,))
    d.rounded_rectangle([r(128), r(344), r(256), r(368)], radius=int(r(12)),
                        fill=white + (160,))
    # Amber notification dot, top-right corner.
    d.ellipse([r(384), r(64), r(448), r(128)], fill=(245, 158, 11, 255))
    return img


def main() -> None:
    os.makedirs(STATIC, exist_ok=True)
    big = draw(512)
    ico_path = os.path.join(STATIC, "favicon.ico")
    big.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    touch = draw(180)
    touch.save(os.path.join(STATIC, "apple-touch-icon.png"), format="PNG")
    print(f"wrote {ico_path} ({os.path.getsize(ico_path)} bytes)")
    print(f"wrote {os.path.join(STATIC, 'apple-touch-icon.png')}")


if __name__ == "__main__":
    main()




