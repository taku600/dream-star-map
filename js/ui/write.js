import { starCountOf } from '../sky.js';
import { previewConstellationChange, deadlineText } from '../model.js';

export function renderWriteSheet(container, ctx, opts = {}) {
  const {
    state,
    today,
    esc,
    onClose,
    onSubmitMilestone,
    onSubmitDream,
    onSubmitMetricValue,
    onSubmitPlace,
    onSubmitDreamTarget,
    onSubmitMilestoneTarget,
  } = ctx;

  const activeDreams = (state.dreams || []).filter((d) => d.shelvedAt == null);
  const initialMode =
    opts.mode || (activeDreams.length > 0 ? 'milestone' : 'dream');

  let mode = initialMode;
  let selectedDreamId =
    opts.dreamId || (activeDreams[0] ? activeDreams[0].id : '');
  let deadlineMode = 'age';
  let hasDreamTarget = false;
  let placeArea = 'domestic';
  let placeDeadlineMode = 'none';

  const isTargetEdit = mode === 'target';
  const isMsTargetEdit = mode === 'ms-target';

  function render() {
    const dream = activeDreams.find((d) => d.id === selectedDreamId) || activeDreams[0] || null;
    if (dream) selectedDreamId = dream.id;

    let bodyHtml = '';

    if ((isTargetEdit || isMsTargetEdit) && dream) {
      const targetMs = isMsTargetEdit
        ? (dream.milestones || []).find((m) => m.id === opts.msId) || null
        : null;
      const targetObj = isMsTargetEdit ? (targetMs ? targetMs.target : null) : dream.target;
      const curTarget =
        targetObj && targetObj.history && targetObj.history.length > 0
          ? targetObj.history[targetObj.history.length - 1]
          : null;
      const metricId = targetObj ? targetObj.metricId : '';
      const heading = isMsTargetEdit ? 'マイルストーンの目標' : '目標の数字を設定';
      const forLine = isMsTargetEdit && targetMs
        ? `夢：${esc(dream.title)} ／ ${esc(targetMs.title)}`
        : `夢：${esc(dream.title)}`;
      bodyHtml = `
        <h3>${heading}</h3>
        <div class="for">${forLine}</div>
        <div class="field">
          <label for="wt-metric">項目</label>
          <select id="wt-metric" class="input">
            ${(state.metrics || [])
              .map((m) => `<option value="${esc(m.id)}" ${m.id === metricId ? 'selected' : ''}>${esc(m.name)}（${esc(m.unit)}）</option>`)
              .join('')}
            <option value="__new__">＋ 新しい項目を作る</option>
          </select>
        </div>
        <div class="two" id="wt-new-metric" ${(state.metrics || []).length > 0 ? 'hidden' : ''}>
          <div class="field"><label for="wt-mname">項目名</label><input id="wt-mname" class="input" placeholder="例：年収"></div>
          <div class="field"><label for="wt-munit">単位</label><input id="wt-munit" class="input" placeholder="例：万円"></div>
        </div>
        <div class="two">
          <div class="field"><label for="wt-val">目標の値</label><input id="wt-val" class="input" type="number" step="any" value="${curTarget ? esc(curTarget.value) : ''}" placeholder="1200"></div>
          <div class="field"><label for="wt-date">調べた日</label><input id="wt-date" class="input" type="date" value="${esc(today)}"></div>
        </div>
        <div class="field">
          <label for="wt-reason">根拠</label>
          <input id="wt-reason" class="input" value="${curTarget ? esc(curTarget.reason) : ''}" placeholder="例：5年ローンと保険料">
        </div>
        <div class="form-error" id="write-error" hidden></div>
        <button type="button" class="btn" id="write-submit">目標を保存する</button>
      `;
    } else if (mode === 'milestone') {
      if (!dream) {
        bodyHtml = `
          <h3>マイルストーンを足す</h3>
          <p class="sheet-empty">先に「夢」を1つ作ってください。</p>
          <button type="button" class="btn" id="switch-to-dream">夢を書く</button>
        `;
      } else {
        const nextStars = starCountOf(dream) + 1;
        const preview = previewConstellationChange(state, dream.id, nextStars);
        const noticeHtml = preview
          ? `<div class="notice" id="const-change-notice">
              <svg width="44" height="30" viewBox="0 0 44 30" aria-hidden="true">
                <circle cx="6" cy="22" r="2" fill="#d9b871"/>
                <circle cx="16" cy="12" r="2" fill="#d9b871"/>
                <circle cx="27" cy="18" r="2" fill="#f4eedc"/>
                <circle cx="38" cy="6" r="2.6" fill="none" stroke="#d9b871"/>
                <polyline points="6,22 16,12 27,18 38,6" fill="none" stroke="#d9b871" stroke-opacity=".6"/>
              </svg>
              <div>星が1つ増えて${nextStars}つ星になるので、星座が<b>${esc(preview.fromJa)}</b>から<b>${esc(preview.toJa)}</b>に変わります。</div>
            </div>`
          : '';

        const dreamSelectHtml =
          activeDreams.length > 1 && !opts.dreamId
            ? `<div class="field">
                <label for="wm-dream">どの夢に足すか</label>
                <select id="wm-dream" class="input">
                  ${activeDreams
                    .map((d) => `<option value="${esc(d.id)}" ${d.id === dream.id ? 'selected' : ''}>${esc(d.title)}</option>`)
                    .join('')}
                </select>
              </div>`
            : `<div class="for">夢：${esc(dream.title)}</div>`;

        bodyHtml = `
          <h3>マイルストーンを足す</h3>
          ${dreamSelectHtml}
          <div class="field">
            <label for="wm-title">やること</label>
            <input id="wm-title" class="input" type="text" placeholder="例：頭金 300万円をためる">
          </div>
          <div class="field">
            <label>期限</label>
            <div class="seg" id="wm-deadline-seg">
              <button type="button" class="${deadlineMode === 'age' ? 'on' : ''}" data-dl="age">年齢で決める</button>
              <button type="button" class="${deadlineMode === 'none' ? 'on' : ''}" data-dl="none">決めない</button>
            </div>
          </div>
          <div class="field" id="wm-age-wrap" ${deadlineMode === 'age' ? '' : 'hidden'}>
            <div class="input-with-hint">
              <input id="wm-age" class="input" type="number" min="1" max="120" placeholder="32">
              <span class="input-hint" id="wm-age-hint">歳まで</span>
            </div>
          </div>
          <div class="field">
            <label>目標の数字（なくてもよい）</label>
            <div class="two">
              <select id="wm-metric" class="input">
                <option value="">なし</option>
                ${(state.metrics || [])
                  .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}（${esc(m.unit)}）</option>`)
                  .join('')}
              </select>
              <input id="wm-val" class="input" type="number" step="any" placeholder="目標の値">
            </div>
          </div>
          ${noticeHtml}
          <div class="form-error" id="write-error" hidden></div>
          <button type="button" class="btn" id="write-submit">マイルストーンを足す</button>
        `;
      }
    } else if (mode === 'dream') {
      bodyHtml = `
        <h3>新しい夢を書く</h3>
        <div class="field">
          <label for="wd-title">夢の名前</label>
          <input id="wd-title" class="input" type="text" placeholder="例：走りを楽しむ車を持つ">
        </div>
        <div class="field">
          <label>目標の数字</label>
          <div class="seg" id="wd-target-seg">
            <button type="button" class="${!hasDreamTarget ? 'on' : ''}" data-tg="0">付けない</button>
            <button type="button" class="${hasDreamTarget ? 'on' : ''}" data-tg="1">付ける</button>
          </div>
        </div>
        <div id="wd-target-fields" ${hasDreamTarget ? '' : 'hidden'}>
          <div class="field">
            <label for="wd-metric">項目</label>
            <select id="wd-metric" class="input">
              ${(state.metrics || [])
                .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}（${esc(m.unit)}）</option>`)
                .join('')}
              <option value="__new__">＋ 新しい項目を作る</option>
            </select>
          </div>
          <div class="two" id="wd-new-metric" ${(state.metrics || []).length > 0 ? 'hidden' : ''}>
            <div class="field"><label for="wd-mname">項目名</label><input id="wd-mname" class="input" placeholder="例：年収"></div>
            <div class="field"><label for="wd-munit">単位</label><input id="wd-munit" class="input" placeholder="例：万円"></div>
          </div>
          <div class="two">
            <div class="field"><label for="wd-val">目標の値</label><input id="wd-val" class="input" type="number" step="any" placeholder="1200"></div>
            <div class="field"><label for="wd-date">調べた日</label><input id="wd-date" class="input" type="date" value="${esc(today)}"></div>
          </div>
          <div class="field">
            <label for="wd-reason">根拠</label>
            <input id="wd-reason" class="input" placeholder="例：5年ローンと保険料">
          </div>
        </div>
        <div class="form-error" id="write-error" hidden></div>
        <button type="button" class="btn" id="write-submit">夢を足す</button>
      `;
    } else if (mode === 'metric') {
      const hasMetrics = (state.metrics || []).length > 0;
      const defaultMetricId = opts.metricId || (hasMetrics ? state.metrics[0].id : '__new__');
      bodyHtml = `
        <h3>今の数字を入れる</h3>
        <div class="field">
          <label for="wn-metric">項目</label>
          <select id="wn-metric" class="input">
            ${(state.metrics || [])
              .map((m) => `<option value="${esc(m.id)}" ${m.id === defaultMetricId ? 'selected' : ''}>${esc(m.name)}（${esc(m.unit)}）</option>`)
              .join('')}
            <option value="__new__" ${defaultMetricId === '__new__' ? 'selected' : ''}>＋ 新しい項目を作る</option>
          </select>
        </div>
        <div class="two" id="wn-new-metric" ${defaultMetricId === '__new__' ? '' : 'hidden'}>
          <div class="field"><label for="wn-mname">項目名</label><input id="wn-mname" class="input" placeholder="例：年収"></div>
          <div class="field"><label for="wn-munit">単位</label><input id="wn-munit" class="input" placeholder="例：万円"></div>
        </div>
        <div class="field">
          <label for="wn-val">今の数字</label>
          <input id="wn-val" class="input" type="number" step="any" placeholder="例：744">
        </div>
        <div class="form-error" id="write-error" hidden></div>
        <button type="button" class="btn" id="write-submit">今の数字を入れる</button>
      `;
    } else if (mode === 'place') {
      bodyHtml = `
        <h3>行きたい場所を足す</h3>
        <div class="field">
          <label for="wp-name">場所の名前</label>
          <input id="wp-name" class="input" type="text" placeholder="例：アイスランド">
        </div>
        <div class="field">
          <label>国内／海外</label>
          <div class="seg" id="wp-area-seg">
            <button type="button" class="${placeArea === 'domestic' ? 'on' : ''}" data-area="domestic">国内</button>
            <button type="button" class="${placeArea === 'abroad' ? 'on' : ''}" data-area="abroad">海外</button>
          </div>
        </div>
        <div class="field">
          <label>期限</label>
          <div class="seg" id="wp-dl-seg">
            <button type="button" class="${placeDeadlineMode === 'none' ? 'on' : ''}" data-pdl="none">決めない</button>
            <button type="button" class="${placeDeadlineMode === 'age' ? 'on' : ''}" data-pdl="age">年齢で決める</button>
          </div>
        </div>
        <div class="field" id="wp-age-wrap" ${placeDeadlineMode === 'age' ? '' : 'hidden'}>
          <input id="wp-age" class="input" type="number" min="1" max="120" placeholder="例：35">
        </div>
        <div class="field">
          <label for="wp-memo">ひとことメモ（なくてもよい）</label>
          <input id="wp-memo" class="input" type="text" placeholder="例：オーロラを見る">
        </div>
        <div class="form-error" id="write-error" hidden></div>
        <button type="button" class="btn" id="write-submit">場所を足す</button>
      `;
    }

    const modeTabsHtml = isTargetEdit || isMsTargetEdit
      ? ''
      : `
        <div class="seg write-mode-seg" id="write-mode-seg">
          <button type="button" class="${mode === 'milestone' ? 'on' : ''}" data-mode="milestone">マイルストーン</button>
          <button type="button" class="${mode === 'dream' ? 'on' : ''}" data-mode="dream">夢</button>
          <button type="button" class="${mode === 'metric' ? 'on' : ''}" data-mode="metric">今の数字</button>
          <button type="button" class="${mode === 'place' ? 'on' : ''}" data-mode="place">場所</button>
        </div>
      `;

    container.innerHTML = `
      <div class="dim" id="write-dim"></div>
      <div class="sheet glass" id="write-sheet" role="dialog" aria-modal="true">
        <div class="grab"></div>
        <button type="button" class="sheet-close" id="write-close" aria-label="閉じる">×</button>
        <div class="sheet-body">
          ${modeTabsHtml}
          ${bodyHtml}
        </div>
      </div>
    `;

    container.querySelector('#write-dim').addEventListener('click', onClose);
    container.querySelector('#write-close').addEventListener('click', onClose);

    container.querySelectorAll('#write-mode-seg button').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        render();
      });
    });

    const showErr = (msg) => {
      const el = container.querySelector('#write-error');
      if (el) {
        el.textContent = msg;
        el.hidden = false;
      }
    };

    const switchDream = container.querySelector('#switch-to-dream');
    if (switchDream) {
      switchDream.addEventListener('click', () => {
        mode = 'dream';
        render();
      });
    }

    if ((isTargetEdit || isMsTargetEdit) && dream) {
      const mSel = container.querySelector('#wt-metric');
      const newBox = container.querySelector('#wt-new-metric');
      mSel.addEventListener('change', () => {
        newBox.hidden = mSel.value !== '__new__';
      });
      container.querySelector('#write-submit').addEventListener('click', () => {
        const val = Number(container.querySelector('#wt-val').value);
        if (!Number.isFinite(val) || val <= 0) {
          showErr('目標の数字は0より大きい数を入れてください');
          return;
        }
        const reason = container.querySelector('#wt-reason').value.trim();
        const checkedAt = container.querySelector('#wt-date').value || today;
        const isNew = mSel.value === '__new__';
        const newName = isNew ? container.querySelector('#wt-mname').value.trim() : '';
        const newUnit = isNew ? container.querySelector('#wt-munit').value.trim() : '';
        if (isNew && (!newName || !newUnit)) {
          showErr('項目名と単位を入れてください');
          return;
        }
        const payload = {
          dreamId: dream.id,
          metricId: isNew ? null : mSel.value,
          newMetric: isNew ? { name: newName, unit: newUnit } : null,
          value: val,
          reason,
          checkedAt,
        };
        const submitFn = isMsTargetEdit
          ? () => onSubmitMilestoneTarget({ ...payload, msId: opts.msId })
          : () => onSubmitDreamTarget(payload);
        try {
          Promise.resolve(submitFn()).catch((e) => showErr(e && e.message ? e.message : String(e)));
        } catch (e) {
          showErr(e.message);
        }
      });
      return;
    }

    if (mode === 'milestone' && dream) {
      const dSel = container.querySelector('#wm-dream');
      if (dSel) {
        dSel.addEventListener('change', () => {
          selectedDreamId = dSel.value;
          render();
        });
      }
      container.querySelectorAll('#wm-deadline-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
          deadlineMode = btn.dataset.dl;
          container.querySelectorAll('#wm-deadline-seg button').forEach((b) => b.classList.toggle('on', b.dataset.dl === deadlineMode));
          container.querySelector('#wm-age-wrap').hidden = deadlineMode !== 'age';
        });
      });
      const ageInput = container.querySelector('#wm-age');
      const ageHint = container.querySelector('#wm-age-hint');
      ageInput.addEventListener('input', () => {
        const n = Number(ageInput.value);
        if (Number.isFinite(n) && n > 0) {
          const dt = deadlineText(state, n, today);
          ageHint.textContent = dt ? `歳まで（${dt.replace(`${n}歳まで `, '')}）` : '歳まで';
        } else {
          ageHint.textContent = '歳まで';
        }
      });

      container.querySelector('#write-submit').addEventListener('click', () => {
        const title = container.querySelector('#wm-title').value.trim();
        if (!title) {
          showErr('やることを入れてください');
          return;
        }
        let deadlineAge = null;
        if (deadlineMode === 'age') {
          const raw = ageInput.value.trim();
          if (raw) {
            const age = Number(raw);
            if (!Number.isFinite(age) || age <= 0) {
              showErr('年齢は正しい数を入れてください');
              return;
            }
            deadlineAge = age;
          }
        }
        let target = null;
        const mId = container.querySelector('#wm-metric').value;
        const mValRaw = container.querySelector('#wm-val').value.trim();
        if (mId && mValRaw !== '') {
          target = { metricId: mId, value: Number(mValRaw), reason: '', checkedAt: today };
        }
        try {
          onSubmitMilestone({ dreamId: dream.id, title, deadlineAge, target });
        } catch (e) {
          showErr(e.message);
        }
      });
    } else if (mode === 'dream') {
      container.querySelectorAll('#wd-target-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
          hasDreamTarget = btn.dataset.tg === '1';
          container.querySelectorAll('#wd-target-seg button').forEach((b) => b.classList.toggle('on', (b.dataset.tg === '1') === hasDreamTarget));
          container.querySelector('#wd-target-fields').hidden = !hasDreamTarget;
        });
      });
      const mSel = container.querySelector('#wd-metric');
      const newBox = container.querySelector('#wd-new-metric');
      mSel.addEventListener('change', () => {
        newBox.hidden = mSel.value !== '__new__';
      });
      container.querySelector('#write-submit').addEventListener('click', () => {
        const title = container.querySelector('#wd-title').value.trim();
        if (!title) {
          showErr('夢の名前を入れてください');
          return;
        }
        let targetOpt = null;
        if (hasDreamTarget) {
          const isNew = mSel.value === '__new__';
          const newName = isNew ? container.querySelector('#wd-mname').value.trim() : '';
          const newUnit = isNew ? container.querySelector('#wd-munit').value.trim() : '';
          if (isNew && (!newName || !newUnit)) {
            showErr('項目名と単位を入れてください');
            return;
          }
          const val = Number(container.querySelector('#wd-val').value);
          const reason = container.querySelector('#wd-reason').value.trim();
          const checkedAt = container.querySelector('#wd-date').value || today;
          targetOpt = {
            metricId: isNew ? null : mSel.value,
            newMetric: isNew ? { name: newName, unit: newUnit } : null,
            value: val,
            reason,
            checkedAt,
          };
        }
        try {
          onSubmitDream({ title, target: targetOpt });
        } catch (e) {
          showErr(e.message);
        }
      });
    } else if (mode === 'metric') {
      const mSel = container.querySelector('#wn-metric');
      const newBox = container.querySelector('#wn-new-metric');
      mSel.addEventListener('change', () => {
        newBox.hidden = mSel.value !== '__new__';
      });
      container.querySelector('#write-submit').addEventListener('click', () => {
        const isNew = mSel.value === '__new__';
        const newName = isNew ? container.querySelector('#wn-mname').value.trim() : '';
        const newUnit = isNew ? container.querySelector('#wn-munit').value.trim() : '';
        if (isNew && (!newName || !newUnit)) {
          showErr('項目名と単位を入れてください');
          return;
        }
        const raw = container.querySelector('#wn-val').value.trim();
        if (raw === '') {
          showErr('今の数字を入れてください');
          return;
        }
        try {
          onSubmitMetricValue({
            metricId: isNew ? null : mSel.value,
            newMetric: isNew ? { name: newName, unit: newUnit } : null,
            value: Number(raw),
          });
        } catch (e) {
          showErr(e.message);
        }
      });
    } else if (mode === 'place') {
      container.querySelectorAll('#wp-area-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
          placeArea = btn.dataset.area;
          container.querySelectorAll('#wp-area-seg button').forEach((b) => b.classList.toggle('on', b.dataset.area === placeArea));
        });
      });
      container.querySelectorAll('#wp-dl-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
          placeDeadlineMode = btn.dataset.pdl;
          container.querySelectorAll('#wp-dl-seg button').forEach((b) => b.classList.toggle('on', b.dataset.pdl === placeDeadlineMode));
          container.querySelector('#wp-age-wrap').hidden = placeDeadlineMode !== 'age';
        });
      });
      container.querySelector('#write-submit').addEventListener('click', () => {
        const name = container.querySelector('#wp-name').value.trim();
        if (!name) {
          showErr('場所の名前を入れてください');
          return;
        }
        let deadlineAge = null;
        if (placeDeadlineMode === 'age') {
          const raw = container.querySelector('#wp-age').value.trim();
          if (raw) {
            const age = Number(raw);
            if (!Number.isFinite(age) || age <= 0) {
              showErr('年齢は正しい数を入れてください');
              return;
            }
            deadlineAge = age;
          }
        }
        const memo = container.querySelector('#wp-memo').value.trim();
        onSubmitPlace({ name, area: placeArea, deadlineAge, memo });
      });
    }
  }

  render();
}
