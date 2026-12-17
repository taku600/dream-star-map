"""d3-celestial のデータから js/data/constellations.js を生成する。"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "tools" / "d3-celestial"
OUT_FILE = ROOT / "js" / "data" / "constellations.js"

POLARIS = {
    "id": "POLARIS",
    "ja": "北極星",
    "stars": [[37.95, 89.26]],
    "lines": [],
}


def load_star_buckets(path: Path) -> dict[int, list[tuple[float, float, float]]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    buckets: dict[int, list[tuple[float, float, float]]] = {}
    for feat in data["features"]:
        ra, dec = feat["geometry"]["coordinates"]
        mag = float(feat["properties"]["mag"])
        b = int(math.floor(dec))
        buckets.setdefault(b, []).append((float(ra), float(dec), mag))
    return buckets


def find_mag(
    ra: float, dec: float, buckets: dict[int, list[tuple[float, float, float]]]
) -> float:
    b = int(math.floor(dec))
    best_dist = float("inf")
    best_mag = 99.0
    for key in (b - 1, b, b + 1):
        for s_ra, s_dec, s_mag in buckets.get(key, ()):
            dra = abs(s_ra - ra)
            if dra > 180.0:
                dra = 360.0 - dra
            ddec = abs(s_dec - dec)
            if dra <= 0.01 and ddec <= 0.01:
                dist = math.hypot(dra, ddec)
                if dist < best_dist or (dist == best_dist and s_mag < best_mag):
                    best_dist = dist
                    best_mag = s_mag
    return best_mag


def build() -> list[dict]:
    meta_data = json.loads((SRC_DIR / "constellations.json").read_text(encoding="utf-8"))
    meta: dict[str, dict] = {}
    for feat in meta_data["features"]:
        cid = feat["id"]
        if cid == "Ser":
            continue
        props = feat["properties"]
        meta[cid] = {
            "ja": props["ja"],
            "rank": int(props["rank"]),
        }

    buckets = load_star_buckets(SRC_DIR / "stars.6.json")
    lines_data = json.loads(
        (SRC_DIR / "constellations.lines.json").read_text(encoding="utf-8")
    )

    result = []
    for feat in lines_data["features"]:
        cid = feat["id"]
        if cid == "Ser":
            continue
        info = meta[cid]

        stars: list[list[float]] = []
        coord_to_idx: dict[tuple[float, float], int] = {}
        lines: list[list[int]] = []
        seen_edges: set[tuple[int, int]] = set()

        for segment in feat["geometry"]["coordinates"]:
            prev_idx: int | None = None
            for pt in segment:
                ra, dec = float(pt[0]), float(pt[1])
                key = (ra, dec)
                idx = coord_to_idx.get(key)
                if idx is None:
                    idx = len(stars)
                    coord_to_idx[key] = idx
                    stars.append([ra, dec])
                if prev_idx is not None and prev_idx != idx:
                    edge = (min(prev_idx, idx), max(prev_idx, idx))
                    if edge not in seen_edges:
                        seen_edges.add(edge)
                        lines.append([prev_idx, idx])
                prev_idx = idx

        mags = [find_mag(ra, dec, buckets) for ra, dec in stars]
        brightest_idx = min(range(len(stars)), key=lambda i: mags[i])

        order = [i for i in range(len(stars)) if i != brightest_idx] + [brightest_idx]
        remap = {old_i: new_i for new_i, old_i in enumerate(order)}
        reordered_stars = [stars[i] for i in order]
        reordered_lines = [[remap[a], remap[b]] for a, b in lines]

        result.append(
            {
                "id": cid,
                "ja": info["ja"],
                "rank": info["rank"],
                "stars": reordered_stars,
                "lines": reordered_lines,
            }
        )

    return result


def main() -> None:
    constellations = build()
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    header = (
        "// tools/make_constellations.py で自動生成（手で直さない）\n"
        "// 元データ: d3-celestial (BSD-3-Clause)\n\n"
    )
    body = (
        f"export const POLARIS = {json.dumps(POLARIS, ensure_ascii=False)};\n\n"
        f"export const CONSTELLATIONS = {json.dumps(constellations, ensure_ascii=False)};\n"
    )
    OUT_FILE.write_text(header + body, encoding="utf-8")
    print(f"Wrote {len(constellations)} constellations to {OUT_FILE}")


if __name__ == "__main__":
    main()
