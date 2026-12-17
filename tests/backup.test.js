import { test, assert, assertEqual } from './harness.js';
import {
  emptyState,
  setBirth,
  addMetric,
  setMetricValue,
  addDream,
  setDreamTarget,
  addMilestone,
  addPlace,
  setPlacePhoto,
} from '../js/model.js';
import {
  loadState,
  saveState,
  putPhoto,
  getPhoto,
  clearAll,
} from '../js/store.js';
import { makeBackup, readBackup, backupFileName } from '../js/backup.js';

async function blobBytes(blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

test('控えの往復', async () => {
  await clearAll();

  // 作り物の state（夢2・マイルストーン5・場所3・写真2・前の数字3）
  let s = emptyState();
  s = setBirth(s, '1999-05-10');
  s = addMetric(s, { name: '年収', unit: '万円' });
  const mId = s.metrics[0].id;
  s = setMetricValue(s, mId, 450, '2024-04-01');
  s = setMetricValue(s, mId, 520, '2025-04-01');
  s = setMetricValue(s, mId, 610, '2026-04-01');

  s = addDream(s, { title: '山小屋を建てる' }, '2026-01-01');
  const d1 = s.dreams[0].id;
  s = setDreamTarget(s, d1, { metricId: mId, value: 900, reason: '初回の試算', checkedAt: '2026-01-01' }, '2026-01-01');
  s = setDreamTarget(s, d1, { metricId: mId, value: 1100, reason: '材料費の見直し', checkedAt: '2026-06-01' }, '2026-06-01');
  s = addMilestone(s, d1, { title: '土地を見る', deadlineAge: 30 }, '2026-01-01');
  s = addMilestone(s, d1, { title: '設計図を描く', deadlineAge: 32 }, '2026-01-02');
  s = addMilestone(s, d1, { title: '資金を貯める' }, '2026-01-03');

  s = addDream(s, { title: '世界一周の船旅' }, '2026-02-01');
  const d2 = s.dreams[1].id;
  s = addMilestone(s, d2, { title: '航路を調べる' }, '2026-02-01');
  s = addMilestone(s, d2, { title: '長期休暇を取る' }, '2026-02-02');

  const photoBytes1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const photoBytes2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 99, 98, 97, 96, 0, 255, 128]);
  const photoId1 = await putPhoto(new Blob([photoBytes1], { type: 'image/jpeg' }));
  const photoId2 = await putPhoto(new Blob([photoBytes2], { type: 'image/jpeg' }));

  s = addPlace(s, { name: '屋久島', area: 'domestic', memo: '縄文杉' });
  s = addPlace(s, { name: 'アイスランド', area: 'abroad', memo: 'オーロラ' });
  s = addPlace(s, { name: '知床', area: 'domestic', memo: '流氷' });
  s = setPlacePhoto(s, s.places[0].id, 'dream', photoId1);
  s = setPlacePhoto(s, s.places[1].id, 'visit', photoId2);

  await saveState(s);

  const photosMap = {
    [photoId1]: await getPhoto(photoId1),
    [photoId2]: await getPhoto(photoId2),
  };
  assertEqual(backupFileName('2026-12-17'), '夢の星図_控え_2026-12-17.json');

  const backupBlob = await makeBackup(s, photosMap);
  assert(backupBlob.size > 0, '控えの Blob が空でない');

  // 全消去して空になったことを確かめる
  await clearAll();
  const cleared = await loadState();
  assertEqual(cleared.dreams.length, 0);
  assertEqual(await getPhoto(photoId1), null);

  // 読み込み → 保存し直し
  const restored = await readBackup(backupBlob);
  assertEqual(restored.ok, true, '控えの読み込み成功');
  await saveState(restored.state);
  for (const [id, blob] of Object.entries(restored.photos)) {
    await putPhoto(blob, id);
  }

  const reloaded = await loadState();
  assertEqual(reloaded, s, 'state が元と同じ');

  const reloadedPhoto1 = await getPhoto(photoId1);
  const reloadedPhoto2 = await getPhoto(photoId2);
  assert(reloadedPhoto1 !== null && reloadedPhoto2 !== null, '写真が戻っている');
  assertEqual(await blobBytes(reloadedPhoto1), photoBytes1, '写真1のバイトが元と同じ');
  assertEqual(await blobBytes(reloadedPhoto2), photoBytes2, '写真2のバイトが元と同じ');

  await clearAll();
});

test('壊れた控え', async () => {
  await clearAll();
  let original = emptyState();
  original = addDream(original, { title: '残るべき夢' }, '2026-01-01');
  await saveState(original);

  const cases = [
    { name: '空のファイル', blob: new Blob([], { type: 'application/json' }) },
    { name: 'JSONでないファイル', blob: new Blob(['これはJSONではない{{{'], { type: 'text/plain' }) },
    {
      name: 'appが違う',
      blob: new Blob([JSON.stringify({ app: 'other-app', version: 1, state: original, photos: {} })]),
      expectMsg: 'このアプリの控えではありません',
    },
    {
      name: 'versionが2',
      blob: new Blob([JSON.stringify({ app: 'dream-star-map', version: 2, state: original, photos: {} })]),
      expectMsg: 'このアプリの控えではありません',
    },
  ];

  for (const c of cases) {
    const res = await readBackup(c.blob);
    assertEqual(res.ok, false, `${c.name}: ok が false`);
    assert(typeof res.reason === 'string' && res.reason.length > 0, `${c.name}: 理由がある`);
    if (c.expectMsg) {
      assertEqual(res.reason, c.expectMsg, `${c.name}: 理由の文言`);
    }
  }

  // 今のデータが変わっていないこと
  const after = await loadState();
  assertEqual(after, original, '今のデータが変わっていない');
  await clearAll();
});
