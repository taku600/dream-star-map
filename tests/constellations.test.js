import { test, assert, assertEqual, note } from './harness.js';
import { CONSTELLATIONS, POLARIS } from '../js/data/constellations.js';

test('星座：星の数ごとの数', () => {
  assert(CONSTELLATIONS.length > 0, '星座データが空');
  assertEqual(POLARIS.id, 'POLARIS');
  assertEqual(POLARIS.ja, '北極星');
  assertEqual(POLARIS.stars.length, 1);

  assert(!CONSTELLATIONS.some((c) => c.id === 'Ser'), 'へび座（Ser）が入っている');

  const counts = new Set(CONSTELLATIONS.map((c) => c.stars.length));
  for (const missing of [1, 19, 21, 24, 26]) {
    assert(!counts.has(missing), `星の数 ${missing} が含まれている`);
  }

  const maxCount = Math.max(...counts);
  assertEqual(maxCount, 27, '最大の星の数');
  const maxConstellations = CONSTELLATIONS.filter((c) => c.stars.length === maxCount);
  assertEqual(maxConstellations.map((c) => c.id), ['Eri'], '最大はエリダヌス座だけ');
  note(`星座数=${CONSTELLATIONS.length}, 最大=${maxCount}(Eri)`);
});

test('星座：夢の星はいちばん明るい星', async () => {
  const lyr = CONSTELLATIONS.find((c) => c.id === 'Lyr');
  assert(lyr, 'こと座（Lyr）が見つからない');
  const vega = lyr.stars[lyr.stars.length - 1];
  assertEqual(vega, [-80.7653, 38.7837], 'こと座の最後の星はベガ');

  const res = await fetch('../tools/d3-celestial/stars.6.json');
  assert(res.ok, 'stars.6.json の読み込み失敗');
  const starGeo = await res.json();
  const catalog = starGeo.features.map((f) => ({
    ra: f.geometry.coordinates[0],
    dec: f.geometry.coordinates[1],
    mag: f.properties.mag,
  }));

  function findMag([ra, dec]) {
    let bestMag = Infinity;
    let bestDist = Infinity;
    for (const s of catalog) {
      let dra = Math.abs(s.ra - ra);
      if (dra > 180) dra = 360 - dra;
      const ddec = Math.abs(s.dec - dec);
      if (dra <= 0.01 && ddec <= 0.01) {
        const d = Math.hypot(dra, ddec);
        if (d < bestDist || (d === bestDist && s.mag < bestMag)) {
          bestDist = d;
          bestMag = s.mag;
        }
      }
    }
    return bestMag;
  }

  for (const c of CONSTELLATIONS) {
    const mags = c.stars.map(findMag);
    const lastMag = mags[mags.length - 1];
    const minMag = Math.min(...mags);
    assert(
      lastMag <= minMag,
      `${c.id}(${c.ja}): 最後の星の mag=${lastMag} が最小値 ${minMag} より大きい`
    );
  }
});

test('星座：線は星の番号を指す', () => {
  for (const c of CONSTELLATIONS) {
    const n = c.stars.length;
    const seen = new Set();
    for (const [ra, dec] of c.stars) {
      const key = `${ra},${dec}`;
      assert(!seen.has(key), `${c.id}: 同じ星が2回入っている (${key})`);
      seen.add(key);
    }
    for (const [i, j] of c.lines) {
      assert(
        Number.isInteger(i) && i >= 0 && i < n &&
        Number.isInteger(j) && j >= 0 && j < n &&
        i !== j,
        `${c.id}: 不正な線の番号 [${i}, ${j}] (星の数 ${n})`
      );
    }
  }
});
