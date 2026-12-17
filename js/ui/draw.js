import { projectStars } from '../sky.js';

function makeRng(seed) {
  let s = seed % 233280;
  if (s <= 0) s += 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function drawSky(canvas, seed = 7) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || 393));
  const h = Math.max(1, Math.round(rect.height || 852));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const rnd = makeRng(seed);
  for (let i = 0; i < 170; i++) {
    const x = rnd() * canvas.width;
    const y = rnd() * canvas.height * 0.9;
    const m = rnd();
    const rad = (m > 0.97 ? 1.6 : m > 0.85 ? 1.1 : 0.6) * dpr;
    const a = 0.2 + rnd() * 0.55;
    ctx.fillStyle = `rgba(244,238,220,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const g = ctx.createLinearGradient(0, canvas.height * 0.1, canvas.width, canvas.height * 0.6);
  g.addColorStop(0, 'rgba(142,155,199,0)');
  g.addColorStop(0.5, 'rgba(142,155,199,0.08)');
  g.addColorStop(1, 'rgba(142,155,199,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function isDoneStar(done, index) {
  if (done instanceof Set) return done.has(index);
  if (Array.isArray(done)) return done.includes(index);
  return index < (Number(done) || 0);
}

function pointToSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function boxesOverlap(a, b, gap = 2) {
  return (
    Math.abs(a.cx - b.cx) < (a.bw + b.bw) / 2 + gap &&
    Math.abs(a.cy - b.cy) < (a.bh + b.bh) / 2 + gap
  );
}

function placeStarLabels(pts, lines, width, height, lastIdx, dimStart) {
  const items = [];
  for (let i = 0; i < pts.length; i++) {
    const isLast = i === lastIdx;
    const isDim = !isLast && i >= dimStart;
    if (isDim) continue;
    const label = isLast ? '夢' : String(i + 1);
    const fontSize = isLast ? 10 : 11.5;
    const bw = isLast ? 14 : label.length >= 2 ? 17 : 11;
    const bh = 15.5;
    let nearest = Infinity;
    for (let j = 0; j < pts.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < nearest) nearest = d;
    }
    items.push({ i, isLast, label, fontSize, bw, bh, x: pts[i][0], y: pts[i][1], nearest });
  }

  // 密集している星から先に配置する
  items.sort((a, b) => a.nearest - b.nearest || a.i - b.i);

  const angles = [];
  for (let k = 0; k < 16; k++) {
    angles.push((k * Math.PI * 2) / 16);
  }

  const placed = [];
  const result = new Map();

  function scoreCandidate(cx, cy, item) {
    const cand = { cx, cy, bw: item.bw, bh: item.bh };
    let score = Math.hypot(cx - item.x, cy - item.y) * 1.4;
    for (const p of placed) {
      if (boxesOverlap(cand, p, 2)) {
        score += 100000;
      }
    }
    for (let j = 0; j < pts.length; j++) {
      const sr = j === lastIdx ? 11 : 4.5;
      if (
        Math.abs(cx - pts[j][0]) < item.bw / 2 + sr &&
        Math.abs(cy - pts[j][1]) < item.bh / 2 + sr
      ) {
        score += 40;
      }
    }
    for (const [a, b] of lines || []) {
      if (!pts[a] || !pts[b]) continue;
      if (pointToSegDist(cx, cy, pts[a][0], pts[a][1], pts[b][0], pts[b][1]) < 6) {
        score += 8;
      }
    }
    return score;
  }

  for (const item of items) {
    const minX = item.bw / 2 + 2;
    const maxX = width - item.bw / 2 - 2;
    const minY = item.bh / 2 + 2;
    const maxY = height - item.bh / 2 - 2;
    const radii = item.isLast
      ? [15, 20, 26, 33, 42, 52, 64]
      : [11, 16, 22, 29, 37, 46, 56, 68];

    let best = null;
    let bestScore = Infinity;

    for (const r of radii) {
      for (let ai = 0; ai < angles.length; ai++) {
        const ang = angles[ai];
        const cx = item.x + Math.cos(ang) * r;
        const cy = item.y + Math.sin(ang) * r;
        if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;
        const sc = scoreCandidate(cx, cy, item) + ai * 0.05;
        if (sc < bestScore) {
          bestScore = sc;
          best = { cx, cy };
        }
      }
      if (best && bestScore < 100000 && bestScore < 60) break;
    }

    if (!best || bestScore >= 100000) {
      for (let gy = minY; gy <= maxY; gy += 6) {
        for (let gx = minX; gx <= maxX; gx += 6) {
          const sc = scoreCandidate(gx, gy, item);
          if (sc < bestScore) {
            bestScore = sc;
            best = { cx: gx, cy: gy };
          }
        }
      }
    }

    const pos = best || {
      cx: Math.max(minX, Math.min(maxX, item.x)),
      cy: Math.max(minY, Math.min(maxY, item.y)),
    };
    placed.push({ cx: pos.cx, cy: pos.cy, bw: item.bw, bh: item.bh });
    result.set(item.i, {
      cx: pos.cx,
      cy: pos.cy,
      label: item.label,
      fontSize: item.fontSize,
    });
  }

  return result;
}

export function constellationSVG(c, done, current = -1, opts = {}) {
  const {
    dimStars = 0,
    width = 276,
    height = 160,
    pad = 22,
    numbers = false,
    achieved = false,
    scale = 1,
    id = 'c',
  } = opts;

  if (!c || !Array.isArray(c.stars) || c.stars.length === 0) {
    return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"></svg>`;
  }

  const pts = projectStars(c, width, height, pad);
  const n = pts.length;
  const lastIdx = n - 1;
  const dimStart = Math.max(0, lastIdx - Math.max(0, dimStars));
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '');

  const defs = `<defs>
    <radialGradient id="gg-${safeId}">
      <stop offset="0" stop-color="#f6e2a8"/>
      <stop offset=".35" stop-color="#d9b871" stop-opacity=".5"/>
      <stop offset="1" stop-color="#d9b871" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="ww-${safeId}">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset=".3" stop-color="#f4eedc" stop-opacity=".55"/>
      <stop offset="1" stop-color="#f4eedc" stop-opacity="0"/>
    </radialGradient>
  </defs>`;

  let linesSvg = '';
  for (const [a, b] of c.lines || []) {
    if (!pts[a] || !pts[b]) continue;
    const [x1, y1] = pts[a];
    const [x2, y2] = pts[b];
    const lit = achieved || (isDoneStar(done, a) && isDoneStar(done, b));
    if (lit) {
      linesSvg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#d9b871" stroke-opacity="${achieved ? '.92' : '.82'}" stroke-width="${achieved ? '1.35' : '1.15'}" data-lit="1"/>`;
    } else {
      linesSvg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#f4eedc" stroke-opacity=".22" stroke-width="1" stroke-dasharray="2 4" data-lit="0"/>`;
    }
  }

  const labelPositions = numbers
    ? placeStarLabels(pts, c.lines || [], width, height, lastIdx, dimStart)
    : null;

  let starsSvg = '';
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const fx = x.toFixed(1);
    const fy = y.toFixed(1);
    const isLast = i === lastIdx;
    const isDim = !isLast && i >= dimStart;
    const isDone = !isLast && !isDim && isDoneStar(done, i);
    const isCur = !achieved && !isLast && !isDim && i === current;

    if (isLast) {
      if (achieved) {
        starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(13 * scale).toFixed(1)}" fill="url(#gg-${safeId})"/>`;
      }
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(9 * scale).toFixed(1)}" fill="none" stroke="#d9b871" stroke-opacity="${achieved ? '1' : '.82'}" stroke-width="${achieved ? '1.4' : '1.1'}" data-role="dream-star-ring"/>`;
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(2.8 * scale).toFixed(1)}" fill="${achieved ? '#fff4d6' : '#d9b871'}" data-star-index="${i}" data-role="dream-star"/>`;
    } else if (achieved || isDone) {
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(9 * scale).toFixed(1)}" fill="url(#gg-${safeId})"/>`;
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(2.1 * scale).toFixed(1)}" fill="#fff4d6" data-star-index="${i}" data-role="${achieved ? 'achieved-star' : 'done-star'}"/>`;
    } else if (isCur) {
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(15 * scale).toFixed(1)}" fill="url(#ww-${safeId})"/>`;
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(2.8 * scale).toFixed(1)}" fill="#ffffff" data-star-index="${i}" data-role="current-star"/>`;
    } else if (isDim) {
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(1.4 * scale).toFixed(1)}" fill="#f4eedc" fill-opacity=".22" data-star-index="${i}" data-role="dim-star"/>`;
    } else {
      starsSvg += `<circle cx="${fx}" cy="${fy}" r="${(1.7 * scale).toFixed(1)}" fill="#f4eedc" fill-opacity=".55" data-star-index="${i}" data-role="todo-star"/>`;
    }

    if (labelPositions && labelPositions.has(i)) {
      const lp = labelPositions.get(i);
      const fill = isLast || achieved || isDone ? '#d9b871' : isCur ? '#ffffff' : '#8e9bc7';
      const font = isLast ? 'var(--font-sans)' : 'var(--font-num)';
      const ty = lp.cy + lp.fontSize * 0.35;
      starsSvg += `<text x="${lp.cx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="${lp.fontSize}" fill="${fill}" font-family="${font}" data-label-index="${i}">${lp.label}</text>`;
    }
  }

  return `<svg class="const-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-constellation="${c.id}" data-achieved="${achieved ? '1' : '0'}">${defs}${linesSvg}${starsSvg}</svg>`;
}
