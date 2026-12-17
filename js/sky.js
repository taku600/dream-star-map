import { CONSTELLATIONS, POLARIS } from './data/constellations.js';

const BY_ID = new Map([[POLARIS.id, POLARIS], ...CONSTELLATIONS.map((c) => [c.id, c])]);

const AVAILABLE_COUNTS = Array.from(
  new Set(CONSTELLATIONS.map((c) => c.stars.length))
).sort((a, b) => a - b);

const MAX_STARS = AVAILABLE_COUNTS[AVAILABLE_COUNTS.length - 1];

export function starCountOf(dream) {
  const count = dream && Array.isArray(dream.milestones) ? dream.milestones.length : 0;
  return count + 1;
}

export function constellationById(id) {
  return BY_ID.get(id) || null;
}

export function chooseConstellation(starCount, usedIds = []) {
  if (starCount <= 1) {
    return { id: POLARIS.id, dimStars: 0, unassigned: 0 };
  }
  if (starCount > MAX_STARS) {
    const largest = CONSTELLATIONS.find((c) => c.stars.length === MAX_STARS);
    return { id: largest.id, dimStars: 0, unassigned: starCount - MAX_STARS };
  }

  const targetCount = AVAILABLE_COUNTS.find((n) => n >= starCount);
  const candidates = CONSTELLATIONS
    .filter((c) => c.stars.length === targetCount)
    .sort((a, b) => a.rank - b.rank);

  const used = new Set(usedIds);
  const chosen = candidates.find((c) => !used.has(c.id)) || candidates[0];

  return {
    id: chosen.id,
    dimStars: targetCount - starCount,
    unassigned: 0,
  };
}

function unwrapRightAscensions(stars) {
  if (stars.length <= 1) return stars.map(([ra]) => ra);

  const norm = stars.map(([ra]) => ((ra % 360) + 360) % 360);
  const sorted = [...norm].sort((a, b) => a - b);

  let maxGap = -1;
  let cutAfter = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 360;
    const gap = b - a;
    if (gap > maxGap) {
      maxGap = gap;
      cutAfter = a;
    }
  }

  return norm.map((ra) => (ra <= cutAfter ? ra + 360 : ra));
}

export function projectStars(c, width, height, pad = 0) {
  if (!c || !c.stars || c.stars.length === 0) return [];
  if (c.stars.length === 1) {
    return [[width / 2, height / 2]];
  }

  const ras = unwrapRightAscensions(c.stars);
  const decs = c.stars.map(([, dec]) => dec);
  const minDec = Math.min(...decs);
  const maxDec = Math.max(...decs);
  const midDec = (minDec + maxDec) / 2;
  const cosMid = Math.max(Math.cos((midDec * Math.PI) / 180), 0.05);

  const raw = ras.map((ra, i) => [-ra * cosMid, -decs[i]]);
  const xs = raw.map(([x]) => x);
  const ys = raw.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const availW = Math.max(0, width - pad * 2);
  const availH = Math.max(0, height - pad * 2);

  if (spanX === 0 && spanY === 0) {
    return raw.map(() => [width / 2, height / 2]);
  }

  const scaleX = spanX > 0 ? availW / spanX : Infinity;
  const scaleY = spanY > 0 ? availH / spanY : Infinity;
  const scale = Math.min(scaleX, scaleY);

  const drawW = spanX * scale;
  const drawH = spanY * scale;
  const offsetX = pad + (availW - drawW) / 2;
  const offsetY = pad + (availH - drawH) / 2;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  return raw.map(([x, y]) => [
    clamp(offsetX + (x - minX) * scale, pad, width - pad),
    clamp(offsetY + (y - minY) * scale, pad, height - pad),
  ]);
}
