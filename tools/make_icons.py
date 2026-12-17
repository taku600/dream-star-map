"""アイコンの手本 B（星座の道のり）を 180・192・512 の PNG に書き出す。"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "icons"
SIZES = (180, 192, 512)


def _clamp01(v: float) -> float:
    if v <= 0.0:
        return 0.0
    if v >= 1.0:
        return 1.0
    return v


def _dist_seg(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx = bx - ax
    dy = by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0.0:
        return math.hypot(px - ax, py - ay)
    t = ((px - ax) * dx + (py - ay) * dy) / l2
    if t < 0.0:
        t = 0.0
    elif t > 1.0:
        t = 1.0
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def _blend(r: float, g: float, b: float, cr: float, cg: float, cb: float, a: float) -> tuple[float, float, float]:
    if a <= 0.0:
        return r, g, b
    if a >= 1.0:
        return cr, cg, cb
    inv = 1.0 - a
    return r * inv + cr * a, g * inv + cg * a, b * inv + cb * a


def _build_dashes(ax: float, ay: float, bx: float, by: float, dash: float, gap: float) -> list[tuple[float, float, float, float]]:
    dx = bx - ax
    dy = by - ay
    length = math.hypot(dx, dy)
    ux = dx / length
    uy = dy / length
    segs = []
    pos = 0.0
    step = dash + gap
    while pos < length:
        end = min(pos + dash, length)
        segs.append((ax + ux * pos, ay + uy * pos, ax + ux * end, ay + uy * end))
        pos += step
    return segs


def _encode_png(width: int, height: int, rows: list[bytes]) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = b"".join(b"\x00" + row for row in rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8-bit RGB
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, level=9))
        + chunk(b"IEND", b"")
    )


def render_icon(size: int) -> bytes:
    scale = 180.0 / size
    px = scale

    gold_segs = (
        (38.0, 138.0, 70.0, 112.0),
        (70.0, 112.0, 96.0, 124.0),
        (96.0, 124.0, 120.0, 84.0),
    )
    dash_segs = _build_dashes(120.0, 84.0, 136.0, 62.0, 2.0, 6.0)
    bg_stars = (
        (150.0, 150.0, 1.0, 0.5),
        (30.0, 30.0, 1.0, 0.6),
        (25.0, 100.0, 0.9, 0.5),
    )
    done_stars = (
        (38.0, 138.0),
        (70.0, 112.0),
        (96.0, 124.0),
    )

    hypot = math.hypot
    rows: list[bytes] = []

    for iy in range(size):
        y = (iy + 0.5) * scale
        row = bytearray(size * 3)
        dy_bg = y - 18.0
        dy_dream = y - 52.0
        dy_cur = y - 84.0
        in_gold_y = 80.0 <= y <= 142.0
        in_dash_y = 58.0 <= y <= 88.0
        in_done_y = 104.0 <= y <= 146.0
        in_cur_y = 74.0 <= y <= 94.0
        in_dream_y = 24.0 <= y <= 80.0

        for ix in range(size):
            x = (ix + 0.5) * scale

            # 1. 背景の放射状グラデーション (#2a3670 -> #1f2852 @ 0.45 -> #0f1430)
            t = hypot(x - 126.0, dy_bg) / 198.0
            if t <= 0.45:
                u = t / 0.45
                r = 42.0 + (31.0 - 42.0) * u
                g = 54.0 + (40.0 - 54.0) * u
                b = 112.0 + (82.0 - 112.0) * u
            elif t < 1.0:
                u = (t - 0.45) / 0.55
                r = 31.0 + (15.0 - 31.0) * u
                g = 40.0 + (20.0 - 40.0) * u
                b = 82.0 + (48.0 - 82.0) * u
            else:
                r, g, b = 15.0, 20.0, 48.0

            # 2. 背景の小さな星
            for sx, sy, sr, sop in bg_stars:
                if abs(x - sx) <= sr + px and abs(y - sy) <= sr + px:
                    cov = _clamp01(0.5 - (hypot(x - sx, y - sy) - sr) / px) * sop
                    if cov > 0.0:
                        r, g, b = _blend(r, g, b, 244.0, 238.0, 220.0, cov)

            # 3. かなえた星をつなぐ金の折れ線
            if in_gold_y and 34.0 <= x <= 124.0:
                d = 1e9
                for ax, ay, bx, by in gold_segs:
                    sd = _dist_seg(x, y, ax, ay, bx, by)
                    if sd < d:
                        d = sd
                cov = _clamp01(0.5 - (d - 1.5) / px)
                if cov > 0.0:
                    r, g, b = _blend(r, g, b, 217.0, 184.0, 113.0, cov)

            # 4. 今の星から夢の星へ向かう点線
            if in_dash_y and 116.0 <= x <= 140.0:
                d = 1e9
                for ax, ay, bx, by in dash_segs:
                    sd = _dist_seg(x, y, ax, ay, bx, by)
                    if sd < d:
                        d = sd
                cov = _clamp01(0.5 - (d - 1.2) / px) * 0.45
                if cov > 0.0:
                    r, g, b = _blend(r, g, b, 244.0, 238.0, 220.0, cov)

            # 5. かなえた星3つ (r=6, #f1d78f)
            if in_done_y and 30.0 <= x <= 104.0:
                for sx, sy in done_stars:
                    if abs(x - sx) <= 6.0 + px and abs(y - sy) <= 6.0 + px:
                        cov = _clamp01(0.5 - (hypot(x - sx, y - sy) - 6.0) / px)
                        if cov > 0.0:
                            r, g, b = _blend(r, g, b, 241.0, 215.0, 143.0, cov)

            # 6. 今の星 (120, 84, r=8, #ffffff)
            if in_cur_y and 110.0 <= x <= 130.0:
                cov = _clamp01(0.5 - (hypot(x - 120.0, dy_cur) - 8.0) / px)
                if cov > 0.0:
                    r, g, b = _blend(r, g, b, 255.0, 255.0, 255.0, cov)

            # 7〜9. 夢の星 (142, 52): 光彩(r=26)・金の輪(r=15, w=3)・中心の丸(r=6)
            if in_dream_y and 114.0 <= x <= 170.0:
                dist = hypot(x - 142.0, dy_dream)
                if dist < 26.0:
                    gt = dist / 26.0
                    if gt <= 0.3:
                        u = gt / 0.3
                        gr = 246.0 + (217.0 - 246.0) * u
                        gg = 226.0 + (184.0 - 226.0) * u
                        gb = 168.0 + (113.0 - 168.0) * u
                        ga = 1.0 + (0.55 - 1.0) * u
                    else:
                        u = (gt - 0.3) / 0.7
                        gr, gg, gb = 217.0, 184.0, 113.0
                        ga = 0.55 * (1.0 - u)
                    r, g, b = _blend(r, g, b, gr, gg, gb, ga)

                ring_cov = _clamp01(0.5 - (abs(dist - 15.0) - 1.5) / px)
                if ring_cov > 0.0:
                    r, g, b = _blend(r, g, b, 217.0, 184.0, 113.0, ring_cov)

                core_cov = _clamp01(0.5 - (dist - 6.0) / px)
                if core_cov > 0.0:
                    r, g, b = _blend(r, g, b, 241.0, 215.0, 143.0, core_cov)

            idx = ix * 3
            row[idx] = int(r + 0.5)
            row[idx + 1] = int(g + 0.5)
            row[idx + 2] = int(b + 0.5)
        rows.append(bytes(row))

    return _encode_png(size, size, rows)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in SIZES:
        out = OUT_DIR / f"icon-{size}.png"
        out.write_bytes(render_icon(size))
        print(f"Wrote {out} ({size}x{size})")


if __name__ == "__main__":
    main()
