const APP_ID = 'dream-star-map';
const BACKUP_VERSION = 1;

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function backupFileName(today) {
  return `夢の星図_控え_${today}.json`;
}

export async function makeBackup(s, photos = {}) {
  const encodedPhotos = {};
  for (const [id, blob] of Object.entries(photos || {})) {
    if (!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    encodedPhotos[id] = {
      type: blob.type || 'image/jpeg',
      data: bytesToBase64(bytes),
    };
  }

  const payload = {
    app: APP_ID,
    version: BACKUP_VERSION,
    state: s,
    photos: encodedPhotos,
  };
  return new Blob([JSON.stringify(payload)], { type: 'application/json' });
}

export async function readBackup(file) {
  if (!file || file.size === 0) {
    return { ok: false, reason: 'ファイルが空です' };
  }

  let text;
  try {
    text = await file.text();
  } catch {
    return { ok: false, reason: 'ファイルを読み込めませんでした' };
  }

  if (!text.trim()) {
    return { ok: false, reason: 'ファイルが空です' };
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: '控えのファイルの形が正しくありません' };
  }

  if (!data || typeof data !== 'object' || data.app !== APP_ID || data.version !== BACKUP_VERSION) {
    return { ok: false, reason: 'このアプリの控えではありません' };
  }

  const st = data.state;
  if (
    !st ||
    typeof st !== 'object' ||
    st.app !== APP_ID ||
    st.version !== BACKUP_VERSION ||
    !Array.isArray(st.dreams) ||
    !Array.isArray(st.metrics) ||
    !Array.isArray(st.places)
  ) {
    return { ok: false, reason: '控えの中身が壊れています' };
  }

  const photos = {};
  const rawPhotos = data.photos || {};
  if (typeof rawPhotos !== 'object' || Array.isArray(rawPhotos)) {
    return { ok: false, reason: '写真のデータが壊れています' };
  }

  for (const [id, item] of Object.entries(rawPhotos)) {
    if (!item || typeof item.data !== 'string') {
      return { ok: false, reason: '写真のデータが壊れています' };
    }
    try {
      const bytes = base64ToBytes(item.data);
      photos[id] = new Blob([bytes], { type: item.type || 'image/jpeg' });
    } catch {
      return { ok: false, reason: '写真のデータが壊れています' };
    }
  }

  return { ok: true, state: st, photos };
}

export async function shareBackup(blob, name) {
  const file = new File([blob], name, { type: 'application/json' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }))
  ) {
    await navigator.share({ files: [file], title: name });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
