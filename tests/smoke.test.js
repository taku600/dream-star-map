import { test, assert } from './harness.js';
import { openIframe } from './util.js';

test('smoke：はじめの画面が開く', async () => {
  const { doc, close } = await openIframe('../index.html');
  try {
    const home = doc.getElementById('home');
    assert(home !== null, '#home が見つからない');
  } finally {
    close();
  }
});
