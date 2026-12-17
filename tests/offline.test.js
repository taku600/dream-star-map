import { test, assert, assertEqual, note } from './harness.js';
import { openIframe } from './util.js';
import { clearAll, saveState } from '../js/store.js';
import {
  emptyState,
  setBirth,
  addMetric,
  setMetricValue,
  addDream,
  setDreamTarget,
  addMilestone,
  addPlace,
} from '../js/model.js';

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

test('外から読まない', async () => {
  await clearAll();
  let s = setBirth(emptyState(), '1996-05-10');
  s = addMetric(s, { name: '貯金', unit: '万円' });
  const mId = s.metrics[0].id;
  s = setMetricValue(s, mId, 200, '2026-01-01');
  s = addDream(s, { title: '星を見る旅' }, '2026-01-01');
  const dId = s.dreams[0].id;
  s = setDreamTarget(s, dId, { metricId: mId, value: 400, reason: '試算', checkedAt: '2026-01-01' }, '2026-01-01');
  s = addMilestone(s, dId, { title: '準備する', deadlineAge: 32 }, '2026-01-01');
  s = addPlace(s, { name: '美瑛の丘', area: 'domestic' });
  await saveState(s);

  const { win, doc, close } = await openIframe('../index.html');
  try {
    await waitFor(() => win.__dsm && win.__dsm.ready);
    await win.__dsm.ready;
    await wait(50);

    // はじめの画面 → 夢の画面 → 書く → 旅券 → ふり返り → 設定 をすべて開く
    win.__dsm.navigate('home');
    await wait(40);
    win.__dsm.navigate('dream', { dreamId: dId });
    await wait(40);
    win.__dsm.navigate('write', { mode: 'milestone', dreamId: dId });
    await wait(40);
    win.__dsm.navigate('passport');
    await wait(40);
    win.__dsm.navigate('review', { tab: 'metrics' });
    await wait(40);
    win.__dsm.navigate('setup');
    await wait(40);

    // フォント読み込みを待つ
    if (doc.fonts && doc.fonts.ready) {
      await doc.fonts.ready;
    }

    const entries = win.performance.getEntriesByType('resource');
    assert(entries.length > 0, '読み込んだリソースが1件以上あること');

    const myOrigin = location.origin;
    const external = [];
    for (const e of entries) {
      const u = new URL(e.name, location.href);
      if (u.protocol === 'data:' || u.protocol === 'blob:') continue;
      if (u.origin !== myOrigin) {
        external.push(e.name);
      }
    }
    assertEqual(external, [], '外のサイトから読み込んだファイルが無いこと');

    // 数字用フォントがローカルから読み込まれていること
    const fontLoaded = entries.some((e) => e.name.includes('CormorantGaramond-SemiBold.woff2'));
    assert(fontLoaded, '数字用フォント CormorantGaramond-SemiBold.woff2 がローカルから読み込まれていること');

    note(`読み込んだファイル=${entries.length}件（外部0件）`);
  } finally {
    close();
  }
});
