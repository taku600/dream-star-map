import { test, assert, assertEqual, assertClose, note } from './harness.js';
import { openIframe } from './util.js';
import { clearAll, saveState, putPhoto } from '../js/store.js';
import {
  emptyState,
  setBirth,
  addMetric,
  setMetricValue,
  addDream,
  setDreamTarget,
  addMilestone,
  setMilestoneDone,
  achieveDream,
  addPlace,
  visitPlace,
  setPlacePhoto,
} from '../js/model.js';
import { constellationById, projectStars } from '../js/sky.js';
import { CONSTELLATIONS } from '../js/data/constellations.js';
import { constellationSVG } from '../js/ui/draw.js';

function wait(ms = 40) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeout = 3000) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeout) {
    const v = fn();
    if (v) return v;
    await wait(25);
  }
  throw new Error('待機が時間切れになりました');
}

function makeDummyPhotoBlob(c1, c2, label) {
  const cv = document.createElement('canvas');
  cv.width = 480;
  cv.height = 320;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 480, 320);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 320);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(360, 90, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,26,54,0.38)';
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.quadraticCurveTo(160, 170, 320, 230);
  ctx.quadraticCurveTo(410, 265, 480, 210);
  ctx.lineTo(480, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(label, 24, 290);
  return new Promise((resolve) => cv.toBlob((b) => resolve(b), 'image/jpeg', 0.85));
}

async function openApp() {
  const handle = await openIframe('../index.html');
  await waitFor(() => handle.win.__dsm && handle.win.__dsm.ready);
  await handle.win.__dsm.ready;
  await wait(30);
  return handle;
}

test('画面：夢を作ってマイルストーンを5つ足すと6つ星', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    win.__DSM_TODAY = '2026-12-17';

    // 「書く」タブから夢を作成
    doc.querySelector('[data-tab="write"]').click();
    await wait(30);
    doc.querySelector('#write-mode-seg [data-mode="dream"]').click();
    await wait(30);
    doc.querySelector('#wd-title').value = '星空の写真を撮る';
    doc.querySelector('#write-submit').click();
    await waitFor(() => doc.querySelector('#dream-add-ms'));

    // マイルストーンを5つ足す
    for (let i = 1; i <= 5; i++) {
      doc.querySelector('#dream-add-ms').click();
      await waitFor(() => doc.querySelector('#wm-title'));
      doc.querySelector('#wm-title').value = `ステップ${i}`;
      doc.querySelector('#write-submit').click();
      await waitFor(() => doc.querySelectorAll('.ms-item').length === i);
    }

    const svg = doc.querySelector('#detail-const svg');
    assert(svg !== null, '星座 SVG が見つからない');
    const starEls = svg.querySelectorAll('circle[data-star-index]');
    assertEqual(starEls.length, 6, '星の数が6つであること');

    const cid = svg.dataset.constellation;
    const c = constellationById(cid);
    assert(c !== null, '星座データが取得できること');
    assertEqual(c.stars.length, 6, '6つ星の星座であること');

    const dreamStar = svg.querySelector('circle[data-role="dream-star"]');
    assert(dreamStar !== null, '夢の星があること');
    const pts = projectStars(c, 345, 168, 24);
    const lastPt = pts[pts.length - 1];
    assertClose(Number(dreamStar.getAttribute('cx')), lastPt[0], 0.2, '夢の星のX座標');
    assertClose(Number(dreamStar.getAttribute('cy')), lastPt[1], 0.2, '夢の星のY座標');
    note(`星座=${c.ja}(${cid})`);
  } finally {
    close();
  }
});

test('画面：足す前の知らせ', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  s = addDream(s, { title: '山小屋を建てる' }, '2026-01-01');
  const dreamId = s.dreams[0].id;
  for (let i = 1; i <= 5; i++) {
    s = addMilestone(s, dreamId, { title: `準備${i}` }, '2026-01-01');
  }
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    win.__dsm.navigate('dream', { dreamId });
    await waitFor(() => doc.querySelector('#dream-add-ms'));

    doc.querySelector('#dream-add-ms').click();
    const notice = await waitFor(() => doc.querySelector('#const-change-notice'));
    const bolds = Array.from(notice.querySelectorAll('b')).map((b) => b.textContent.trim());
    assertEqual(bolds.length, 2, '変更前後の星座名が2つ出ること');
    const [fromJa, toJa] = bolds;

    doc.querySelector('#wm-title').value = '設計図を引く';
    doc.querySelector('#write-submit').click();
    await waitFor(() => doc.querySelectorAll('.ms-item').length === 6);

    const cnameText = doc.querySelector('#dream-const-btn').textContent;
    assert(cnameText.includes(toJa), `足したあとの星座名(${cnameText})に知らせの星座名(${toJa})が含まれること`);
    note(`${fromJa} -> ${toJa}`);
  } finally {
    close();
  }
});

test('画面：写真の出方', async () => {
  await clearAll();
  const dreamBlob = await makeDummyPhotoBlob('#2c5aa0', '#1c2b59', 'DREAM');
  const visitBlob = await makeDummyPhotoBlob('#e39d5c', '#6e4369', 'VISIT');
  const pDreamId1 = await putPhoto(dreamBlob);
  const pDreamId2 = await putPhoto(dreamBlob);
  const pVisitId2 = await putPhoto(visitBlob);
  const pDreamId3 = await putPhoto(dreamBlob);

  let s = setBirth(emptyState(), '1996-05-10');
  // 1: あこがれだけ（行っていない）
  s = addPlace(s, { name: '氷河の湖', area: 'abroad' });
  const id1 = s.places[0].id;
  s = setPlacePhoto(s, id1, 'dream', pDreamId1);

  // 2: 行った＋行った写真＋あこがれ写真
  s = addPlace(s, { name: '高原の牧場', area: 'domestic' });
  const id2 = s.places[1].id;
  s = setPlacePhoto(s, id2, 'dream', pDreamId2);
  s = visitPlace(s, id2, '2026-08-12');
  s = setPlacePhoto(s, id2, 'visit', pVisitId2);

  // 3: 行った・行った写真なし＋あこがれ写真あり
  s = addPlace(s, { name: '古い石橋', area: 'abroad' });
  const id3 = s.places[2].id;
  s = setPlacePhoto(s, id3, 'dream', pDreamId3);
  s = visitPlace(s, id3, '2026-09-01');

  // 4: 行った・どちらも写真なし
  s = addPlace(s, { name: '港の灯台', area: 'domestic' });
  const id4 = s.places[3].id;
  s = visitPlace(s, id4, '2026-10-03');

  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    win.__dsm.navigate('passport');
    await waitFor(() => doc.querySelectorAll('.stamp-cell').length === 4);

    // 1. あこがれだけ → 空き枠に暗い写真
    const c1 = doc.querySelector(`.stamp-cell[data-place-id="${id1}"]`);
    const img1 = c1.querySelector('img.photo-dream');
    assert(img1 !== null, '空き枠にあこがれの写真があること');
    const f1 = win.getComputedStyle(img1).filter;
    assert(f1 && f1 !== 'none', `あこがれの写真に暗いフィルタがあること (${f1})`);

    // 2. 行った＋行った写真 → 行った写真（元の色）とスタンプ
    const c2 = doc.querySelector(`.stamp-cell[data-place-id="${id2}"]`);
    const img2 = c2.querySelector('img.photo-visit');
    assert(img2 !== null, '行った写真があること');
    assertEqual(win.getComputedStyle(img2).filter, 'none', '行った写真は元の色であること');
    assert(c2.querySelector('.stamp') !== null, '行った写真の上にスタンプがあること');

    // 場所を開くと2枚並ぶ
    c2.click();
    await waitFor(() => doc.querySelector('.photo-compare'));
    assert(doc.querySelector('.compare-dream') !== null, '詳細にあこがれの写真があること');
    assert(doc.querySelector('.compare-visit') !== null, '詳細に行った写真があること');
    doc.querySelector('#place-modal-close').click();
    await wait(30);

    // 3. 行った・行った写真なし → あこがれの写真を元の色で＋スタンプ
    const c3 = doc.querySelector(`.stamp-cell[data-place-id="${id3}"]`);
    const img3 = c3.querySelector('img.photo-dream-color');
    assert(img3 !== null, 'あこがれの写真が出ること');
    assertEqual(win.getComputedStyle(img3).filter, 'none', '行った後は元の色であること');
    assert(c3.querySelector('.stamp') !== null, 'スタンプがあること');

    // 4. どちらも無し → スタンプだけ
    const c4 = doc.querySelector(`.stamp-cell[data-place-id="${id4}"]`);
    assert(c4.querySelector('img') === null, '写真が無いこと');
    assert(c4.querySelector('.stamp') !== null, 'スタンプだけあること');
  } finally {
    close();
  }
});

test('画面：かなえる・しまう・戻す・消す', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  s = addDream(s, { title: '自作の船で出航' }, '2026-01-01');
  const idA = s.dreams[0].id;
  s = addMilestone(s, idA, { title: '設計する' }, '2026-01-01');
  s = addMilestone(s, idA, { title: '組み立てる' }, '2026-01-01');
  s = addDream(s, { title: '北の海を渡る' }, '2026-01-02');
  const idB = s.dreams[1].id;
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    // 1. かなえる → 星座の星と線が全部金色になり星図に残る
    win.__dsm.navigate('dream', { dreamId: idA });
    await waitFor(() => doc.querySelector('#dream-achieve'));
    doc.querySelector('#dream-achieve').click();
    await waitFor(() => doc.querySelector('#detail-const svg').dataset.achieved === '1');
    const lines = Array.from(doc.querySelectorAll('#detail-const svg line'));
    assert(lines.length > 0 && lines.every((l) => l.dataset.lit === '1'), 'かなえた夢は全線が金色であること');

    doc.querySelector('#dream-back').click();
    await waitFor(() => doc.querySelector(`.dream-band[data-dream-id="${idA}"]`));
    assert(
      doc.querySelector(`.dream-band[data-dream-id="${idA}"]`).classList.contains('is-achieved'),
      'かなえた夢が星図に残ること'
    );

    // 2. しまう → 星図から消えてふり返りの「しまった夢」に出る
    win.__dsm.navigate('dream', { dreamId: idB });
    await waitFor(() => doc.querySelector('#dream-shelve'));
    doc.querySelector('#dream-shelve').click();
    await waitFor(() => !doc.querySelector(`.dream-band[data-dream-id="${idB}"]`));

    win.__dsm.navigate('review', { tab: 'shelved' });
    await waitFor(() => doc.querySelector(`[data-shelved-id="${idB}"]`));

    // 3. 星図に戻す → 星図に出る
    doc.querySelector(`[data-unshelve="${idB}"]`).click();
    await wait(40);
    win.__dsm.navigate('home');
    await waitFor(() => doc.querySelector(`.dream-band[data-dream-id="${idB}"]`));

    // 4. もう一度しまって、消す確認で「やめる」なら消えない、「消す」で消える
    win.__dsm.navigate('dream', { dreamId: idB });
    await waitFor(() => doc.querySelector('#dream-shelve'));
    doc.querySelector('#dream-shelve').click();
    await wait(40);

    win.__dsm.navigate('review', { tab: 'shelved' });
    await waitFor(() => doc.querySelector(`[data-ask-delete="${idB}"]`));
    doc.querySelector(`[data-ask-delete="${idB}"]`).click();
    await waitFor(() => doc.querySelector('#delete-cancel'));
    doc.querySelector('#delete-cancel').click();
    await wait(30);
    assert(doc.querySelector(`[data-shelved-id="${idB}"]`) !== null, 'やめるで消えないこと');

    doc.querySelector(`[data-ask-delete="${idB}"]`).click();
    await waitFor(() => doc.querySelector('#delete-ok'));
    doc.querySelector('#delete-ok').click();
    await waitFor(() => doc.querySelector(`[data-shelved-id="${idB}"]`) === null);
  } finally {
    close();
  }
});

test('星の番号が重ならない', () => {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:0;width:345px;height:168px;visibility:hidden;';
  document.body.appendChild(host);
  try {
    assertEqual(CONSTELLATIONS.length, 87, '全87星座を検査する');
    for (const c of CONSTELLATIONS) {
      host.innerHTML = constellationSVG(c, new Set(), 0, {
        dimStars: 0,
        width: 345,
        height: 168,
        pad: 24,
        numbers: true,
        achieved: false,
        scale: 1,
        id: `t-${c.id}`,
      });
      const texts = Array.from(host.querySelectorAll('svg text'));
      assertEqual(texts.length, c.stars.length, `${c.id}(${c.ja}): ラベルの数`);
      const boxes = texts.map((el) => {
        const b = el.getBBox();
        return {
          label: el.textContent,
          x1: b.x,
          y1: b.y,
          x2: b.x + b.width,
          y2: b.y + b.height,
        };
      });
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlap = a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
          assert(
            !overlap,
            `${c.id}(${c.ja}, ${c.stars.length}星): ラベル ${a.label} と ${b.label} が重なっている`
          );
        }
      }
    }
  } finally {
    host.remove();
  }
});

test('控え：2段', async () => {
  await clearAll();
  const photoBlob = await makeDummyPhotoBlob('#2c5aa0', '#1c2b59', 'TEST');
  const pId = await putPhoto(photoBlob);
  let s = setBirth(emptyState(), '1996-05-10');
  s = addDream(s, { title: '控えテストの夢' }, '2026-01-01');
  s = addPlace(s, { name: '試験の港', area: 'domestic' });
  s = setPlacePhoto(s, s.places[0].id, 'dream', pId);
  s = { ...s, lastBackupAt: '2026-01-01' };
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    win.__DSM_TODAY = '2026-12-17';
    win.__dsm.navigate('review', { tab: 'metrics' });
    await waitFor(() => doc.querySelector('#backup-save-btn'));

    // 1. ［保存］を押すと［共有］が出る
    doc.querySelector('#backup-save-btn').click();
    await waitFor(() => doc.querySelector('#backup-share-btn'));
    assertEqual(doc.querySelector('#backup-status-text').textContent.trim(), '準備ができました');

    // 2. ［共有］を押してから navigator.share が呼ばれるまでに IndexedDB 読み出し・arrayBuffer・await が起きない
    let idbReadBeforeShare = 0;
    let arrayBufBeforeShare = 0;
    let shareCalled = false;
    let shareCalledSync = false;
    let shareMode = 'abort';

    const origIdbOpen = win.indexedDB.open.bind(win.indexedDB);
    win.indexedDB.open = (...args) => {
      if (!shareCalled) idbReadBeforeShare++;
      return origIdbOpen(...args);
    };
    const origArrayBuffer = win.Blob.prototype.arrayBuffer;
    win.Blob.prototype.arrayBuffer = function (...args) {
      if (!shareCalled) arrayBufBeforeShare++;
      return origArrayBuffer.apply(this, args);
    };
    win.navigator.canShare = () => true;
    win.navigator.share = () => {
      shareCalled = true;
      if (shareMode === 'abort') {
        const err = new DOMException('User cancelled', 'AbortError');
        return Promise.reject(err);
      }
      return Promise.resolve();
    };

    try {
      doc.querySelector('#backup-share-btn').click();
      shareCalledSync = shareCalled;
    } finally {
      win.indexedDB.open = origIdbOpen;
      win.Blob.prototype.arrayBuffer = origArrayBuffer;
    }

    assert(shareCalledSync, '［共有］クリックの同期処理中に navigator.share が呼ばれること（前に await が無い）');
    assertEqual(idbReadBeforeShare, 0, '［共有］から navigator.share までに IndexedDB 読み出しが起きない');
    assertEqual(arrayBufBeforeShare, 0, '［共有］から navigator.share までに arrayBuffer が起きない');

    // 3. 取り消し（AbortError）で「保存しませんでした」・lastBackupAt が変わらない
    await waitFor(() => {
      const t = doc.querySelector('#toast');
      return t && !t.hidden && t.textContent.includes('保存しませんでした');
    });
    assertEqual(win.__dsm.getState().lastBackupAt, '2026-01-01', '取り消しで lastBackupAt が変わらない');

    // 4. 準備のあとに夢を足すと［共有］が消え［保存］に戻る
    doc.querySelector('[data-tab="write"]').click();
    await waitFor(() => doc.querySelector('#write-mode-seg [data-mode="dream"]'));
    doc.querySelector('#write-mode-seg [data-mode="dream"]').click();
    await waitFor(() => doc.querySelector('#wd-title'));
    doc.querySelector('#wd-title').value = '準備のあとに足した夢';
    doc.querySelector('#write-submit').click();
    await waitFor(() => win.__dsm.getState().dreams.length === 2);

    win.__dsm.navigate('review', { tab: 'metrics' });
    await waitFor(() => doc.querySelector('#backup-save-btn'));
    assertEqual(doc.querySelector('#backup-share-btn'), null, '夢を足すと［共有］が消え［保存］に戻る');
  } finally {
    close();
  }
});

test('マイルストーンの目標を変える', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '船を買う' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = addMilestone(
    s,
    dId,
    { title: '頭金をためる', target: { metricId: mId, value: 500, reason: '初回の試算', checkedAt: '2026-01-01' } },
    '2026-01-01'
  );
  const msId = s.dreams[0].milestones[0].id;
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    win.__DSM_TODAY = '2026-06-15';
    win.__dsm.navigate('dream', { dreamId: dId });
    await waitFor(() => doc.querySelector(`[data-ms-toggle="${msId}"]`));

    // マイルストーンの行を開いて「目標を変える」を押す
    doc.querySelector(`[data-ms-toggle="${msId}"]`).click();
    await waitFor(() => doc.querySelector(`[data-action="target"][data-ms-id="${msId}"]`));
    doc.querySelector(`[data-action="target"][data-ms-id="${msId}"]`).click();
    await waitFor(() => doc.querySelector('#wt-val'));

    doc.querySelector('#wt-val').value = '600';
    doc.querySelector('#wt-reason').value = '維持費も見込んだ';
    doc.querySelector('#write-submit').click();

    await waitFor(() => {
      const st = win.__dsm.getState();
      return st.dreams[0].milestones[0].target.history.length === 2;
    });

    const hist = win.__dsm.getState().dreams[0].milestones[0].target.history;
    assertEqual(hist.length, 2, 'history が2つ');
    assertEqual(hist[0].value, 500);
    assertEqual(hist[1].value, 600);

    // ふり返りの「目標の変わり方」に出る
    win.__dsm.navigate('review', { tab: 'targets' });
    await waitFor(() => doc.querySelector('.hist'));
    const histText = doc.querySelector('.hist').textContent;
    assert(histText.includes('500万円 → 600万円'), `目標の変わり方に 500万円 → 600万円 が出ること (${histText})`);
  } finally {
    close();
  }
});

test('画面：進み具合の％（100%届いた・今の数字なし）', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mId = s.metrics[0].id;
  s = addDream(s, { title: '数字ありの夢' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mId, value: 1200, reason: '試算', checkedAt: '2026-01-01' }, '2026-01-01');
  await saveState(s);

  const { doc, win, close } = await openApp();
  try {
    // 今の数字が無いときは％を出さず「今の数字を入れる」を出す
    win.__dsm.navigate('dream', { dreamId: dId });
    await waitFor(() => doc.querySelector('.bignum'));
    const emptyBig = doc.querySelector('.bignum');
    assert(!emptyBig.textContent.includes('%'), '今の数字が無いときは％を出さない');
    assert(emptyBig.querySelector('#dream-enter-metric') !== null, '「今の数字を入れる」ボタンが出る');

    // 今の数字が目標を超えたら 100% と「届いた」を出す
    s = setMetricValue(s, mId, 1300, '2026-06-01');
    await saveState(s);
    await win.__dsm.reload();
    win.__dsm.navigate('dream', { dreamId: dId });
    await waitFor(() => doc.querySelector('.bignum b'));
    assertEqual(doc.querySelector('.bignum b').textContent.trim(), '100%', '目標を超えたら100%');
    assert(doc.querySelector('.reached-tag') !== null, '「届いた」の印が出る');
    assertEqual(doc.querySelector('.reached-tag').textContent.trim(), '届いた');
  } finally {
    close();
  }
});

test('画面：画面写真用の作り物データを準備', async () => {
  await clearAll();
  const pBieiDream = await putPhoto(await makeDummyPhotoBlob('#2c4b85', '#172348', '丘の星夜'));
  const pBieiVisit = await putPhoto(await makeDummyPhotoBlob('#5388c9', '#a6c77c', '夏の丘'));
  const pPragueDream = await putPhoto(await makeDummyPhotoBlob('#6c568c', '#c99374', '赤い屋根'));
  const pIcelandDream = await putPhoto(await makeDummyPhotoBlob('#1f6b6e', '#17244d', 'オーロラ'));

  let s = setBirth(emptyState(), '1996-04-01');
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mSave = s.metrics[0].id;
  s = setMetricValue(s, mSave, 120, '2024-04-01');
  s = setMetricValue(s, mSave, 180, '2025-04-01');
  s = setMetricValue(s, mSave, 240, '2025-11-01');
  s = setMetricValue(s, mSave, 310, '2026-05-01');

  // 夢1：マイルストーン5つ（6つ星）
  s = addDream(s, { title: '望遠鏡で土星の輪を見る' }, '2024-06-01');
  const d1 = s.dreams[0].id;
  s = setDreamTarget(s, d1, { metricId: mSave, value: 400, reason: '口径20cmの望遠鏡と観測遠征の費用', checkedAt: '2025-06-01' }, '2025-06-01');
  s = setDreamTarget(s, d1, { metricId: mSave, value: 500, reason: '赤道儀と撮影用カメラを追加したため', checkedAt: '2026-10-01' }, '2026-10-01');
  s = addMilestone(s, d1, { title: '星座早見盤で夏の星座を覚える', deadlineAge: 28 }, '2024-06-01');
  s = addMilestone(s, d1, { title: '双眼鏡で月のクレーターを見る', deadlineAge: 29 }, '2024-06-01');
  s = addMilestone(s, d1, { title: '貯金 200万円をこえる', deadlineAge: 30, target: { metricId: mSave, value: 200 } }, '2024-06-01');
  s = addMilestone(s, d1, { title: '貯金 350万円をためる', deadlineAge: 33, target: { metricId: mSave, value: 350 } }, '2024-06-01');
  s = addMilestone(s, d1, { title: '高原の観測所で一晩すごす', deadlineAge: 35 }, '2024-06-01');
  s = setMilestoneDone(s, d1, s.dreams[0].milestones[0].id, '2024-09-15');
  s = setMilestoneDone(s, d1, s.dreams[0].milestones[1].id, '2025-02-20');
  s = setMilestoneDone(s, d1, s.dreams[0].milestones[2].id, '2025-11-10');

  // 夢2：マイルストーン3つ（4つ星）
  s = addDream(s, { title: '海辺の小さなアトリエ' }, '2025-01-10');
  const d2 = s.dreams[1].id;
  s = addMilestone(s, d2, { title: '水彩画を10枚えがく', deadlineAge: 31 }, '2025-01-10');
  s = addMilestone(s, d2, { title: '海の町の物件を見に行く', deadlineAge: 34 }, '2025-01-10');
  s = addMilestone(s, d2, { title: '小さな個展をひらく', deadlineAge: null }, '2025-01-10');
  s = setMilestoneDone(s, d2, s.dreams[1].milestones[0].id, '2025-08-03');

  // 夢3：マイルストーン2つ（3つ星・かなえた夢）
  s = addDream(s, { title: 'ピアノで一曲を弾き切る' }, '2024-02-01');
  const d3 = s.dreams[2].id;
  s = addMilestone(s, d3, { title: '楽譜を最後まで読む', deadlineAge: 29 }, '2024-02-01');
  s = addMilestone(s, d3, { title: '録音して聞き直す', deadlineAge: 30 }, '2024-02-01');
  s = setMilestoneDone(s, d3, s.dreams[2].milestones[0].id, '2024-11-12');
  s = setMilestoneDone(s, d3, s.dreams[2].milestones[1].id, '2025-05-18');
  s = achieveDream(s, d3, '2025-06-01');

  // 行きたい場所（行った所・行っていない所・写真あり）
  s = addPlace(s, { name: '美瑛の丘', area: 'domestic', memo: '夏の星空' });
  s = setPlacePhoto(s, s.places[0].id, 'dream', pBieiDream);
  s = visitPlace(s, s.places[0].id, '2025-08-14');
  s = setPlacePhoto(s, s.places[0].id, 'visit', pBieiVisit);

  s = addPlace(s, { name: '屋久島', area: 'domestic', memo: '縄文杉' });
  s = visitPlace(s, s.places[1].id, '2024-10-05');

  s = addPlace(s, { name: 'プラハ', area: 'abroad', memo: '古い橋' });
  s = setPlacePhoto(s, s.places[2].id, 'dream', pPragueDream);
  s = visitPlace(s, s.places[2].id, '2026-03-22');

  s = addPlace(s, { name: 'アイスランド', area: 'abroad', deadlineAge: 35, memo: 'オーロラ' });
  s = setPlacePhoto(s, s.places[3].id, 'dream', pIcelandDream);

  s = addPlace(s, { name: '阿蘇', area: 'domestic', deadlineAge: 32, memo: '朝の雲海' });

  s = { ...s, lastBackupAt: '2026-08-01' };
  await saveState(s);
  assertEqual(s.dreams.length, 3, '夢3つ');
  assertEqual(s.places.length, 5, '場所5つ');
});
