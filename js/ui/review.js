import { constellationById } from '../sky.js';

function formatNum(n) {
  return Number(n).toLocaleString('ja-JP');
}

function monthsAgoText(lastBackupAt, today) {
  if (!lastBackupAt) return 'まだ保存していません';
  const [y1, m1] = lastBackupAt.split('-').map(Number);
  const [y2, m2] = today.split('-').map(Number);
  const diff = (y2 - y1) * 12 + (m2 - m1);
  if (diff <= 0) return `前回 ${lastBackupAt.replace(/-/g, '.')}`;
  return `前回 ${diff}か月前`;
}

function buildMetricChartSVG(metric, targetVal) {
  const values = [...(metric.values || [])].sort((a, b) => a.date.localeCompare(b.date));
  const w = 310;
  const h = 128;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const nums = values.map((v) => v.value);
  if (targetVal != null) nums.push(targetVal);
  const minV = Math.min(0, ...nums);
  const maxV = Math.max(1, ...nums) * 1.08;
  const spanV = Math.max(1, maxV - minV);

  const yOf = (v) => padT + plotH - ((v - minV) / spanV) * plotH;
  const xOf = (i) =>
    values.length <= 1
      ? padL + plotW / 2
      : padL + (i / (values.length - 1)) * plotW;

  let out = `<line x1="0" y1="${(padT + plotH).toFixed(1)}" x2="${w}" y2="${(padT + plotH).toFixed(1)}" stroke="rgba(244,238,220,.15)"/>`;

  if (targetVal != null) {
    const ty = yOf(targetVal).toFixed(1);
    out += `<line x1="0" y1="${ty}" x2="${w}" y2="${ty}" stroke="#d9b871" stroke-opacity=".55" stroke-dasharray="3 4"/>`;
  }

  if (values.length > 0) {
    const pts = values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v.value).toFixed(1)}`).join(' ');
    if (values.length > 1) {
      out += `<polyline points="${pts}" fill="none" stroke="#f4eedc" stroke-opacity=".85" stroke-width="1.5"/>`;
    }
    let prevYr = '';
    values.forEach((v, i) => {
      const cx = xOf(i).toFixed(1);
      const cy = yOf(v.value).toFixed(1);
      const isLast = i === values.length - 1;
      out += `<circle cx="${cx}" cy="${cy}" r="${isLast ? '3.5' : '2.5'}" fill="${isLast ? '#d9b871' : '#f4eedc'}"/>`;
      const yr = v.date.slice(0, 4);
      const label = yr === prevYr ? v.date.slice(0, 7).replace('-', '.') : yr;
      prevYr = yr;
      const showLabel =
        values.length <= 5 ||
        i === 0 ||
        i === values.length - 1 ||
        i % Math.ceil(values.length / 4) === 0;
      if (showLabel) {
        const anchor = i === 0 ? 'start' : isLast ? 'end' : 'middle';
        out += `<text x="${cx}" y="${h - 6}" text-anchor="${anchor}" font-size="10" fill="#8e9bc7" font-family="var(--font-sans)">${label}</text>`;
      }
    });
  }

  return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${out}</svg>`;
}

function collectTargetHistory(state) {
  const items = [];
  const metricMap = new Map((state.metrics || []).map((m) => [m.id, m]));

  for (const d of state.dreams || []) {
    if (d.target && Array.isArray(d.target.history)) {
      const m = metricMap.get(d.target.metricId);
      const unit = m ? m.unit : '';
      const mName = m ? m.name : '';
      d.target.history.forEach((h, idx) => {
        const prev = idx > 0 ? d.target.history[idx - 1] : null;
        const text = prev
          ? `${d.title}の目標を ${formatNum(prev.value)}${unit} → ${formatNum(h.value)}${unit} に変えた`
          : `${d.title}の目標を ${mName} ${formatNum(h.value)}${unit} に決めた`;
        items.push({
          date: h.setAt || h.checkedAt || d.createdAt || '',
          text,
          sub: h.reason ? `根拠：${h.reason}` : '',
        });
      });
    }
    for (const ms of d.milestones || []) {
      if (ms.target && Array.isArray(ms.target.history)) {
        const m = metricMap.get(ms.target.metricId);
        const unit = m ? m.unit : '';
        ms.target.history.forEach((h, idx) => {
          const prev = idx > 0 ? ms.target.history[idx - 1] : null;
          const text = prev
            ? `「${ms.title}」の目標を ${formatNum(prev.value)}${unit} → ${formatNum(h.value)}${unit} に変えた`
            : `「${ms.title}」の目標を ${formatNum(h.value)}${unit} に決めた`;
          items.push({
            date: h.setAt || h.checkedAt || d.createdAt || '',
            text,
            sub: h.reason ? `根拠：${h.reason}` : `夢：${d.title}`,
          });
        });
      }
    }
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}

function collectAchievedHistory(state) {
  const items = [];
  for (const d of state.dreams || []) {
    const c = constellationById(d.constellation && d.constellation.id);
    if (d.achievedAt) {
      items.push({
        date: d.achievedAt,
        text: `夢「${d.title}」をかなえた`,
        sub: c ? `${c.ja}が金色に光った` : 'かなえた星座',
      });
    }
    (d.milestones || []).forEach((ms, idx) => {
      if (ms.doneAt) {
        items.push({
          date: ms.doneAt,
          text: `「${ms.title}」をかなえた`,
          sub: c ? `${c.ja}の${idx + 1}つ目の星が光った` : d.title,
        });
      }
    });
  }
  for (const p of state.places || []) {
    if (p.visitedAt) {
      items.push({
        date: p.visitedAt,
        text: `${p.name} に行った`,
        sub: p.memo || (p.area === 'abroad' ? '海外の旅券スタンプ' : '国内の旅券スタンプ'),
      });
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

function renderGroupedHistory(items, esc, emptyText) {
  if (items.length === 0) {
    return `<div class="review-empty">${esc(emptyText)}</div>`;
  }
  let html = '';
  let lastYr = '';
  for (const it of items) {
    const yr = (it.date || '').slice(0, 4) || '記録';
    if (yr !== lastYr) {
      html += `<div class="yr">${esc(yr)}</div>`;
      lastYr = yr;
    }
    html += `<div class="it">${esc(it.text)}${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</div>`;
  }
  return `<div class="hist">${html}</div>`;
}

export function renderReview(container, ctx, uiState = {}) {
  const {
    state,
    today,
    esc,
    onOpenSetup,
    onUnshelveDream,
    onDeleteShelvedDream,
    backupStatus = 'idle',
    onPrepareBackup,
    onShareBackup,
    onRestoreBackupFile,
  } = ctx;

  const tab = uiState.tab || 'metrics';
  const confirmDeleteId = uiState.confirmDeleteId || null;
  const shelvedDreams = (state.dreams || []).filter((d) => d.shelvedAt != null);

  let bodyHtml = '';
  if (tab === 'metrics') {
    const metrics = state.metrics || [];
    const chartsHtml = metrics
      .map((m) => {
        let maxTarget = null;
        for (const d of state.dreams || []) {
          if (d.shelvedAt != null) continue;
          if (d.target && d.target.metricId === m.id && d.target.history && d.target.history.length > 0) {
            const v = d.target.history[d.target.history.length - 1].value;
            if (maxTarget == null || v > maxTarget) maxTarget = v;
          }
        }
        return `
          <div class="chart glass">
            <div class="t">
              <span>${esc(m.name)}（入れた数字）</span>
              <b>${maxTarget != null ? `目標 ${formatNum(maxTarget)}${esc(m.unit)}` : ''}</b>
            </div>
            ${buildMetricChartSVG(m, maxTarget)}
          </div>
        `;
      })
      .join('');

    const recentEvents = [
      ...collectTargetHistory(state).slice(0, 2),
      ...collectAchievedHistory(state).slice(0, 2),
    ].sort((a, b) => b.date.localeCompare(a.date));

    bodyHtml = `
      ${chartsHtml || '<div class="review-empty">まだ数字の記録がありません</div>'}
      ${recentEvents.length > 0 ? renderGroupedHistory(recentEvents, esc, '') : ''}
    `;
  } else if (tab === 'targets') {
    bodyHtml = renderGroupedHistory(
      collectTargetHistory(state),
      esc,
      '目標の記録はまだありません'
    );
  } else if (tab === 'achieved') {
    bodyHtml = renderGroupedHistory(
      collectAchievedHistory(state),
      esc,
      'かなえた記録はまだありません'
    );
  } else if (tab === 'shelved') {
    if (shelvedDreams.length === 0) {
      bodyHtml = '<div class="review-empty">しまった夢はありません</div>';
    } else {
      bodyHtml = `<div class="shelved-list">${shelvedDreams
        .map(
          (d) => `
            <div class="shelved-card glass" data-shelved-id="${esc(d.id)}">
              <div class="shelved-info">
                <div class="shelved-title">${esc(d.title)}</div>
                <div class="shelved-date">しまった日：${esc((d.shelvedAt || '').replace(/-/g, '.'))}</div>
              </div>
              <div class="shelved-actions">
                <button type="button" class="btn-chip is-gold" data-unshelve="${esc(d.id)}">星図に戻す</button>
                <button type="button" class="btn-chip is-danger" data-ask-delete="${esc(d.id)}">消す</button>
              </div>
            </div>
          `
        )
        .join('')}</div>`;
    }
  }

  const confirmDream = confirmDeleteId
    ? shelvedDreams.find((d) => d.id === confirmDeleteId)
    : null;

  const confirmModalHtml = confirmDream
    ? `
      <div class="modal-backdrop" id="delete-confirm-backdrop">
        <div class="modal-card glass confirm-modal" id="delete-confirm-modal">
          <h3>本当に消しますか？</h3>
          <p>「${esc(confirmDream.title)}」を消すと、元には戻せません。</p>
          <div class="confirm-actions">
            <button type="button" class="btn-ghost" id="delete-cancel">やめる</button>
            <button type="button" class="btn btn-danger" id="delete-ok">消す</button>
          </div>
        </div>
      </div>
    `
    : '';

  const backupSubText =
    backupStatus === 'preparing'
      ? '控えの準備中…'
      : backupStatus === 'ready'
        ? '準備ができました'
        : monthsAgoText(state.lastBackupAt, today);

  const backupBtnHtml =
    backupStatus === 'ready'
      ? '<button type="button" class="backup-go is-ready" id="backup-share-btn">共有</button>'
      : backupStatus === 'preparing'
        ? '<button type="button" class="backup-go" id="backup-save-btn" disabled>準備中…</button>'
        : '<button type="button" class="backup-go" id="backup-save-btn">保存</button>';

  container.innerHTML = `
    <div class="screen-in review-screen">
      <div class="review-head-row">
        <div>
          <div class="kicker">忘れないために</div>
          <h2>ふり返り</h2>
        </div>
        <button type="button" class="top-chip" id="review-birth-btn">生年月日</button>
      </div>

      <div class="seg seg2 review-seg" id="review-seg">
        <button type="button" class="${tab === 'metrics' ? 'on' : ''}" data-rtab="metrics">数字の動き</button>
        <button type="button" class="${tab === 'targets' ? 'on' : ''}" data-rtab="targets">目標</button>
        <button type="button" class="${tab === 'achieved' ? 'on' : ''}" data-rtab="achieved">かなえた順</button>
        <button type="button" class="${tab === 'shelved' ? 'on' : ''}" data-rtab="shelved">しまった夢${shelvedDreams.length ? `(${shelvedDreams.length})` : ''}</button>
      </div>

      <div class="review-scroll">
        ${bodyHtml}
      </div>
    </div>

    <div class="backup glass">
      <div class="backup-info">
        <b>控えの保存・読み込み</b>
        <span id="backup-status-text">${esc(backupSubText)}</span>
      </div>
      <div class="backup-btns">
        ${backupBtnHtml}
        <label class="backup-load" id="backup-load-label">
          読み込む
          <input type="file" accept="application/json,.json" id="backup-load-input" hidden>
        </label>
      </div>
    </div>
    ${confirmModalHtml}
  `;

  container.querySelector('#review-birth-btn').addEventListener('click', onOpenSetup);

  container.querySelectorAll('#review-seg button').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderReview(container, ctx, { tab: btn.dataset.rtab });
    });
  });

  container.querySelectorAll('[data-unshelve]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onUnshelveDream(btn.dataset.unshelve);
    });
  });

  container.querySelectorAll('[data-ask-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderReview(container, ctx, { tab: 'shelved', confirmDeleteId: btn.dataset.askDelete });
    });
  });

  if (confirmDream) {
    container.querySelector('#delete-cancel').addEventListener('click', () => {
      renderReview(container, ctx, { tab: 'shelved', confirmDeleteId: null });
    });
    container.querySelector('#delete-ok').addEventListener('click', () => {
      onDeleteShelvedDream(confirmDream.id);
    });
  }

  const saveBtn = container.querySelector('#backup-save-btn');
  if (saveBtn) saveBtn.addEventListener('click', onPrepareBackup);
  const shareBtn = container.querySelector('#backup-share-btn');
  if (shareBtn) shareBtn.addEventListener('click', onShareBackup);
  const loadInput = container.querySelector('#backup-load-input');
  loadInput.addEventListener('change', () => {
    const file = loadInput.files && loadInput.files[0];
    if (file) onRestoreBackupFile(file);
    loadInput.value = '';
  });
}
