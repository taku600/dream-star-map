import { test, assert, assertEqual, note } from './harness.js';

function parseSwAssets(src) {
  const m = src.match(/const\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
  assert(m !== null, 'sw.js に ASSETS の定義が見つからない');
  const items = [];
  const re = /'([^']+)'|"([^"]+)"/g;
  let hit;
  while ((hit = re.exec(m[1])) !== null) {
    items.push(hit[1] || hit[2]);
  }
  return items;
}

function parseSwCacheName(src) {
  const vm = src.match(/const\s+VERSION\s*=\s*['"]([^'"]+)['"]/);
  assert(vm !== null, 'sw.js に VERSION の定義が見つからない');
  return `dream-star-map-${vm[1]}`;
}

function readPngSize(buf) {
  const u8 = new Uint8Array(buf);
  assert(u8.length >= 24, 'PNG データが短すぎる');
  assertEqual(u8[0], 0x89, 'PNG シグネチャ');
  assertEqual(u8[1], 0x50, 'PNG シグネチャ P');
  assertEqual(u8[2], 0x4e, 'PNG シグネチャ N');
  assertEqual(u8[3], 0x47, 'PNG シグネチャ G');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  return { width: dv.getUint32(16, false), height: dv.getUint32(20, false) };
}

test('sw：配るファイルの一覧とフォルダの中身が同じ', async () => {
  const swRes = await fetch('../sw.js');
  assert(swRes.ok, 'sw.js が読めること');
  const swText = await swRes.text();
  const assets = parseSwAssets(swText);
  assert(assets.length > 0, 'ASSETS が空でないこと');
  assertEqual(new Set(assets).size, assets.length, 'ASSETS に重複が無いこと');

  // run.ps1 が書き出したフォルダの実ファイル一覧と突合する
  const listRes = await fetch('./out/dist-files.json');
  assert(listRes.ok, 'dist-files.json が読めること');
  const actualRaw = await listRes.json();
  assert(Array.isArray(actualRaw) && actualRaw.length > 0, 'フォルダの実ファイル一覧が空でないこと');

  const actual = [...actualRaw].sort();
  const listed = [...assets].sort();

  const missingInSw = actual.filter((f) => !listed.includes(f));
  const extraInSw = listed.filter((f) => !actual.includes(f));
  assertEqual(missingInSw, [], 'フォルダにあるのに sw.js に抜けているファイル');
  assertEqual(extraInSw, [], 'sw.js にあるのにフォルダに無いファイル');
  assertEqual(listed, actual, '配るファイルの一覧とフォルダの中身が同じ');

  // すべてのファイルが 200 OK で取得できること
  for (const path of listed) {
    const r = await fetch(`../${path.replace(/^\.\//, '')}`);
    assert(r.ok, `取得できないファイル: ${path} (${r.status})`);
  }

  // manifest.webmanifest の内容とアイコンの大きさを確認
  const mf = await (await fetch('../manifest.webmanifest')).json();
  assertEqual(mf.name, '夢の星図', 'manifest name');
  assertEqual(mf.short_name, '夢の星図', 'manifest short_name');
  assertEqual(mf.display, 'standalone', 'manifest display');

  for (const sz of [180, 192, 512]) {
    const buf = await (await fetch(`../icons/icon-${sz}.png`)).arrayBuffer();
    const dim = readPngSize(buf);
    assertEqual(dim.width, sz, `icon-${sz}.png の幅`);
    assertEqual(dim.height, sz, `icon-${sz}.png の高さ`);
  }

  note(`ファイル数=${listed.length}`);
});

test('sw：すべてのファイルをキャッシュに残す', async () => {
  assert('serviceWorker' in navigator, 'Service Worker が使える環境であること');

  const swText = await (await fetch('../sw.js')).text();
  const assets = parseSwAssets(swText);
  const cacheName = parseSwCacheName(swText);

  // 既存のキャッシュを消し、クエリ付きURLで確実に install を発火させる
  const existingKeys = await caches.keys();
  for (const k of existingKeys) {
    if (k.startsWith('dream-star-map-')) await caches.delete(k);
  }

  const reg = await navigator.serviceWorker.register(`../sw.js?verify=${Date.now()}`, { scope: '../' });
  try {
    const sw = reg.installing || reg.waiting || reg.active;
    assert(sw !== null, 'Service Worker インスタンスが取得できること');
    if (sw.state !== 'activated') {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('SW の有効化が時間切れ')), 5000);
        sw.addEventListener('statechange', () => {
          if (sw.state === 'activated') {
            clearTimeout(timer);
            resolve();
          } else if (sw.state === 'redundant') {
            clearTimeout(timer);
            reject(new Error('SW が redundant になった'));
          }
        });
      });
    }

    const cache = await caches.open(cacheName);
    const cachedReqs = await cache.keys();
    const cachedPaths = cachedReqs.map((r) => new URL(r.url).pathname);

    assert(cachedPaths.length >= assets.length, `キャッシュ件数(${cachedPaths.length}) >= 一覧(${assets.length})`);
    for (const rel of assets) {
      const expectedPath = new URL(rel, new URL('../', location.href)).pathname;
      assert(cachedPaths.includes(expectedPath), `キャッシュに入っていない: ${rel}`);
    }
    note(`キャッシュ=${cacheName} (${cachedPaths.length}件)`);
  } finally {
    await reg.unregister();
  }
});
