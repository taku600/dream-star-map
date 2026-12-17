import { emptyState } from './model.js';

const DB_NAME = 'dream-star-map';
const DB_VERSION = 1;
const STORE_STATE = 'state';
const STORE_PHOTOS = 'photos';
const STATE_KEY = 'main';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('トランザクションが中断されました'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function newPhotoId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return 'ph_' + crypto.randomUUID();
  }
  return 'ph_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

export async function loadState() {
  const db = await openDB();
  try {
    const tx = db.transaction(STORE_STATE, 'readonly');
    const saved = await reqPromise(tx.objectStore(STORE_STATE).get(STATE_KEY));
    await txDone(tx);
    return saved || emptyState();
  } finally {
    db.close();
  }
}

export async function saveState(s) {
  const db = await openDB();
  try {
    const tx = db.transaction(STORE_STATE, 'readwrite');
    tx.objectStore(STORE_STATE).put(s, STATE_KEY);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function putPhoto(blob, id = null) {
  const photoId = id || newPhotoId();
  const db = await openDB();
  try {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).put(blob, photoId);
    await txDone(tx);
    return photoId;
  } finally {
    db.close();
  }
}

export async function getPhoto(id) {
  const db = await openDB();
  try {
    const tx = db.transaction(STORE_PHOTOS, 'readonly');
    const val = await reqPromise(tx.objectStore(STORE_PHOTOS).get(id));
    await txDone(tx);
    return val || null;
  } finally {
    db.close();
  }
}

export async function deletePhoto(id) {
  const db = await openDB();
  try {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function clearAll() {
  const db = await openDB();
  try {
    const tx = db.transaction([STORE_STATE, STORE_PHOTOS], 'readwrite');
    tx.objectStore(STORE_STATE).clear();
    tx.objectStore(STORE_PHOTOS).clear();
    await txDone(tx);
  } finally {
    db.close();
  }
}
