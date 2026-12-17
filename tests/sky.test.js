import { test, assert, assertEqual } from './harness.js';
import { CONSTELLATIONS, POLARIS } from '../js/data/constellations.js';
import {
  starCountOf,
  chooseConstellation,
  constellationById,
  projectStars,
} from '../js/sky.js';

test('星座選び：1〜30 のすべて', () => {
  assertEqual(starCountOf({ milestones: [] }), 1);
  assertEqual(starCountOf({ milestones: [1, 2, 3, 4, 5] }), 6);

  const exactCounts = new Set([
    2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 23, 25, 27,
  ]);
  const bumpCounts = new Set([19, 21, 24, 26]);

  for (let n = 1; n <= 30; n++) {
    const pick = chooseConstellation(n, []);
    const c = constellationById(pick.id);
    assert(c !== null, `星の数 ${n}: 星座 ${pick.id} が見つからない`);

    if (n === 1) {
      assertEqual(pick, { id: 'POLARIS', dimStars: 0, unassigned: 0 }, 'n=1');
    } else if (exactCounts.has(n)) {
      assertEqual(c.stars.length, n, `n=${n}: 星の数`);
      assertEqual(pick.dimStars, 0, `n=${n}: dimStars`);
      assertEqual(pick.unassigned, 0, `n=${n}: unassigned`);
    } else if (bumpCounts.has(n)) {
      assert(c.stars.length > n, `n=${n}: 1つ大きい星座になること`);
      assertEqual(pick.dimStars, c.stars.length - n, `n=${n}: dimStars`);
      assertEqual(pick.unassigned, 0, `n=${n}: unassigned`);
    } else {
      assertEqual(pick.id, 'Eri', `n=${n}: エリダヌス座`);
      assertEqual(pick.dimStars, 0, `n=${n}: dimStars`);
      assertEqual(pick.unassigned, n - 27, `n=${n}: unassigned`);
    }
  }
});

test('星座選び：有名な順・使っていない物から', () => {
  const threeStars = CONSTELLATIONS.filter((c) => c.stars.length === 3);
  assert(threeStars.length >= 2, '3つ星の星座が2つ以上あること');
  const minRank = Math.min(...threeStars.map((c) => c.rank));

  const first = chooseConstellation(3, []);
  const firstC = constellationById(first.id);
  assertEqual(firstC.rank, minRank, '最初は rank が最小の星座');

  const second = chooseConstellation(3, [first.id]);
  assert(second.id !== first.id, 'usedIds に入れた星座とは別の星座になること');

  const allIds = threeStars.map((c) => c.id);
  const wrapped = chooseConstellation(3, allIds);
  assertEqual(wrapped.id, first.id, '全部使われていたら rank 最小の星座に戻る');
});

test('星の位置：枠からはみ出さない', () => {
  const all = [POLARIS, ...CONSTELLATIONS];
  for (const c of all) {
    const pts = projectStars(c, 276, 160, 16);
    assertEqual(pts.length, c.stars.length, `${c.id}: 点の数`);
    for (const [x, y] of pts) {
      assert(Number.isFinite(x) && Number.isFinite(y), `${c.id}: 有限値であること`);
      assert(x >= 16 && x <= 260, `${c.id}: x=${x} が枠外`);
      assert(y >= 16 && y <= 144, `${c.id}: y=${y} が枠外`);
    }
  }
});
