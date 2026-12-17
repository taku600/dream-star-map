import {
  setBirth,
  addMetric,
  setMetricValue,
  addDream,
  setDreamTarget,
  addMilestone,
  removeMilestone,
  moveMilestone,
  setMilestoneDone,
  setMilestoneTarget,
  changeConstellation,
  achieveDream,
  shelveDream,
  unshelveDream,
  deleteShelvedDream,
  addPlace,
  visitPlace,
  setPlacePhoto,
} from './model.js';
import { dismiss } from './reminders.js';
import { loadState, saveState, putPhoto, getPhoto, clearAll } from './store.js';
import { makeBackup, readBackup, shareBackup, backupFileName } from './backup.js';
import { shrinkPhoto } from './photo.js';
import { drawSky } from './ui/draw.js';
import { renderSetup } from './ui/setup.js';
import { renderHome } from './ui/home.js';
import { renderDream } from './ui/dream.js';
import { renderWriteSheet } from './ui/write.js';
import { renderPassport } from './ui/passport.js';
import { renderReview } from './ui/review.js';

const TABS = [
  [
    'home',
    '星図',
    '<path d="M10 2l2.2 5.2 5.6.5-4.3 3.7 1.3 5.5L10 14l-4.8 2.9 1.3-5.5L2.2 7.7l5.6-.5z" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  ],
  [
    'passport',
    '旅券',
    '<rect x="4" y="2.5" width="12" height="15" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="10" cy="9" r="3" fill="none" stroke="currentColor" stroke-width="1.1"/>',
  ],
  [
    'write',
    '書く',
    '<path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="1.4"/>',
  ],
  [
    'review',
    'ふり返り',
    '<path d="M3 15h14M5 15V9M9 15V5M13 15v-4" stroke="currentColor" stroke-width="1.4"/>',
  ],
];

const SEEDS = {
  home: 7,
  dream: 21,
  passport: 33,
  review: 44,
  setup: 11,
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getToday() {
  if (typeof window !== 'undefined' && window.__DSM_TODAY) {
    return window.__DSM_TODAY;
  }
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

let state = null;
let currentScreen = 'home';
let currentDreamId = null;
let reviewUiState = { tab: 'metrics' };
let passportUiState = { placeId: null };
let birthSkipped = false;
let toastTimer = null;
let backupState = { status: 'idle', blob: null, name: '', nextState: null };
let stateVersion = 0;
const photoUrls = new Map();

function resetPreparedBackup() {
  backupState = { status: 'idle', blob: null, name: '', nextState: null };
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

async function syncPhotoUrls() {
  const neededIds = new Set();
  for (const p of state.places || []) {
    if (p.dreamPhotoId) neededIds.add(p.dreamPhotoId);
    if (p.visitPhotoId) neededIds.add(p.visitPhotoId);
  }
  for (const [id, url] of photoUrls.entries()) {
    if (!neededIds.has(id)) {
      URL.revokeObjectURL(url);
      photoUrls.delete(id);
    }
  }
  for (const id of neededIds) {
    if (!photoUrls.has(id)) {
      const blob = await getPhoto(id);
      if (blob) {
        photoUrls.set(id, URL.createObjectURL(blob));
      }
    }
  }
}

async function commit(nextState, toastMsg = '') {
  stateVersion++;
  resetPreparedBackup();
  state = nextState;
  await saveState(state);
  await syncPhotoUrls();
  renderCurrent();
  if (toastMsg) showToast(toastMsg);
}

function renderTabbar() {
  const bar = document.getElementById('tabbar');
  if (!bar) return;
  const hide = currentScreen === 'setup' || currentScreen === 'dream';
  bar.hidden = hide;
  if (hide) return;

  bar.innerHTML = TABS.map(([id, label, icon]) => {
    const on = currentScreen === id;
    return `<button type="button" class="tab-btn ${on ? 'on' : ''}" data-tab="${id}">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>
      <span>${label}</span>
    </button>`;
  }).join('');

  bar.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      if (tab === 'write') {
        openWriteSheet({});
      } else {
        closeWriteSheet();
        currentScreen = tab;
        passportUiState = { placeId: null };
        renderCurrent();
      }
    });
  });
}

function closeWriteSheet() {
  const host = document.getElementById('sheet-host');
  if (host) host.innerHTML = '';
}

function showRestoreConfirm(parsed) {
  const host = document.getElementById('dialog-host');
  if (!host) return;
  host.innerHTML = `
    <div class="modal-backdrop" id="restore-backdrop">
      <div class="modal-card glass confirm-modal">
        <h3>控えを読み込む</h3>
        <p>今のデータは置き換わります。よろしいですか？</p>
        <div class="confirm-actions">
          <button type="button" class="btn-ghost" id="restore-cancel">やめる</button>
          <button type="button" class="btn" id="restore-ok">読み込む</button>
        </div>
      </div>
    </div>
  `;
  host.querySelector('#restore-cancel').addEventListener('click', () => {
    host.innerHTML = '';
  });
  host.querySelector('#restore-ok').addEventListener('click', async () => {
    host.innerHTML = '';
    await clearAll();
    for (const [id, blob] of Object.entries(parsed.photos || {})) {
      await putPhoto(blob, id);
    }
    await commit(parsed.state, '控えを読み込みました');
  });
}

function makeCtx() {
  const today = getToday();
  return {
    state,
    today,
    esc,
    photoUrls,
    backupStatus: backupState.status,
    onSaveBirth: async (ymd) => {
      birthSkipped = false;
      currentScreen = 'home';
      await commit(setBirth(state, ymd), '生年月日を保存しました');
    },
    onSkip: () => {
      birthSkipped = true;
      currentScreen = 'home';
      renderCurrent();
    },
    onOpenSetup: () => {
      closeWriteSheet();
      currentScreen = 'setup';
      renderCurrent();
    },
    onOpenDream: (dreamId) => {
      closeWriteSheet();
      currentDreamId = dreamId;
      currentScreen = 'dream';
      renderCurrent();
    },
    onBack: () => {
      closeWriteSheet();
      currentScreen = 'home';
      renderCurrent();
    },
    onOpenPassport: () => {
      closeWriteSheet();
      currentScreen = 'passport';
      passportUiState = { placeId: null };
      renderCurrent();
    },
    onOpenReview: () => {
      closeWriteSheet();
      currentScreen = 'review';
      renderCurrent();
    },
    onOpenWrite: (opts) => openWriteSheet(opts),
    onClose: closeWriteSheet,
    onDismissReminder: async (key) => {
      await commit(dismiss(state, key, today));
    },
    onEditTarget: (dreamId) => {
      openWriteSheet({ mode: 'target', dreamId });
    },
    onEditMilestoneTarget: (dreamId, msId) => {
      openWriteSheet({ mode: 'ms-target', dreamId, msId });
    },
    onToggleMilestoneDone: async (dreamId, msId, doneDate) => {
      await commit(
        setMilestoneDone(state, dreamId, msId, doneDate),
        doneDate ? 'かなえました' : '未達成に戻しました'
      );
    },
    onMoveMilestone: async (dreamId, from, to) => {
      await commit(moveMilestone(state, dreamId, from, to));
    },
    onRemoveMilestone: async (dreamId, msId) => {
      await commit(removeMilestone(state, dreamId, msId), '消しました');
    },
    onChangeConstellation: async (dreamId, newId) => {
      await commit(changeConstellation(state, dreamId, newId), '星座を替えました');
    },
    onAchieveDream: async (dreamId) => {
      await commit(achieveDream(state, dreamId, today), '夢をかなえました');
    },
    onShelveDream: async (dreamId) => {
      currentScreen = 'home';
      await commit(shelveDream(state, dreamId, today), '夢をしまいました');
    },
    onUnshelveDream: async (dreamId) => {
      await commit(unshelveDream(state, dreamId), '星図に戻しました');
    },
    onDeleteShelvedDream: async (dreamId) => {
      reviewUiState = { tab: 'shelved', confirmDeleteId: null };
      await commit(deleteShelvedDream(state, dreamId), '消しました');
    },
    onSubmitMilestone: async ({ dreamId, title, deadlineAge, target }) => {
      const next = addMilestone(state, dreamId, { title, deadlineAge, target }, today);
      closeWriteSheet();
      await commit(next, '足しました');
    },
    onSubmitDream: async ({ title, target }) => {
      let next = addDream(state, { title }, today);
      const newDream = next.dreams[next.dreams.length - 1];
      if (target) {
        let metricId = target.metricId;
        if (target.newMetric) {
          next = addMetric(next, target.newMetric);
          metricId = next.metrics[next.metrics.length - 1].id;
        }
        next = setDreamTarget(
          next,
          newDream.id,
          { metricId, value: target.value, reason: target.reason, checkedAt: target.checkedAt },
          today
        );
      }
      closeWriteSheet();
      currentDreamId = newDream.id;
      currentScreen = 'dream';
      await commit(next, '夢を足しました');
    },
    onSubmitDreamTarget: async ({ dreamId, metricId, newMetric, value, reason, checkedAt }) => {
      let next = state;
      let mId = metricId;
      if (newMetric) {
        next = addMetric(next, newMetric);
        mId = next.metrics[next.metrics.length - 1].id;
      }
      next = setDreamTarget(next, dreamId, { metricId: mId, value, reason, checkedAt }, today);
      closeWriteSheet();
      await commit(next, '目標を保存しました');
    },
    onSubmitMilestoneTarget: async ({ dreamId, msId, metricId, newMetric, value, reason, checkedAt }) => {
      let next = state;
      let mId = metricId;
      if (newMetric) {
        next = addMetric(next, newMetric);
        mId = next.metrics[next.metrics.length - 1].id;
      }
      next = setMilestoneTarget(next, dreamId, msId, { metricId: mId, value, reason, checkedAt }, today);
      closeWriteSheet();
      await commit(next, '目標を保存しました');
    },
    onSubmitMetricValue: async ({ metricId, newMetric, value }) => {
      let next = state;
      let mId = metricId;
      if (newMetric) {
        next = addMetric(next, newMetric);
        mId = next.metrics[next.metrics.length - 1].id;
      }
      next = setMetricValue(next, mId, value, today);
      closeWriteSheet();
      await commit(next, '今の数字を入れました');
    },
    onSubmitPlace: async ({ name, area, deadlineAge, memo }) => {
      const next = addPlace(state, { name, area, deadlineAge, memo });
      closeWriteSheet();
      await commit(next, '場所を足しました');
    },
    onVisitPlace: async (placeId) => {
      passportUiState = { placeId };
      await commit(visitPlace(state, placeId, today), '行ったにしました');
    },
    onUploadPlacePhoto: async (placeId, kind, file) => {
      try {
        const blob = await shrinkPhoto(file, 1600);
        const photoId = await putPhoto(blob);
        passportUiState = { placeId };
        await commit(setPlacePhoto(state, placeId, kind, photoId), '写真を入れました');
      } catch (e) {
        showToast(e && e.message ? e.message : '写真の読み込みに失敗しました');
      }
    },
    onPrepareBackup: async () => {
      if (backupState.status === 'preparing') return;
      const startVersion = stateVersion;
      const baseState = state;
      backupState = { status: 'preparing', blob: null, name: '', nextState: null };
      renderCurrent();
      try {
        const photos = {};
        for (const p of baseState.places || []) {
          if (p.dreamPhotoId) {
            const b = await getPhoto(p.dreamPhotoId);
            if (b) photos[p.dreamPhotoId] = b;
          }
          if (p.visitPhotoId) {
            const b = await getPhoto(p.visitPhotoId);
            if (b) photos[p.visitPhotoId] = b;
          }
        }
        const nextState = { ...baseState, lastBackupAt: today };
        const blob = await makeBackup(nextState, photos);
        if (stateVersion !== startVersion) {
          resetPreparedBackup();
          renderCurrent();
          return;
        }
        backupState = {
          status: 'ready',
          blob,
          name: backupFileName(today),
          nextState,
        };
        renderCurrent();
      } catch (e) {
        resetPreparedBackup();
        renderCurrent();
        showToast(e && e.message ? e.message : '控えの準備に失敗しました');
      }
    },
    onShareBackup: () => {
      if (backupState.status !== 'ready' || !backupState.blob) return;
      const { blob, name, nextState } = backupState;
      const p = shareBackup(blob, name);
      p.then(
        async () => {
          resetPreparedBackup();
          await commit(nextState, '控えを保存しました');
        },
        (e) => {
          if (e && e.name === 'AbortError') {
            showToast('保存しませんでした');
          } else {
            showToast(e && e.message ? e.message : '控えの保存に失敗しました');
          }
        }
      );
    },
    onRestoreBackupFile: async (file) => {
      const res = await readBackup(file);
      if (!res.ok) {
        showToast(res.reason || '控えを読み込めませんでした');
        return;
      }
      showRestoreConfirm(res);
    },
  };
}

function openWriteSheet(opts = {}) {
  const host = document.getElementById('sheet-host');
  if (!host) return;
  renderWriteSheet(host, makeCtx(), opts);
}

function renderCurrent() {
  const host = document.getElementById('home');
  if (!host || !state) return;

  const canvas = document.getElementById('sky-canvas');
  drawSky(canvas, SEEDS[currentScreen] || 7);

  const ctx = makeCtx();
  if (currentScreen === 'setup') {
    renderSetup(host, ctx);
  } else if (currentScreen === 'dream' && currentDreamId) {
    renderDream(host, ctx, currentDreamId);
  } else if (currentScreen === 'passport') {
    renderPassport(host, ctx, passportUiState);
  } else if (currentScreen === 'review') {
    renderReview(host, ctx, reviewUiState);
  } else {
    currentScreen = 'home';
    renderHome(host, ctx);
  }
  renderTabbar();
}

async function reload() {
  stateVersion++;
  resetPreparedBackup();
  state = await loadState();
  await syncPhotoUrls();
  if (!state.birth && !birthSkipped) {
    currentScreen = 'setup';
  } else if (currentScreen === 'setup' && state.birth) {
    currentScreen = 'home';
  }
  renderCurrent();
}

let readyResolve;
const readyPromise = new Promise((r) => {
  readyResolve = r;
});

export async function init() {
  const home = document.getElementById('home');
  if (!home) return null;
  await reload();
  readyResolve();
  return home;
}

if (typeof window !== 'undefined') {
  window.__dsm = {
    ready: readyPromise,
    reload,
    getState: () => state,
    navigate(screen, opts = {}) {
      closeWriteSheet();
      if (screen === 'write') {
        if (opts.dreamId) {
          currentDreamId = opts.dreamId;
          currentScreen = 'dream';
          renderCurrent();
        }
        openWriteSheet(opts);
        return;
      }
      if (screen === 'dream' && opts.dreamId) {
        currentDreamId = opts.dreamId;
      }
      if (screen === 'review' && opts.tab) {
        reviewUiState = { tab: opts.tab };
      }
      if (screen === 'passport') {
        passportUiState = { placeId: opts.placeId || null };
      }
      currentScreen = screen;
      renderCurrent();
    },
  };
  window.addEventListener('resize', () => {
    const canvas = document.getElementById('sky-canvas');
    if (canvas) drawSky(canvas, SEEDS[currentScreen] || 7);
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
