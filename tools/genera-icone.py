#!/usr/bin/env python3
"""
Genera le icone PNG dell'estensione (16, 32, 48, 128 px) senza dipendenze.

Disegno: quadrato rosso arrotondato, triangolo "play" bianco e una barra
diagonale scura con bordo bianco (= video bloccato). Lo stesso disegno è in
icons/icon.svg, utile se vuoi modificarlo con un editor grafico.

Uso:  python3 tools/genera-icone.py
"""
import math
import os
import struct
import zlib

SIZES = (16, 32, 48, 128)
SUPERSAMPLE = 4  # campioni per lato per pixel (antialiasing)

RED = (214, 40, 40)
WHITE = (255, 255, 255)
DARK = (27, 27, 27)


def in_rounded_rect(x, y, margin=0.04, radius=0.22):
    lo, hi = margin, 1 - margin
    if not (lo <= x <= hi and lo <= y <= hi):
        return False
    cx = min(max(x, lo + radius), hi - radius)
    cy = min(max(y, lo + radius), hi - radius)
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2


def in_triangle(x, y, a=(0.37, 0.27), b=(0.37, 0.73), c=(0.76, 0.5)):
    def sign(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])

    p = (x, y)
    d1, d2, d3 = sign(p, a, b), sign(p, b, c), sign(p, c, a)
    has_neg = d1 < 0 or d2 < 0 or d3 < 0
    has_pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (has_neg and has_pos)


def dist_to_slash(x, y, p=(0.2, 0.2), q=(0.8, 0.8)):
    px, py = q[0] - p[0], q[1] - p[1]
    t = max(0.0, min(1.0, ((x - p[0]) * px + (y - p[1]) * py) / (px * px + py * py)))
    return math.hypot(x - (p[0] + t * px), y - (p[1] + t * py))


def color_at(x, y):
    """Colore RGBA del punto (x, y) in coordinate 0..1."""
    if not in_rounded_rect(x, y):
        return (0, 0, 0, 0)
    d = dist_to_slash(x, y)
    if d <= 0.05:
        return DARK + (255,)
    if d <= 0.09:
        return WHITE + (255,)
    if in_triangle(x, y):
        return WHITE + (255,)
    return RED + (255,)


def render(size):
    rows = []
    n = SUPERSAMPLE
    for py in range(size):
        row = bytearray([0])  # filtro PNG "None"
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(n):
                for sx in range(n):
                    r, g, b, a = color_at((px + (sx + 0.5) / n) / size, (py + (sy + 0.5) / n) / size)
                    acc[0] += r * a
                    acc[1] += g * a
                    acc[2] += b * a
                    acc[3] += a
            alpha = acc[3]
            if alpha:
                row += bytes((acc[0] // alpha, acc[1] // alpha, acc[2] // alpha, alpha // (n * n)))
            else:
                row += bytes((0, 0, 0, 0))
        rows.append(bytes(row))
    return b"".join(rows)


def png(size, raw):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8 bit, RGBA
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main():
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in SIZES:
        path = os.path.join(out_dir, f"icon{size}.png")
        with open(path, "wb") as f:
            f.write(png(size, render(size)))
        print("Creato", os.path.normpath(path))


if __name__ == "__main__":
    main()
