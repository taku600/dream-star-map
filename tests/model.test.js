import { test, assert, assertEqual } from './harness.js';
import { CONSTELLATIONS } from '../js/data/constellations.js';
import { constellationById } from '../js/sky.js';
import {
  emptyState,
  setBirth,
  addMetric,
  setMetricValue,
  currentValue,
  addDream,
  renameDream,
  setDreamTarget,
  addMilestone,
  removeMilestone,
  moveMilestone,
  setMilestoneDone,
  setMilestoneTarget,
  previewConstellationChange,
  dreamProgress,
  milestoneReached,
  changeConstellation,
  achieveDream,
  shelveDream,
  unshelveDream,
  deleteShelvedDream,
  deadlineText,
  addPlace,
  visitPlace,
  setPlacePhoto,
} from '../js/model.js';

function assertThrows(fn, msg) {
  let threw = false;
  let errMsg = '';
  try {
    fn();
  } catch (e) {
    threw = true;
    errMsg = e && e.message ? e.message : String(e);
  }
  assert(threw, msg || '例外が投げられるべき');
  assert(errMsg.length > 0, '理由のメッセージが空');
}

test('項目は夢どうしで共有', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: 'スポーツカー' }, '2026-01-01');
  s = addDream(s, { title: '海辺の家' }, '2026-01-01');
  const d1 = s.dreams[0].id;
  const d2 = s.dreams[1].id;

  s = setDreamTarget(s, d1, { metricId: mId, value: 1000, reason: '試算A', checkedAt: '2026-01-01' }, '2026-01-01');
  s = setDreamTarget(s, d2, { metricId: mId, value: 2000, reason: '試算B', checkedAt: '2026-01-01' }, '2026-01-01');

  s = setMetricValue(s, mId, 500, '2026-02-01');
  assertEqual(dreamProgress(s, d1).percent, 50);
  assertEqual(dreamProgress(s, d2).percent, 25);

  const before = s;
  s = setMetricValue(s, mId, 1000, '2026-06-01');
  assertEqual(dreamProgress(s, d1).percent, 100);
  assertEqual(dreamProgress(s, d2).percent, 50);
  // 元の state が書き換わっていないこと
  assertEqual(dreamProgress(before, d1).percent, 50);
});

test('前の値が残る', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '夢A' }, '2026-01-01');
  const dId = s.dreams[0].id;

  s = setDreamTarget(s, dId, { metricId: mId, value: 1000, reason: '最初', checkedAt: '2026-01-10' }, '2026-01-10');
  s = setDreamTarget(s, dId, { metricId: mId, value: 1200, reason: '見直し', checkedAt: '2026-06-10' }, '2026-06-10');

  const hist = s.dreams[0].target.history;
  assertEqual(hist.length, 2);
  assertEqual(hist[0].value, 1000);
  assertEqual(hist[0].reason, '最初');
  assertEqual(hist[1].value, 1200);
  assertEqual(hist[1].reason, '見直し');

  s = setMetricValue(s, mId, 600, '2026-01-01');
  s = setMetricValue(s, mId, 744, '2026-07-01');
  assertEqual(s.metrics[0].values.length, 2);
  assertEqual(s.metrics[0].values[0].value, 600);
  assertEqual(s.metrics[0].values[1].value, 744);
  assertEqual(currentValue(s, mId), 744);
});

test('進み具合', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '数字の夢' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mId, value: 1200, reason: '根拠', checkedAt: '2026-01-01' }, '2026-01-01');

  // 今の数字なし
  let p = dreamProgress(s, dId);
  assertEqual(p.percent, null);
  assertEqual(p.reached, false);

  // 744 / 1200 = 62%
  s = setMetricValue(s, mId, 744, '2026-02-01');
  p = dreamProgress(s, dId);
  assertEqual(p.percent, 62);
  assertEqual(p.reached, false);

  // 1300 / 1200 -> 100%, reached true
  s = setMetricValue(s, mId, 1300, '2026-03-01');
  p = dreamProgress(s, dId);
  assertEqual(p.percent, 100);
  assertEqual(p.reached, true);

  // 目標なしの夢はマイルストーン 3/5 -> 60%
  s = addDream(s, { title: 'マイルストーンの夢' }, '2026-01-01');
  const d2 = s.dreams[1].id;
  for (let i = 1; i <= 5; i++) {
    s = addMilestone(s, d2, { title: `手順${i}` }, '2026-01-01');
  }
  for (let i = 0; i < 3; i++) {
    const msId = s.dreams[1].milestones[i].id;
    s = setMilestoneDone(s, d2, msId, '2026-02-01');
  }
  const p2 = dreamProgress(s, d2);
  assertEqual(p2.percent, 60);
  assertEqual(p2.reached, false);
});

test('星座は数が変わったときだけ変わる', () => {
  let s = emptyState();
  s = addDream(s, { title: '最初の名前' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = addMilestone(s, dId, { title: 'M1' }, '2026-01-01');
  s = addMilestone(s, dId, { title: 'M2' }, '2026-01-01');
  const cBefore = s.dreams[0].constellation;

  // 名前を変えても星座は同じ
  s = renameDream(s, dId, '変えた名前');
  assertEqual(s.dreams[0].constellation, cBefore);

  // 同じ星の数なら preview は null
  assertEqual(previewConstellationChange(s, dId, 3), null);

  // マイルストーンを足す前の preview と足したあとの星座名が同じ
  const preview = previewConstellationChange(s, dId, 4);
  assert(preview !== null, '星の数が増えるので変化の予告が出る');
  assertEqual(preview.fromJa, constellationById(cBefore.id).ja);

  s = addMilestone(s, dId, { title: 'M3' }, '2026-01-02');
  const cAfter = s.dreams[0].constellation;
  assert(cAfter.id !== cBefore.id, '星座が変わること');
  assertEqual(constellationById(cAfter.id).ja, preview.toJa, '予告と足したあとの星座名が同じ');

  // 同じ星の数の夢が2つあると違う星座になる
  s = addDream(s, { title: '2つ目の夢' }, '2026-01-03');
  const d2 = s.dreams[1].id;
  s = addMilestone(s, d2, { title: 'A1' }, '2026-01-03');
  s = addMilestone(s, d2, { title: 'A2' }, '2026-01-03');
  s = addMilestone(s, d2, { title: 'A3' }, '2026-01-03');
  assert(s.dreams[1].constellation.id !== s.dreams[0].constellation.id, '同じ星の数で別の星座になる');
});

test('かなえる・しまう・消す', () => {
  let s = emptyState();
  s = addDream(s, { title: '夢1' }, '2026-01-01');
  const d1 = s.dreams[0].id;
  s = addMilestone(s, d1, { title: 'M1' }, '2026-01-01');
  s = addMilestone(s, d1, { title: 'M2' }, '2026-01-01');
  const d1Cid = s.dreams[0].constellation.id;

  // かなえた夢は使用中に数える
  s = achieveDream(s, d1, '2026-05-01');
  assertEqual(s.dreams[0].achievedAt, '2026-05-01');

  s = addDream(s, { title: '夢2' }, '2026-05-02');
  const d2 = s.dreams[1].id;
  s = addMilestone(s, d2, { title: 'M1' }, '2026-05-02');
  s = addMilestone(s, d2, { title: 'M2' }, '2026-05-02');
  assert(s.dreams[1].constellation.id !== d1Cid, 'かなえた夢の星座は使用中として避ける');

  // しまっていない夢は deleteShelvedDream で消えない
  const notDeleted = deleteShelvedDream(s, d2);
  assertEqual(notDeleted.dreams.length, 2);

  // しまった夢は使用中に数えない
  const d2Cid = s.dreams[1].constellation.id;
  s = shelveDream(s, d2, '2026-06-01');
  assertEqual(s.dreams[1].shelvedAt, '2026-06-01');

  s = addDream(s, { title: '夢3' }, '2026-06-02');
  const d3 = s.dreams[2].id;
  s = addMilestone(s, d3, { title: 'M1' }, '2026-06-02');
  s = addMilestone(s, d3, { title: 'M2' }, '2026-06-02');
  assertEqual(s.dreams[2].constellation.id, d2Cid, 'しまった夢の星座は空いている扱い');

  // 戻すと、使われている星座なら別の星座を選び直す
  s = unshelveDream(s, d2);
  assertEqual(s.dreams[1].shelvedAt, null);
  assert(s.dreams[1].constellation.id !== d2Cid, '戻したときに重複を避けて選び直す');

  // しまってから消すと消える
  s = shelveDream(s, d2, '2026-06-03');
  s = deleteShelvedDream(s, d2);
  assertEqual(s.dreams.length, 2);
});

test('届いた印と星座の替え方', () => {
  let s = emptyState();
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '夢' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = addMilestone(s, dId, {
    title: '途中目標',
    target: { metricId: mId, value: 900, reason: '目安', checkedAt: '2026-01-01' },
  }, '2026-01-01');
  s = addMilestone(s, dId, { title: 'もう1つ' }, '2026-01-01');
  const msId = s.dreams[0].milestones[0].id;

  s = setMetricValue(s, mId, 899, '2026-02-01');
  assertEqual(milestoneReached(s, dId, msId), false, '899 では false');

  s = setMetricValue(s, mId, 900, '2026-03-01');
  assertEqual(milestoneReached(s, dId, msId), true, '900 で true');
  // 自動でかなえたにならないこと
  assertEqual(s.dreams[0].milestones[0].doneAt, null);

  s = setMilestoneDone(s, dId, msId, '2026-03-02');
  assertEqual(milestoneReached(s, dId, msId), false, 'かなえたら false');

  // 星座の替え方：同じ星の数(3)なら替わり、違う数(4)なら替わらない
  const curId = s.dreams[0].constellation.id;
  const sameCount = CONSTELLATIONS.find((c) => c.stars.length === 3 && c.id !== curId);
  const diffCount = CONSTELLATIONS.find((c) => c.stars.length === 4);

  const sSame = changeConstellation(s, dId, sameCount.id);
  assertEqual(sSame.dreams[0].constellation.id, sameCount.id, '同じ星の数なら替わる');

  const sDiff = changeConstellation(s, dId, diffCount.id);
  assertEqual(sDiff.dreams[0].constellation.id, curId, '違う星の数なら替わらない');
});

test('気をつけること1〜4：生年月日・同日2回・不正な数字・並べ替えと削除・場所', () => {
  // 1. 生年月日を入れていないのに年齢の期限がある
  let s = emptyState();
  assertEqual(deadlineText(s, 30, '2026-04-01'), '生年月日を入れると出ます');
  s = setBirth(s, '2000-04-01');
  assertEqual(deadlineText(s, 30, '2026-04-01'), '30歳まで あと4年');
  assertEqual(deadlineText(s, 30, '2030-04-01'), '期限を過ぎた');

  // 2. 同じ項目に同じ日に2回数字を入れた
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mId = s.metrics[0].id;
  s = setMetricValue(s, mId, 100, '2026-05-01');
  s = setMetricValue(s, mId, 150, '2026-05-01');
  assertEqual(s.metrics[0].values.length, 2, '2つとも残る');
  assertEqual(currentValue(s, mId), 150, '後に入れた方が今の数字');

  // 3. 目標・今の数字に 0・マイナス・文字を入れた
  s = addDream(s, { title: '検証の夢' }, '2026-01-01');
  const dId = s.dreams[0].id;
  assertThrows(() => setDreamTarget(s, dId, { metricId: mId, value: 0 }, '2026-01-01'), '目標に0');
  assertThrows(() => setDreamTarget(s, dId, { metricId: mId, value: -10 }, '2026-01-01'), '目標にマイナス');
  assertThrows(() => setDreamTarget(s, dId, { metricId: mId, value: 'abc' }, '2026-01-01'), '目標に文字');

  // 今の数字は 0 以上を受け付け、マイナス・文字は拒否
  s = setMetricValue(s, mId, 0, '2026-05-02');
  assertEqual(currentValue(s, mId), 0, '今の数字は0を受け付ける');
  assertThrows(() => setMetricValue(s, mId, -1, '2026-05-03'), '今の数字にマイナス');
  assertThrows(() => setMetricValue(s, mId, 'xyz', '2026-05-03'), '今の数字に文字');

  // 4. かなえたマイルストーンを消す・並べ替える
  s = addMilestone(s, dId, { title: 'A' }, '2026-01-01');
  s = addMilestone(s, dId, { title: 'B' }, '2026-01-01');
  s = addMilestone(s, dId, { title: 'C' }, '2026-01-01');
  const [msA, msB, msC] = s.dreams[0].milestones.map((m) => m.id);
  s = setMilestoneDone(s, dId, msA, '2026-02-01');
  s = setMilestoneDone(s, dId, msC, '2026-02-02');

  // 並べ替えてもかなえた印が消えない
  s = moveMilestone(s, dId, 2, 0);
  assertEqual(s.dreams[0].milestones.map((m) => m.id), [msC, msA, msB]);
  assertEqual(s.dreams[0].milestones[0].doneAt, '2026-02-02');
  assertEqual(s.dreams[0].milestones[1].doneAt, '2026-02-01');
  assertEqual(s.dreams[0].milestones[2].doneAt, null);

  // かなえたマイルストーンを消しても残りのかなえた印は残る
  s = removeMilestone(s, dId, msC);
  assertEqual(s.dreams[0].milestones.map((m) => m.id), [msA, msB]);
  assertEqual(s.dreams[0].milestones[0].doneAt, '2026-02-01');
  assertEqual(s.dreams[0].constellation.starCount, 3);

  // 場所の操作
  s = addPlace(s, { name: '屋久島', area: 'domestic', deadlineAge: 35, memo: '森を見る' });
  const pId = s.places[0].id;
  s = setPlacePhoto(s, pId, 'dream', 'photo-1');
  assertEqual(s.places[0].dreamPhotoId, 'photo-1');
  s = visitPlace(s, pId, '2026-08-10');
  s = setPlacePhoto(s, pId, 'visit', 'photo-2');
  assertEqual(s.places[0].visitedAt, '2026-08-10');
  assertEqual(s.places[0].visitPhotoId, 'photo-2');
});

test('モデル：マイルストーンの目標を変える', () => {
  let s = emptyState();
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '夢A' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = addMilestone(
    s,
    dId,
    { title: '頭金をためる', target: { metricId: mId, value: 500, reason: '初回', checkedAt: '2026-01-01' } },
    '2026-01-01'
  );
  const msId = s.dreams[0].milestones[0].id;

  const before = s;
  s = setMilestoneTarget(
    s,
    dId,
    msId,
    { metricId: mId, value: 600, reason: '見直し', checkedAt: '2026-06-01' },
    '2026-06-01'
  );
  const hist = s.dreams[0].milestones[0].target.history;
  assertEqual(hist.length, 2, '履歴が2つ残る');
  assertEqual(hist[0].value, 500);
  assertEqual(hist[1].value, 600);
  assertEqual(hist[1].reason, '見直し');
  assertEqual(before.dreams[0].milestones[0].target.history.length, 1, '元のstateは書き換わらない');

  assertThrows(() => setMilestoneTarget(s, dId, msId, { metricId: mId, value: 0 }, '2026-06-02'), '0は断る');
  assertThrows(() => setMilestoneTarget(s, dId, msId, { metricId: mId, value: -10 }, '2026-06-02'), 'マイナスは断る');
  assertThrows(() => setMilestoneTarget(s, dId, msId, { metricId: mId, value: 'abc' }, '2026-06-02'), '文字は断る');
});
