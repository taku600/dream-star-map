import { starCountOf, chooseConstellation, constellationById } from './sky.js';

function nextId(prefix, items) {
  const existing = new Set(items.map((x) => x.id));
  let n = items.length + 1;
  while (existing.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

function assertValidMetricValue(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error('今の数字は0以上の数を入れてください');
  }
}

function assertValidTargetValue(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error('目標の数字は0より大きい数を入れてください');
  }
}

function usedConstellationIds(state, excludeDreamId = null) {
  return state.dreams
    .filter((d) => d.id !== excludeDreamId && d.shelvedAt == null && d.constellation)
    .map((d) => d.constellation.id);
}

function removeDismissed(dismissed, key) {
  if (!dismissed || !(key in dismissed)) return dismissed || {};
  const next = { ...dismissed };
  delete next[key];
  return next;
}

function normalizeTargetInput(target, today) {
  if (target == null) return null;
  if (Array.isArray(target.history)) {
    for (const h of target.history) {
      assertValidTargetValue(h.value);
    }
    return {
      metricId: target.metricId,
      history: target.history.map((h) => ({ ...h })),
    };
  }
  assertValidTargetValue(target.value);
  return {
    metricId: target.metricId,
    history: [
      {
        value: target.value,
        reason: target.reason ?? '',
        checkedAt: target.checkedAt || today || '',
        setAt: today || '',
      },
    ],
  };
}

export function emptyState() {
  return {
    app: 'dream-star-map',
    version: 1,
    birth: null,
    metrics: [],
    dreams: [],
    places: [],
    dismissed: {},
    lastBackupAt: null,
  };
}

export function setBirth(s, birth) {
  return { ...s, birth: birth || null };
}

export function addMetric(s, { name, unit }) {
  const id = nextId('m_', s.metrics);
  const metric = { id, name, unit, values: [] };
  return {
    ...s,
    metrics: [...s.metrics, metric],
  };
}

export function setMetricValue(s, metricId, value, today) {
  assertValidMetricValue(value);
  const idx = s.metrics.findIndex((m) => m.id === metricId);
  if (idx === -1) return s;

  const entry = { date: today, value, at: new Date().toISOString() };
  const metrics = s.metrics.map((m, i) =>
    i === idx ? { ...m, values: [...m.values, entry] } : m
  );
  return {
    ...s,
    metrics,
    dismissed: removeDismissed(s.dismissed, `metric:${metricId}`),
  };
}

export function currentValue(s, metricId) {
  const m = s.metrics.find((x) => x.id === metricId);
  if (!m || m.values.length === 0) return null;

  let latest = m.values[0];
  for (let i = 1; i < m.values.length; i++) {
    const v = m.values[i];
    if (v.date >= latest.date) {
      latest = v;
    }
  }
  return latest.value;
}

export function addDream(s, { title }, today) {
  const id = nextId('d_', s.dreams);
  const used = usedConstellationIds(s);
  const pick = chooseConstellation(1, used);
  const dream = {
    id,
    title,
    createdAt: today,
    target: null,
    milestones: [],
    constellation: { id: pick.id, starCount: 1 },
    achievedAt: null,
    shelvedAt: null,
  };
  return {
    ...s,
    dreams: [...s.dreams, dream],
  };
}

export function renameDream(s, dreamId, title) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;
  const dreams = s.dreams.map((d, i) => (i === idx ? { ...d, title } : d));
  return { ...s, dreams };
}

export function setDreamTarget(s, dreamId, { metricId, value, reason = '', checkedAt }, today) {
  assertValidTargetValue(value);
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const prev = s.dreams[idx];
  const prevHistory = prev.target && Array.isArray(prev.target.history) ? prev.target.history : [];
  const entry = {
    value,
    reason: reason ?? '',
    checkedAt: checkedAt || today,
    setAt: today,
  };
  const nextDream = {
    ...prev,
    target: {
      metricId,
      history: [...prevHistory, entry],
    },
  };
  const dreams = s.dreams.map((d, i) => (i === idx ? nextDream : d));
  return {
    ...s,
    dreams,
    dismissed: removeDismissed(s.dismissed, `target:${dreamId}`),
  };
}

export function addMilestone(s, dreamId, { title, deadlineAge = null, target = null, memo = '' }, today = '') {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const normTarget = normalizeTargetInput(target, today);
  const prev = s.dreams[idx];
  const msId = nextId('ms_', prev.milestones);
  const ms = {
    id: msId,
    title,
    deadlineAge: deadlineAge ?? null,
    target: normTarget,
    doneAt: null,
    memo: memo ?? '',
  };
  const nextMilestones = [...prev.milestones, ms];
  const newCount = nextMilestones.length + 1;
  const used = usedConstellationIds(s, dreamId);
  const pick = chooseConstellation(newCount, used);

  const nextDream = {
    ...prev,
    milestones: nextMilestones,
    constellation: { id: pick.id, starCount: newCount },
  };
  const dreams = s.dreams.map((d, i) => (i === idx ? nextDream : d));
  return { ...s, dreams };
}

export function removeMilestone(s, dreamId, msId) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const prev = s.dreams[idx];
  const nextMilestones = prev.milestones.filter((m) => m.id !== msId);
  if (nextMilestones.length === prev.milestones.length) return s;

  const newCount = nextMilestones.length + 1;
  const used = usedConstellationIds(s, dreamId);
  const pick = chooseConstellation(newCount, used);

  const nextDream = {
    ...prev,
    milestones: nextMilestones,
    constellation: { id: pick.id, starCount: newCount },
  };
  const dreams = s.dreams.map((d, i) => (i === idx ? nextDream : d));
  return { ...s, dreams };
}

export function moveMilestone(s, dreamId, from, to) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const prev = s.dreams[idx];
  const n = prev.milestones.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return s;

  const nextMilestones = [...prev.milestones];
  const [moved] = nextMilestones.splice(from, 1);
  nextMilestones.splice(to, 0, moved);

  const dreams = s.dreams.map((d, i) =>
    i === idx ? { ...prev, milestones: nextMilestones } : d
  );
  return { ...s, dreams };
}

export function setMilestoneDone(s, dreamId, msId, todayOrNull) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const prev = s.dreams[idx];
  const msIdx = prev.milestones.findIndex((m) => m.id === msId);
  if (msIdx === -1) return s;

  const nextMilestones = prev.milestones.map((m, i) =>
    i === msIdx ? { ...m, doneAt: todayOrNull ?? null } : m
  );
  const dreams = s.dreams.map((d, i) =>
    i === idx ? { ...prev, milestones: nextMilestones } : d
  );
  return { ...s, dreams };
}

export function setMilestoneTarget(
  s,
  dreamId,
  msId,
  { metricId, value, reason = '', checkedAt },
  today
) {
  assertValidTargetValue(value);
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const prev = s.dreams[idx];
  const msIdx = prev.milestones.findIndex((m) => m.id === msId);
  if (msIdx === -1) return s;

  const prevMs = prev.milestones[msIdx];
  const prevHistory =
    prevMs.target && Array.isArray(prevMs.target.history) ? prevMs.target.history : [];
  const entry = {
    value,
    reason: reason ?? '',
    checkedAt: checkedAt || today,
    setAt: today,
  };
  const nextMs = {
    ...prevMs,
    target: {
      metricId,
      history: [...prevHistory, entry],
    },
  };
  const nextMilestones = prev.milestones.map((m, i) => (i === msIdx ? nextMs : m));
  const dreams = s.dreams.map((d, i) =>
    i === idx ? { ...prev, milestones: nextMilestones } : d
  );
  return { ...s, dreams };
}

export function previewConstellationChange(s, dreamId, newStarCount) {
  const dream = s.dreams.find((d) => d.id === dreamId);
  if (!dream) return null;

  const used = usedConstellationIds(s, dreamId);
  const curId = dream.constellation
    ? dream.constellation.id
    : chooseConstellation(starCountOf(dream), used).id;
  const curStarCount = starCountOf(dream);
  if (newStarCount === curStarCount) return null;

  const nextPick = chooseConstellation(newStarCount, used);
  if (nextPick.id === curId) return null;

  const fromC = constellationById(curId);
  const toC = constellationById(nextPick.id);
  return {
    fromJa: fromC ? fromC.ja : curId,
    toJa: toC ? toC.ja : nextPick.id,
  };
}

export function dreamProgress(s, dreamId) {
  const dream = s.dreams.find((d) => d.id === dreamId);
  if (!dream) {
    return { percent: null, reached: false, current: null, target: null };
  }

  if (dream.target && Array.isArray(dream.target.history) && dream.target.history.length > 0) {
    const targetVal = dream.target.history[dream.target.history.length - 1].value;
    const curVal = currentValue(s, dream.target.metricId);
    if (curVal === null) {
      return { percent: null, reached: false, current: null, target: targetVal };
    }
    const reached = curVal >= targetVal;
    const percent = Math.min(100, Math.max(0, Math.round((curVal / targetVal) * 100)));
    return { percent, reached, current: curVal, target: targetVal };
  }

  const total = dream.milestones.length;
  const done = dream.milestones.filter((m) => m.doneAt != null).length;
  if (total === 0) {
    return { percent: 0, reached: false, current: 0, target: 0 };
  }
  const percent = Math.round((done / total) * 100);
  return { percent, reached: done >= total, current: done, target: total };
}

export function milestoneReached(s, dreamId, msId) {
  const dream = s.dreams.find((d) => d.id === dreamId);
  if (!dream) return false;
  const ms = dream.milestones.find((m) => m.id === msId);
  if (!ms || ms.doneAt != null) return false;
  if (!ms.target || !Array.isArray(ms.target.history) || ms.target.history.length === 0) {
    return false;
  }
  const curVal = currentValue(s, ms.target.metricId);
  if (curVal === null) return false;
  const targetVal = ms.target.history[ms.target.history.length - 1].value;
  return curVal >= targetVal;
}

export function changeConstellation(s, dreamId, newId) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;

  const dream = s.dreams[idx];
  const nextC = constellationById(newId);
  if (!nextC) return s;

  const curC = dream.constellation ? constellationById(dream.constellation.id) : null;
  const requiredStars = curC ? curC.stars.length : starCountOf(dream);
  if (nextC.stars.length !== requiredStars) return s;

  const nextDream = {
    ...dream,
    constellation: { id: newId, starCount: starCountOf(dream) },
  };
  const dreams = s.dreams.map((d, i) => (i === idx ? nextDream : d));
  return { ...s, dreams };
}

export function achieveDream(s, dreamId, today) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;
  const dreams = s.dreams.map((d, i) => (i === idx ? { ...d, achievedAt: today } : d));
  return { ...s, dreams };
}

export function shelveDream(s, dreamId, today) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;
  const dreams = s.dreams.map((d, i) => (i === idx ? { ...d, shelvedAt: today } : d));
  return { ...s, dreams };
}

export function unshelveDream(s, dreamId) {
  const idx = s.dreams.findIndex((d) => d.id === dreamId);
  if (idx === -1) return s;
  const prev = s.dreams[idx];
  if (prev.shelvedAt == null) return s;

  const used = usedConstellationIds(s, dreamId);
  const count = starCountOf(prev);
  let constellation = prev.constellation;
  if (!constellation || used.includes(constellation.id)) {
    const pick = chooseConstellation(count, used);
    constellation = { id: pick.id, starCount: count };
  }

  const dreams = s.dreams.map((d, i) =>
    i === idx ? { ...prev, shelvedAt: null, constellation } : d
  );
  return { ...s, dreams };
}

export function deleteShelvedDream(s, dreamId) {
  const dream = s.dreams.find((d) => d.id === dreamId);
  if (!dream || dream.shelvedAt == null) return s;
  return {
    ...s,
    dreams: s.dreams.filter((d) => d.id !== dreamId),
  };
}

function parseYMD(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y, m, d };
}

export function deadlineText(s, deadlineAge, today) {
  if (deadlineAge == null) return '';
  if (!s || !s.birth) return '生年月日を入れると出ます';

  const b = parseYMD(s.birth);
  const t = parseYMD(today);
  let age = t.y - b.y;
  if (t.m < b.m || (t.m === b.m && t.d < b.d)) {
    age--;
  }
  const remain = deadlineAge - age;
  if (remain <= 0) return '期限を過ぎた';
  return `${deadlineAge}歳まで あと${remain}年`;
}

export function addPlace(s, { name, area = 'domestic', deadlineAge = null, memo = '' }) {
  const id = nextId('p_', s.places);
  const place = {
    id,
    name,
    area,
    deadlineAge: deadlineAge ?? null,
    visitedAt: null,
    memo: memo ?? '',
    dreamPhotoId: null,
    visitPhotoId: null,
  };
  return {
    ...s,
    places: [...s.places, place],
  };
}

export function visitPlace(s, placeId, today) {
  const idx = s.places.findIndex((p) => p.id === placeId);
  if (idx === -1) return s;
  const places = s.places.map((p, i) => (i === idx ? { ...p, visitedAt: today } : p));
  return { ...s, places };
}

export function setPlacePhoto(s, placeId, kind, photoId) {
  const idx = s.places.findIndex((p) => p.id === placeId);
  if (idx === -1) return s;
  if (kind !== 'dream' && kind !== 'visit') return s;

  const field = kind === 'dream' ? 'dreamPhotoId' : 'visitPhotoId';
  const places = s.places.map((p, i) => (i === idx ? { ...p, [field]: photoId ?? null } : p));
  return { ...s, places };
}
