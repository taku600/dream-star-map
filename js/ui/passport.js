import { deadlineText } from '../model.js';

const SHAPES = ['s-circle', 's-rect', 's-oval'];
const COLORS = ['var(--shu)', 'var(--ai)', 'var(--moss)', 'var(--fuji)', 'var(--gold)'];
const ANGLES = [-8, 5, -4, 9, -6, 4, -7, 6];

function hashId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function stampStyleFor(placeId) {
  const h = hashId(String(placeId || ''));
  return {
    shape: SHAPES[h % SHAPES.length],
    color: COLORS[(h >>> 3) % COLORS.length],
    angle: ANGLES[(h >>> 6) % ANGLES.length],
  };
}

function formatVisitDate(ymd) {
  if (!ymd) return '';
  const [y, m] = ymd.split('-');
  return y && m ? `${y}.${m}` : ymd;
}

export function renderPassport(container, ctx, uiState = {}) {
  const {
    state,
    today,
    esc,
    photoUrls,
    onOpenWrite,
    onVisitPlace,
    onUploadPlacePhoto,
  } = ctx;

  const places = state.places || [];
  const visited = places.filter((p) => p.visitedAt != null);
  const unvisited = places.filter((p) => p.visitedAt == null);
  const domesticVisited = visited.filter((p) => p.area === 'domestic').length;
  const abroadVisited = visited.filter((p) => p.area === 'abroad').length;
  const nextPlace = unvisited[0] || null;

  const cardsHtml = places
    .map((p) => {
      const st = stampStyleFor(p.id);
      const isVisited = p.visitedAt != null;
      const dreamUrl = p.dreamPhotoId ? photoUrls.get(p.dreamPhotoId) || '' : '';
      const visitUrl = p.visitPhotoId ? photoUrls.get(p.visitPhotoId) || '' : '';
      const subText = [p.memo ? p.memo.slice(0, 8) : '', formatVisitDate(p.visitedAt)]
        .filter(Boolean)
        .join('　');

      if (!isVisited) {
        const slotShapeClass = st.shape === 's-circle' ? 'slot-circle' : 'slot-rect';
        const imgHtml = dreamUrl
          ? `<img class="slot-photo photo-dream" src="${esc(dreamUrl)}" alt="${esc(p.name)}">`
          : '';
        return `
          <button type="button" class="stamp-cell" data-place-id="${esc(p.id)}" data-visited="0">
            <div class="slot ${slotShapeClass} ${dreamUrl ? 'has-photo' : ''}">
              ${imgHtml}
              <span class="slot-label">${esc(p.name)}${p.memo ? `<small>${esc(p.memo.slice(0, 10))}</small>` : ''}</span>
            </div>
          </button>
        `;
      }

      let photoHtml = '';
      let photoMode = 'none';
      if (visitUrl) {
        photoHtml = `<img class="stamp-photo photo-visit" src="${esc(visitUrl)}" alt="${esc(p.name)}">`;
        photoMode = 'visit';
      } else if (dreamUrl) {
        photoHtml = `<img class="stamp-photo photo-dream-color" src="${esc(dreamUrl)}" alt="${esc(p.name)}">`;
        photoMode = 'dream-color';
      }

      if (photoHtml) {
        return `
          <button type="button" class="stamp-cell has-visit-photo" data-place-id="${esc(p.id)}" data-visited="1" data-photo-mode="${photoMode}">
            <div class="stamp-photo-frame ${st.shape === 's-circle' ? 'is-circle' : ''}">
              ${photoHtml}
              <div class="stamp ${st.shape} stamp-overlay" style="--c:${st.color};--r:${st.angle}deg">
                ${esc(p.name)}<small>${esc(subText)}</small>
              </div>
            </div>
          </button>
        `;
      }

      return `
        <button type="button" class="stamp-cell" data-place-id="${esc(p.id)}" data-visited="1" data-photo-mode="none">
          <div class="stamp ${st.shape}" style="--c:${st.color};--r:${st.angle}deg">
            ${esc(p.name)}<small>${esc(subText)}</small>
          </div>
        </button>
      `;
    })
    .join('');

  const selectedPlace = uiState.placeId
    ? places.find((p) => p.id === uiState.placeId) || null
    : null;

  let detailModalHtml = '';
  if (selectedPlace) {
    const dreamUrl = selectedPlace.dreamPhotoId ? photoUrls.get(selectedPlace.dreamPhotoId) || '' : '';
    const visitUrl = selectedPlace.visitPhotoId ? photoUrls.get(selectedPlace.visitPhotoId) || '' : '';
    const dl = selectedPlace.deadlineAge != null ? deadlineText(state, selectedPlace.deadlineAge, today) : '期限なし';

    detailModalHtml = `
      <div class="modal-backdrop" id="place-modal-backdrop">
        <div class="modal-card glass place-modal" data-place-modal="${esc(selectedPlace.id)}">
          <div class="modal-head">
            <div>
              <div class="kicker">${selectedPlace.area === 'abroad' ? '海外' : '国内'}${selectedPlace.visitedAt ? `・${esc(selectedPlace.visitedAt.replace(/-/g, '.'))} 行った` : '・行く前'}</div>
              <h3>${esc(selectedPlace.name)}</h3>
            </div>
            <button type="button" class="icon-close" id="place-modal-close">×</button>
          </div>
          ${selectedPlace.memo ? `<p class="place-memo">${esc(selectedPlace.memo)}</p>` : ''}
          <div class="place-meta">期限：${esc(dl)}</div>

          <div class="photo-compare">
            <div class="photo-slot">
              <div class="photo-slot-title">あこがれの写真</div>
              <div class="photo-box">
                ${
                  dreamUrl
                    ? `<img class="compare-img compare-dream" src="${esc(dreamUrl)}" alt="あこがれの写真">`
                    : '<span class="photo-empty">未登録</span>'
                }
              </div>
              <label class="btn-chip photo-pick-btn">
                写真を選ぶ
                <input type="file" accept="image/*" id="pick-dream-photo" hidden>
              </label>
            </div>
            <div class="photo-slot">
              <div class="photo-slot-title">行った写真</div>
              <div class="photo-box">
                ${
                  visitUrl
                    ? `<img class="compare-img compare-visit" src="${esc(visitUrl)}" alt="行った写真">`
                    : '<span class="photo-empty">未登録</span>'
                }
              </div>
              <label class="btn-chip photo-pick-btn">
                写真を選ぶ
                <input type="file" accept="image/*" id="pick-visit-photo" hidden>
              </label>
            </div>
          </div>

          <div class="place-modal-foot">
            ${
              !selectedPlace.visitedAt
                ? `<button type="button" class="btn" id="place-mark-visited">行ったにする</button>`
                : `<div class="visited-done-note">スタンプを押しました</div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="screen-in pass-screen">
      <svg class="crest" viewBox="0 0 54 54" aria-hidden="true">
        <circle cx="27" cy="27" r="25" fill="none" stroke="#d9b871" stroke-width="1.1"/>
        <circle cx="27" cy="27" r="20" fill="none" stroke="#d9b871" stroke-width=".5"/>
        <path d="M27 10l3.3 9.7 10.2.2-8.1 6.2 2.9 9.8-8.3-5.8-8.3 5.8 2.9-9.8-8.1-6.2 10.2-.2z" fill="none" stroke="#d9b871" stroke-width=".9"/>
      </svg>
      <div class="screen-header">
        <div class="kicker">死ぬまでに行く場所</div>
        <h2>行きたい場所の旅券</h2>
      </div>
      <div class="pass-page glass">
        <div class="pass-head">
          <div><b>${visited.length}</b><span>　/ ${places.length} か所 行った</span></div>
          <div class="pg">国内　${domesticVisited}<br>海外　${abroadVisited}</div>
        </div>
        <div class="stamps-scroll">
          ${
            places.length > 0
              ? `<div class="stamps-grid">${cardsHtml}</div>`
              : `<div class="pass-empty">まだ行きたい場所がありません。<br>下の「＋ 場所を足す」から登録できます。</div>`
          }
        </div>
        <div class="pass-next">
          <div class="pass-next-text">
            <b>次に行きたい場所</b>
            <span>${nextPlace ? esc(nextPlace.name + (nextPlace.memo ? '（' + nextPlace.memo + '）' : '')) : 'すべて行きました'}</span>
          </div>
          <button type="button" class="pass-add-btn" id="pass-add-place">＋ 足す</button>
        </div>
      </div>
    </div>
    ${detailModalHtml}
  `;

  container.querySelector('#pass-add-place').addEventListener('click', () => {
    onOpenWrite({ mode: 'place' });
  });

  container.querySelectorAll('.stamp-cell').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderPassport(container, ctx, { placeId: btn.dataset.placeId });
    });
  });

  if (selectedPlace) {
    const close = () => renderPassport(container, ctx, { placeId: null });
    container.querySelector('#place-modal-close').addEventListener('click', close);
    const backdrop = container.querySelector('#place-modal-backdrop');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    const markBtn = container.querySelector('#place-mark-visited');
    if (markBtn) {
      markBtn.addEventListener('click', () => {
        onVisitPlace(selectedPlace.id);
      });
    }

    const dreamInput = container.querySelector('#pick-dream-photo');
    dreamInput.addEventListener('change', () => {
      const file = dreamInput.files && dreamInput.files[0];
      if (file) onUploadPlacePhoto(selectedPlace.id, 'dream', file);
    });

    const visitInput = container.querySelector('#pick-visit-photo');
    visitInput.addEventListener('change', () => {
      const file = visitInput.files && visitInput.files[0];
      if (file) onUploadPlacePhoto(selectedPlace.id, 'visit', file);
    });
  }
}
