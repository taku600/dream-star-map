import { test, assert, assertEqual } from './harness.js';
import { shrinkPhoto } from '../js/photo.js';

function makeTestImageBlob(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1f2852';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#d9b871';
  ctx.fillRect(10, 10, Math.max(10, width - 20), Math.max(10, height - 20));
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('テスト画像の作成に失敗'));
    }, 'image/png');
  });
}

async function blobDimensions(blob) {
  const bmp = await createImageBitmap(blob);
  try {
    return { width: bmp.width, height: bmp.height };
  } finally {
    bmp.close();
  }
}

test('写真を縮める', async () => {
  // 4000×3000 -> 1600×1200
  const large = await makeTestImageBlob(4000, 3000);
  const shrunkLarge = await shrinkPhoto(large);
  assertEqual(shrunkLarge.type, 'image/jpeg', 'JPEG 形式');
  assertEqual(await blobDimensions(shrunkLarge), { width: 1600, height: 1200 }, '4000x3000 -> 1600x1200');

  // 1000×800 -> そのまま
  const small = await makeTestImageBlob(1000, 800);
  const shrunkSmall = await shrinkPhoto(small);
  assertEqual(shrunkSmall.type, 'image/jpeg', 'JPEG 形式');
  assertEqual(await blobDimensions(shrunkSmall), { width: 1000, height: 800 }, '1000x800 -> そのまま');

  // 800×3000 -> 427×1600
  const tall = await makeTestImageBlob(800, 3000);
  const shrunkTall = await shrinkPhoto(tall);
  assertEqual(shrunkTall.type, 'image/jpeg', 'JPEG 形式');
  assertEqual(await blobDimensions(shrunkTall), { width: 427, height: 1600 }, '800x3000 -> 427x1600');
});
