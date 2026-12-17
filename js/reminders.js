function parseYMD(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y, m, d };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function addMonths(ymd, months) {
  const { y, m, d } = parseYMD(ymd);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, lastDay);
  return `${String(ny).padStart(4, '0')}-${pad2(nm)}-${pad2(nd)}`;
}

function monthsBetween(fromYmd, toYmd) {
  if (!fromYmd || !toYmd || toYmd < fromYmd) return 0;
  const a = parseYMD(fromYmd);
  const b = parseYMD(toYmd);
  let m = (b.y - a.y) * 12 + (b.m - a.m);
  if (toYmd < addMonths(fromYmd, m)) {
    m -= 1;
  }
  return Math.max(0, m);
}

function usedMetricIds(state) {
  const ids = new Set();
  for (const d of state.dreams || []) {
    if (d.shelvedAt != null || d.achievedAt != null) continue;
    if (d.target && d.target.metricId) ids.add(d.target.metricId);
    for (const ms of d.milestones || []) {
      if (ms.target && ms.target.metricId) ids.add(ms.target.metricId);
    }
  }
  return ids;
}

export function reminders(s, today) {
  const out = [];
  const dismissed = (s && s.dismissed) || {};

  // 1. 今の数字（6か月）
  const used = usedMetricIds(s);
  for (const m of s.metrics || []) {
    if (!used.has(m.id)) continue;
    if (!m.values || m.values.length === 0) continue;
    let latestDate = m.values[0].date;
    for (let i = 1; i < m.values.length; i++) {
      if (m.values[i].date > latestDate) latestDate = m.values[i].date;
    }
    const months = monthsBetween(latestDate, today);
    if (months >= 6) {
      const key = `metric:${m.id}`;
      if (dismissed[key] && dismissed[key] >= latestDate && monthsBetween(dismissed[key], today) < 6) continue;
      out.push({
        key,
        kind: 'metric',
        text: `${m.name}の数字を最後に入れたのは${months}か月前`,
      });
    }
  }

  // 2. 目標の見直し（1年 = 12か月）
  for (const d of s.dreams || []) {
    if (d.shelvedAt != null || d.achievedAt != null) continue;
    if (!d.target || !Array.isArray(d.target.history) || d.target.history.length === 0) continue;
    const latest = d.target.history[d.target.history.length - 1];
    const baseDate = latest.checkedAt || latest.setAt;
    if (!baseDate) continue;
    const months = monthsBetween(baseDate, today);
    if (months >= 12) {
      const key = `target:${d.id}`;
      if (dismissed[key] && dismissed[key] >= baseDate && monthsBetween(dismissed[key], today) < 12) continue;
      out.push({
        key,
        kind: 'target',
        text: `${d.title}の目標を見直しませんか`,
      });
    }
  }

  // 3. 控え（3か月、または未保存で夢が1つ以上）
  const backupKey = 'backup';
  if (s.lastBackupAt == null) {
    if ((s.dreams || []).length > 0) {
      if (!(dismissed[backupKey] && monthsBetween(dismissed[backupKey], today) < 3)) {
        out.push({
          key: backupKey,
          kind: 'backup',
          text: '控えを保存',
        });
      }
    }
  } else {
    const months = monthsBetween(s.lastBackupAt, today);
    if (
      months >= 3 &&
      !(dismissed[backupKey] && dismissed[backupKey] >= s.lastBackupAt && monthsBetween(dismissed[backupKey], today) < 3)
    ) {
      out.push({
        key: backupKey,
        kind: 'backup',
        text: '控えを保存',
      });
    }
  }

  return out;
}

export function dismiss(s, key, today) {
  return {
    ...s,
    dismissed: {
      ...(s.dismissed || {}),
      [key]: today,
    },
  };
}
