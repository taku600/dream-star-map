export function renderSetup(container, ctx) {
  const { state, onSaveBirth, onSkip } = ctx;
  const hasBirth = Boolean(state.birth);

  container.innerHTML = `
    <div class="screen-in setup-screen">
      <div class="setup-head">
        <div class="kicker">はじめに</div>
        <h2>わたしの星図をひらく</h2>
      </div>
      <div class="setup-card glass">
        <div class="setup-crest" aria-hidden="true">
          <svg width="52" height="52" viewBox="0 0 54 54">
            <circle cx="27" cy="27" r="24" fill="none" stroke="#d9b871" stroke-width="1" stroke-opacity=".7"/>
            <circle cx="27" cy="27" r="10" fill="none" stroke="#d9b871" stroke-width="1.2"/>
            <circle cx="27" cy="27" r="3" fill="#d9b871"/>
            <circle cx="15" cy="18" r="1.6" fill="#f4eedc" fill-opacity=".8"/>
            <circle cx="39" cy="19" r="1.4" fill="#f4eedc" fill-opacity=".6"/>
            <circle cx="36" cy="38" r="1.8" fill="#fff4d6"/>
            <line x1="15" y1="18" x2="27" y2="27" stroke="#d9b871" stroke-opacity=".45" stroke-width=".9"/>
            <line x1="27" y1="27" x2="36" y2="38" stroke="#d9b871" stroke-opacity=".45" stroke-width=".9"/>
            <line x1="27" y1="27" x2="39" y2="19" stroke="#f4eedc" stroke-opacity=".25" stroke-dasharray="2 3"/>
          </svg>
        </div>
        <h3>生年月日の設定</h3>
        <p class="setup-desc">「30歳まで」など年齢の期限から、あと何年かを計算するために使います。この端末の中だけに保存され、外には送られません。</p>
        <div class="field">
          <label for="setup-birth">生年月日</label>
          <input id="setup-birth" class="input" type="date" value="${ctx.esc(state.birth || '')}" max="${ctx.esc(ctx.today)}">
        </div>
        <div class="form-error" id="setup-error" hidden></div>
        <button type="button" class="btn" id="setup-save">${hasBirth ? '保存する' : 'はじめる'}</button>
        <button type="button" class="btn-ghost" id="setup-skip">${hasBirth ? '戻る' : 'あとで入れる'}</button>
      </div>
    </div>
  `;

  const input = container.querySelector('#setup-birth');
  const errEl = container.querySelector('#setup-error');
  container.querySelector('#setup-save').addEventListener('click', () => {
    const val = (input.value || '').trim();
    if (!val) {
      errEl.textContent = '生年月日を入れてください（あとで入れることもできます）';
      errEl.hidden = false;
      return;
    }
    errEl.hidden = true;
    onSaveBirth(val);
  });

  container.querySelector('#setup-skip').addEventListener('click', () => {
    onSkip();
  });
}
