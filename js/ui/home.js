import { constellationById, starCountOf } from '../sky.js';
import { dreamProgress, deadlineText } from '../model.js';
import { reminders } from '../reminders.js';
import { constellationSVG } from './draw.js';

function doneIndexSet(dream) {
  const s = new Set();
  (dream.milestones || []).forEach((ms, i) => {
    if (ms.doneAt != null) s.add(i);
  });
  return s;
}

function currentIndex(dream) {
  return (dream.milestones || []).findIndex((ms) => ms.doneAt == null);
}

function dreamSubtitle(state, dream, today) {
  if (dream.achievedAt) {
    return `かなえた　${dream.achievedAt.replace(/-/g, '.')}`;
  }
  const prog = dreamProgress(state, dream.id);
  const parts = [];
  if (dream.target && dream.target.history && dream.target.history.length > 0) {
    if (prog.percent === null) {
      parts.push('今の数字を入れる');
    } else if (prog.reached) {
      parts.push('100% 届いた');
    } else {
      parts.push(`${prog.percent}%`);
    }
  } else if ((dream.milestones || []).length > 0) {
    parts.push(`${prog.percent}%`);
  } else {
    parts.push('これから');
  }

  const nextMs = (dream.milestones || []).find((m) => m.doneAt == null && m.deadlineAge != null);
  if (nextMs) {
    const dt = deadlineText(state, nextMs.deadlineAge, today);
    if (dt) parts.push(dt);
  } else if ((dream.milestones || []).length > 0) {
    const anyAge = dream.milestones.some((m) => m.deadlineAge != null);
    if (!anyAge) parts.push('期限なし');
  }
  return parts.join('　');
}

export function renderHome(container, ctx) {
  const { state, today, esc, onOpenDream, onOpenPassport, onOpenWrite, onOpenReview, onDismissReminder } = ctx;
  const activeDreams = (state.dreams || []).filter((d) => d.shelvedAt == null);
  const homeReminders = reminders(state, today).filter((r) => r.kind === 'metric' || r.kind === 'backup');

  const totalPlaces = (state.places || []).length;
  const visitedPlaces = (state.places || []).filter((p) => p.visitedAt != null).length;

  const reminderHtml = homeReminders
    .map((r) => {
      const actionLabel = r.kind === 'metric' ? '入れる' : '保存';
      return `<div class="reminder-bar" data-reminder-key="${esc(r.key)}">
        <span class="reminder-text">${esc(r.text)}</span>
        <div class="reminder-actions">
          <button type="button" class="reminder-go" data-kind="${esc(r.kind)}">${actionLabel}</button>
          <button type="button" class="reminder-close" data-key="${esc(r.key)}" aria-label="閉じる">×</button>
        </div>
      </div>`;
    })
    .join('');

  let mapHtml = '';
  if (activeDreams.length === 0) {
    mapHtml = `
      <div class="empty-sky glass">
        <p>まだ夢がありません。</p>
        <p class="empty-sub">下の「書く」から最初の夢を星図に描きましょう。</p>
        <button type="button" class="btn btn-sm" id="home-add-first">夢を書く</button>
      </div>
    `;
  } else {
    mapHtml = activeDreams
      .map((dream, idx) => {
        const c = constellationById(dream.constellation && dream.constellation.id) || constellationById('POLARIS');
        const starsNeeded = starCountOf(dream);
        const dimStars = Math.max(0, c.stars.length - starsNeeded);
        const done = doneIndexSet(dream);
        const cur = currentIndex(dream);
        const achieved = dream.achievedAt != null;
        const svg = constellationSVG(c, done, cur, {
          dimStars,
          width: 158,
          height: 150,
          pad: 16,
          achieved,
          scale: 0.88,
          id: `h${idx}`,
        });
        const alignRight = idx % 2 === 1;
        const sub = dreamSubtitle(state, dream, today);

        return `
          <button type="button" class="dream-band ${alignRight ? 'is-alt' : ''} ${achieved ? 'is-achieved' : ''}" data-dream-id="${esc(dream.id)}">
            <div class="dream-band-label">
              <div class="dream-band-title">${esc(dream.title)}</div>
              <div class="dream-band-sub">${esc(sub)}</div>
              <div class="dream-band-const">${esc(c.ja)}</div>
              ${achieved ? '<div class="dream-band-achieved">かなえた星座</div>' : ''}
            </div>
            <div class="dream-band-svg">${svg}</div>
          </button>
        `;
      })
      .join('');
  }

  container.innerHTML = `
    <div class="screen-in home-screen">
      <div class="screen-header">
        <div class="kicker">いつかかなえる夢</div>
        <h2>わたしの星図</h2>
        ${reminderHtml ? `<div class="reminders">${reminderHtml}</div>` : ''}
      </div>
      <div class="sky-scroll" id="sky-scroll">
        <div class="dream-list">${mapHtml}</div>
      </div>
    </div>
    <button type="button" class="passport-link glass" id="home-passport-link">
      <div class="mini-pass" aria-hidden="true"><i></i></div>
      <div class="passport-link-body">
        <b>行きたい場所の旅券</b>
        <span>${totalPlaces > 0 ? `${totalPlaces}か所のうち ${visitedPlaces}か所 行った` : 'まだ場所がありません'}</span>
      </div>
    </button>
  `;

  container.querySelectorAll('.dream-band').forEach((btn) => {
    btn.addEventListener('click', () => {
      onOpenDream(btn.dataset.dreamId);
    });
  });

  const addFirst = container.querySelector('#home-add-first');
  if (addFirst) {
    addFirst.addEventListener('click', () => onOpenWrite({ mode: 'dream' }));
  }

  const passLink = container.querySelector('#home-passport-link');
  if (passLink) {
    passLink.addEventListener('click', () => onOpenPassport());
  }

  container.querySelectorAll('.reminder-close').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDismissReminder(btn.dataset.key);
    });
  });

  container.querySelectorAll('.reminder-go').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.dataset.kind === 'metric') {
        onOpenWrite({ mode: 'metric' });
      } else if (btn.dataset.kind === 'backup') {
        onOpenReview();
      }
    });
  });
}
