import { CONSTELLATIONS, POLARIS } from '../data/constellations.js';
import { constellationById, starCountOf } from '../sky.js';
import {
  dreamProgress,
  milestoneReached,
  deadlineText,
  previewConstellationChange,
} from '../model.js';
import { reminders } from '../reminders.js';
import { constellationSVG } from './draw.js';

function formatNum(n) {
  return Number(n).toLocaleString('ja-JP');
}

function formatYearMonth(ymd) {
  if (!ymd) return '';
  const [y, m] = ymd.split('-');
  if (!y || !m) return ymd;
  return `${Number(y)}年${Number(m)}月`;
}

function formatAgeDone(birth, doneAt) {
  if (!birth || !doneAt) return doneAt ? doneAt.replace(/-/g, '.') : '';
  const [by, bm, bd] = birth.split('-').map(Number);
  const [dy, dm, dd] = doneAt.split('-').map(Number);
  let age = dy - by;
  if (dm < bm || (dm === bm && dd < bd)) age--;
  return `${age}歳`;
}

export function renderDream(container, ctx, dreamId, uiState = {}) {
  const {
    state,
    today,
    esc,
    onBack,
    onOpenWrite,
    onToggleMilestoneDone,
    onMoveMilestone,
    onRemoveMilestone,
    onChangeConstellation,
    onAchieveDream,
    onShelveDream,
    onEditTarget,
    onEditMilestoneTarget,
    onDismissReminder,
  } = ctx;

  const dream = (state.dreams || []).find((d) => d.id === dreamId);
  if (!dream) {
    onBack();
    return;
  }

  const c = constellationById(dream.constellation && dream.constellation.id) || POLARIS;
  const needed = starCountOf(dream);
  const dimStars = Math.max(0, c.stars.length - needed);
  const achieved = dream.achievedAt != null;

  const doneSet = new Set();
  (dream.milestones || []).forEach((ms, i) => {
    if (ms.doneAt != null) doneSet.add(i);
  });
  const curIdx = (dream.milestones || []).findIndex((ms) => ms.doneAt == null);

  const prog = dreamProgress(state, dream.id);
  const latestTarget =
    dream.target && Array.isArray(dream.target.history) && dream.target.history.length > 0
      ? dream.target.history[dream.target.history.length - 1]
      : null;
  const metric = latestTarget
    ? (state.metrics || []).find((m) => m.id === dream.target.metricId)
    : null;

  const targetReminder = reminders(state, today).find(
    (r) => r.kind === 'target' && r.key === `target:${dream.id}`
  );

  let bignumHtml = '';
  if (latestTarget && metric) {
    if (prog.percent === null) {
      bignumHtml = `
        <div class="bignum is-empty">
          <button type="button" class="btn-inline" id="dream-enter-metric">今の数字を入れる</button>
          <span>${esc(metric.name)} 目標 ${formatNum(latestTarget.value)}${esc(metric.unit)}まで</span>
        </div>
      `;
    } else {
      bignumHtml = `
        <div class="bignum">
          <b>${prog.percent}%</b>
          <span>
            ${prog.reached ? '<em class="reached-tag">届いた</em> ' : ''}${esc(metric.name)} ${formatNum(prog.current)}${esc(metric.unit)}<br>
            目標 ${formatNum(latestTarget.value)}${esc(metric.unit)}まで
          </span>
        </div>
      `;
    }
  } else if ((dream.milestones || []).length > 0) {
    bignumHtml = `
      <div class="bignum">
        <b>${prog.percent}%</b>
        <span>${prog.target}つのうち ${prog.current}つ かなえた</span>
      </div>
    `;
  } else {
    bignumHtml = `<div class="bignum is-empty"><span>これから</span></div>`;
  }

  const reasonHtml = latestTarget
    ? `<div class="target">根拠：${esc(latestTarget.reason || '未記入')}${latestTarget.checkedAt ? `（${formatYearMonth(latestTarget.checkedAt)}に調べた）` : ''}</div>`
    : '';

  const svg = constellationSVG(c, doneSet, curIdx, {
    dimStars,
    width: 345,
    height: 168,
    pad: 24,
    numbers: true,
    achieved,
    scale: 1,
    id: `d-${dream.id}`,
  });

  const sameCountCandidates =
    c.id === POLARIS.id
      ? []
      : CONSTELLATIONS.filter((x) => x.stars.length === c.stars.length).sort((a, b) => a.rank - b.rank);

  const msHtml = (dream.milestones || [])
    .map((ms, i) => {
      const isDone = ms.doneAt != null;
      const isNow = !achieved && i === curIdx;
      const reached = milestoneReached(state, dream.id, ms.id);
      const cls = isDone ? 'done' : isNow ? 'now' : '';
      let whenHtml = '';
      if (isDone) {
        whenHtml = `${esc(formatAgeDone(state.birth, ms.doneAt))}<br>かなえた`;
      } else if (ms.deadlineAge != null) {
        const dt = deadlineText(state, ms.deadlineAge, today);
        if (dt === '期限を過ぎた' || dt === '生年月日を入れると出ます') {
          whenHtml = `<span class="when-note">${esc(dt)}</span>`;
        } else {
          const parts = dt.split(' ');
          whenHtml = parts.length === 2 ? `${esc(parts[0])}<br>${esc(parts[1])}` : esc(dt);
        }
      } else {
        whenHtml = '期限なし';
      }

      const msTarget =
        ms.target && Array.isArray(ms.target.history) && ms.target.history.length > 0
          ? ms.target.history[ms.target.history.length - 1]
          : null;
      const msMetric = msTarget
        ? (state.metrics || []).find((m) => m.id === ms.target.metricId)
        : null;
      const subLine = msTarget && msMetric
        ? `<small class="ms-sub">${esc(msMetric.name)} ${formatNum(msTarget.value)}${esc(msMetric.unit)}</small>`
        : '';

      const expanded = uiState.expandedMsId === ms.id;
      const removePreview = expanded
        ? previewConstellationChange(state, dream.id, starCountOf(dream) - 1)
        : null;

      return `
        <li class="ms-item ${cls}" data-ms-id="${esc(ms.id)}">
          <button type="button" class="ms-row" data-ms-toggle="${esc(ms.id)}">
            <span class="n">${i + 1}</span>
            <span class="ms-title-wrap">
              <span class="ms-title">${esc(ms.title)}</span>
              ${subLine}
              ${reached ? '<span class="reached-badge" data-reached="1">かなえた？</span>' : ''}
            </span>
            <span class="when">${whenHtml}</span>
          </button>
          ${
            expanded
              ? `<div class="ms-actions">
                  ${
                    removePreview
                      ? `<div class="ms-change-note">消すと星座が ${esc(removePreview.fromJa)} から ${esc(removePreview.toJa)} に変わります</div>`
                      : ''
                  }
                  <div class="ms-action-btns">
                    <button type="button" class="btn-chip ${isDone ? '' : 'is-gold'}" data-action="done" data-ms-id="${esc(ms.id)}">${isDone ? '未達成に戻す' : 'かなえたにする'}</button>
                    <button type="button" class="btn-chip" data-action="target" data-ms-id="${esc(ms.id)}">${msTarget ? '目標を変える' : '目標を付ける'}</button>
                    ${i > 0 ? `<button type="button" class="btn-chip" data-action="up" data-index="${i}">上へ</button>` : ''}
                    ${i < dream.milestones.length - 1 ? `<button type="button" class="btn-chip" data-action="down" data-index="${i}">下へ</button>` : ''}
                    <button type="button" class="btn-chip is-danger" data-action="remove" data-ms-id="${esc(ms.id)}">消す</button>
                  </div>
                </div>`
              : ''
          }
        </li>
      `;
    })
    .join('');

  const pickerHtml = uiState.showConstPicker
    ? `
      <div class="modal-backdrop" id="const-picker-backdrop">
        <div class="modal-card glass">
          <div class="modal-head">
            <h3>星座をえらぶ（${c.stars.length}つ星）</h3>
            <button type="button" class="icon-close" id="const-picker-close">×</button>
          </div>
          <div class="const-list">
            ${sameCountCandidates
              .map(
                (cand) => `
                  <button type="button" class="const-option ${cand.id === c.id ? 'on' : ''}" data-cid="${esc(cand.id)}">
                    <span>${esc(cand.ja)}</span>
                    <small>${cand.id === c.id ? 'いまの星座' : ''}</small>
                  </button>
                `
              )
              .join('')}
          </div>
        </div>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="screen-in detail-screen">
      <div class="detail-topbar">
        <button type="button" class="back-btn" id="dream-back">‹ 星図</button>
        <div class="detail-top-actions">
          <button type="button" class="top-chip" id="dream-edit-target">目標</button>
          ${!achieved ? '<button type="button" class="top-chip is-gold" id="dream-achieve">かなえた</button>' : ''}
          <button type="button" class="top-chip" id="dream-shelve">しまう</button>
        </div>
      </div>
      <div class="detail-scroll">
        ${
          targetReminder
            ? `<div class="reminder-bar" data-reminder-key="${esc(targetReminder.key)}">
                <span class="reminder-text">${esc(targetReminder.text)}</span>
                <div class="reminder-actions">
                  <button type="button" class="reminder-go" id="dream-review-target">見直す</button>
                  <button type="button" class="reminder-close" data-key="${esc(targetReminder.key)}">×</button>
                </div>
              </div>`
            : ''
        }
        <div class="kicker">${achieved ? 'かなえた夢' : '夢'}</div>
        <h2>${esc(dream.title)}</h2>
        ${bignumHtml}
        ${reasonHtml}
        <div class="const" id="detail-const">
          ${svg}
          <button type="button" class="cname" id="dream-const-btn" ${sameCountCandidates.length <= 1 ? 'disabled' : ''}>
            ${esc(c.ja)}　${c.stars.length}つ星${sameCountCandidates.length > 1 ? ' ▾' : ''}
          </button>
        </div>
        ${
          dimStars > 0
            ? `<div class="const-note">ちょうどの星座がないため ${c.stars.length}つ星の星座を使い、余った星は薄く光らせています</div>`
            : ''
        }
        ${
          needed > c.stars.length
            ? `<div class="const-note">28個目より後のマイルストーンは一覧に出ます（星座はエリダヌス座の27個）</div>`
            : ''
        }
        <ol class="ms-list">
          ${msHtml || '<li class="ms-empty">まだマイルストーンがありません</li>'}
        </ol>
        <div class="detail-foot-actions">
          <button type="button" class="btn" id="dream-add-ms">マイルストーンを足す</button>
        </div>
      </div>
    </div>
    ${pickerHtml}
  `;

  container.querySelector('#dream-back').addEventListener('click', onBack);
  container.querySelector('#dream-add-ms').addEventListener('click', () => {
    onOpenWrite({ mode: 'milestone', dreamId: dream.id });
  });
  container.querySelector('#dream-edit-target').addEventListener('click', () => {
    onEditTarget(dream.id);
  });
  const enterMetricBtn = container.querySelector('#dream-enter-metric');
  if (enterMetricBtn) {
    enterMetricBtn.addEventListener('click', () => {
      onOpenWrite({ mode: 'metric', metricId: dream.target ? dream.target.metricId : '' });
    });
  }
  const achieveBtn = container.querySelector('#dream-achieve');
  if (achieveBtn) {
    achieveBtn.addEventListener('click', () => onAchieveDream(dream.id));
  }
  container.querySelector('#dream-shelve').addEventListener('click', () => {
    onShelveDream(dream.id);
  });

  const revBtn = container.querySelector('#dream-review-target');
  if (revBtn) {
    revBtn.addEventListener('click', () => onEditTarget(dream.id));
  }
  container.querySelectorAll('.reminder-close').forEach((b) => {
    b.addEventListener('click', () => onDismissReminder(b.dataset.key));
  });

  const constBtn = container.querySelector('#dream-const-btn');
  if (constBtn && sameCountCandidates.length > 1) {
    constBtn.addEventListener('click', () => {
      renderDream(container, ctx, dreamId, { ...uiState, showConstPicker: true });
    });
  }

  const pickerClose = container.querySelector('#const-picker-close');
  if (pickerClose) {
    pickerClose.addEventListener('click', () => {
      renderDream(container, ctx, dreamId, { ...uiState, showConstPicker: false });
    });
  }
  const pickerBackdrop = container.querySelector('#const-picker-backdrop');
  if (pickerBackdrop) {
    pickerBackdrop.addEventListener('click', (e) => {
      if (e.target === pickerBackdrop) {
        renderDream(container, ctx, dreamId, { ...uiState, showConstPicker: false });
      }
    });
  }
  container.querySelectorAll('.const-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      onChangeConstellation(dream.id, btn.dataset.cid);
    });
  });

  container.querySelectorAll('[data-ms-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.msToggle;
      const nextExpanded = uiState.expandedMsId === id ? null : id;
      renderDream(container, ctx, dreamId, { ...uiState, expandedMsId: nextExpanded });
    });
  });

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.action;
      if (act === 'done') {
        const ms = dream.milestones.find((m) => m.id === btn.dataset.msId);
        onToggleMilestoneDone(dream.id, btn.dataset.msId, ms && ms.doneAt ? null : today);
      } else if (act === 'target') {
        onEditMilestoneTarget(dream.id, btn.dataset.msId);
      } else if (act === 'up') {
        const i = Number(btn.dataset.index);
        onMoveMilestone(dream.id, i, i - 1);
      } else if (act === 'down') {
        const i = Number(btn.dataset.index);
        onMoveMilestone(dream.id, i, i + 1);
      } else if (act === 'remove') {
        onRemoveMilestone(dream.id, btn.dataset.msId);
      }
    });
  });
}
