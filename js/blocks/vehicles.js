import { escapeHtml, statColor } from '../utils.js';

let activeSubTab = 'trailers';
let activeAssetCat = 'all';
let assetQuery = '';
let hideCompleted = false;

const ASSET_STORAGE_KEY = 'e2_vehicle_assets_status_v1';
const STATUS_FLOW = ['planned', 'modeling', 'uv', 'unity'];
const STATUS_META = {
  planned:  { label: 'В плане',   cls: 'badge' },
  modeling: { label: 'В Blender', cls: 'badge badge-accent' },
  uv:       { label: 'UV / Мат.', cls: 'badge badge-cyan' },
  unity:    { label: 'В Unity',   cls: 'badge badge-green' }
};

function loadStatuses() {
  try { return JSON.parse(localStorage.getItem(ASSET_STORAGE_KEY) || '{}'); }
  catch { return {}; }
}

function saveStatus(id, status) {
  const map = loadStatuses();
  map[id] = status;
  localStorage.setItem(ASSET_STORAGE_KEY, JSON.stringify(map));
}

const fmt = n => Number(n).toLocaleString('ru-RU');

const miniStat = (l, v) => `<div><div class="bar-label" style="font-size:0.74rem;"><span class="muted">${l}</span><span class="mono">${v}</span></div><div class="bar-track" style="height:6px;"><div class="bar-fill" style="width:${v}%;background:${statColor(v)};"></div></div></div>`;

function buildAssetsContent(vehicleAssets) {
  if (!vehicleAssets) {
    return `<div class="card small muted">Файл <code>data/vehicle-assets.json</code> не загружен.</div>`;
  }

  const statuses = loadStatuses();
  const { meta, categories, assets } = vehicleAssets;

  const stockAssets = assets.filter(a => !a.optional);
  const stockMin = stockAssets.reduce((sum, a) => sum + a.trisMin * (a.countPerCar || 1), 0);
  const stockMax = stockAssets.reduce((sum, a) => sum + a.trisMax * (a.countPerCar || 1), 0);
  const budgetPct = meta.budgetMax ? Math.min(100, Math.round((stockMax / meta.budgetMax) * 100)) : 0;

  const readyCount = assets.filter(a => (statuses[a.id] || 'planned') === 'unity').length;
  const inProgressCount = assets.filter(a => ['modeling', 'uv'].includes(statuses[a.id])).length;
  const donePct = assets.length ? Math.round((readyCount / assets.length) * 100) : 0;

  const q = assetQuery.trim().toLowerCase();
  const filtered = assets.filter(a => {
    const isDone = (statuses[a.id] || 'planned') === 'unity';
    if (hideCompleted && isDone) return false;
    if (activeAssetCat !== 'all' && a.category !== activeAssetCat) return false;
    if (!q) return true;
    const hay = [
      a.name, a.blenderName, a.parentSocket,
      ...(a.providesSockets || []),
      ...(a.materials || []),
      a.blenderNotes
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });

  const catName = Object.fromEntries(categories.map(c => [c.id, c.name]));

  const cardsHtml = filtered.length
    ? `<div class="grid-2">${filtered.map(a => {
        const st = statuses[a.id] || 'planned';
        const isDone = st === 'unity';
        const stInfo = STATUS_META[st] || STATUS_META.planned;
        const mult = a.countPerCar > 1 ? ` ×${a.countPerCar}` : '';
        const socketsOut = a.providesSockets?.length ? a.providesSockets.join(', ') : '—';
        const cardStyle = isDone ? 'border-color:var(--green);opacity:0.78;' : '';
        const titleStyle = isDone ? 'text-decoration:line-through;opacity:0.85;' : '';

        return `
          <div class="card" style="${cardStyle}">
            <div class="flex-between mb-1" style="align-items:flex-start;gap:0.6rem;">
              <label style="display:flex;align-items:flex-start;gap:0.6rem;cursor:pointer;flex:1;">
                <input
                  type="checkbox"
                  data-asset-check="${escapeHtml(a.id)}"
                  ${isDone ? 'checked' : ''}
                  style="width:18px;height:18px;margin-top:2px;accent-color:var(--green);cursor:pointer;flex-shrink:0;"
                />
                <div>
                  <h4 style="${titleStyle}">${escapeHtml(a.name)}</h4>
                  <div class="mono small muted">${escapeHtml(a.blenderName)}</div>
                </div>
              </label>
              <button class="${stInfo.cls}" data-asset-status="${escapeHtml(a.id)}" title="Клик — переключить этап" style="cursor:pointer;border:none;flex-shrink:0;">
                ${escapeHtml(stInfo.label)}
              </button>
            </div>
            <div class="flex-gap mb-1" style="flex-wrap:wrap;">
              <span class="badge">${escapeHtml(catName[a.category] || a.category)}</span>
              <span class="badge badge-cyan">${escapeHtml(a.dimensions)}</span>
              <span class="badge">${fmt(a.trisMin)}–${fmt(a.trisMax)} tris${mult}</span>
              ${a.removable ? '<span class="badge badge-green">Съёмный</span>' : '<span class="badge">База</span>'}
              ${a.optional ? '<span class="badge badge-accent">Тюнинг / Обвес</span>' : ''}
            </div>
            <div class="small mb-1"><strong>Origin (Pivot):</strong> ${escapeHtml(a.pivot)}</div>
            <div class="small mono muted mb-1">
              Сокет: ${escapeHtml(a.parentSocket)} · Даёт: ${escapeHtml(socketsOut)}
            </div>
            <div class="small mb-1"><strong>Модификаторы:</strong> <span class="mono">${escapeHtml(a.modifiers)}</span></div>
            <div class="small mb-1"><strong>Материалы:</strong> <span class="mono muted">${escapeHtml((a.materials || []).join(', '))}</span></div>
            <p class="small muted" style="border-top:1px solid var(--border);padding-top:0.5rem;margin-top:0.5rem;">
              <strong>ТЗ для Blender:</strong> ${escapeHtml(a.blenderNotes)}
            </p>
          </div>`;
      }).join('')}</div>`
    : `<div class="card small muted">По текущему фильтру ассетов нет.</div>`;

  return `
    <div class="card mb-1">
      <div class="flex-between mb-1" style="flex-wrap:wrap;gap:0.5rem;">
        <div>
          <strong>Эталон: ${escapeHtml(meta.referenceVehicle)}</strong>
          <div class="small muted">${escapeHtml(meta.dimensionsText)}</div>
        </div>
        <div class="flex-gap">
          <span class="badge badge-green">Готово: ${readyCount}/${assets.length} (${donePct}%)</span>
          <span class="badge badge-accent">В работе: ${inProgressCount}</span>
        </div>
      </div>

      <div class="bar-label small">
        <span class="muted">Прогресс готовности 3D-ассетов</span>
        <span class="mono">${readyCount} / ${assets.length} (${donePct}%)</span>
      </div>
      <div class="bar-track mb-1" style="height:8px;">
        <div class="bar-fill" style="width:${donePct}%;background:var(--green);"></div>
      </div>

      <div class="bar-label small">
        <span class="muted">Бюджет стоковой сборки (с 5 колёсами и салоном)</span>
        <span class="mono">${fmt(stockMin)}–${fmt(stockMax)} / ${fmt(meta.budgetMax)} tris (${budgetPct}%)</span>
      </div>
      <div class="bar-track mb-1" style="height:8px;">
        <div class="bar-fill" style="width:${budgetPct}%;background:${budgetPct <= 100 ? 'var(--cyan)' : 'var(--accent)'};"></div>
      </div>

      <div class="small mono muted mb-1">Экспорт: ${escapeHtml(meta.exportPreset)}</div>
      <div class="flex-gap" style="flex-wrap:wrap;">
        <span class="small muted">Пул материалов (SRP Batcher):</span>
        ${meta.sharedMaterials.map(m => `<span class="badge mono">${escapeHtml(m)}</span>`).join('')}
      </div>
    </div>

    <div class="flex-between mb-1" style="flex-wrap:wrap;gap:0.6rem;">
      <div class="pill-group" style="flex-wrap:wrap;">
        <button class="pill ${activeAssetCat === 'all' ? 'active' : ''}" data-acat="all">Все (${assets.length})</button>
        ${categories.map(c => {
          const cnt = assets.filter(a => a.category === c.id).length;
          return `<button class="pill ${activeAssetCat === c.id ? 'active' : ''}" data-acat="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${cnt})</button>`;
        }).join('')}
      </div>
      <div class="flex-gap" style="align-items:center;flex-wrap:wrap;">
        <label class="small" style="display:flex;align-items:center;gap:0.4rem;cursor:pointer;white-space:nowrap;">
          <input type="checkbox" id="vehicle-asset-hide-done" ${hideCompleted ? 'checked' : ''} style="accent-color:var(--green);cursor:pointer;" />
          <span>Скрыть готовые</span>
        </label>
        <input type="text" id="vehicle-asset-search" value="${escapeHtml(assetQuery)}" placeholder="Фильтр по названию, сокету..." style="max-width:260px;" />
      </div>
    </div>

    <div id="vehicle-assets-grid">${cardsHtml}</div>
  `;
}

export function renderVehiclesBlock(container, data) {
  const { gdd, vehicleAssets } = data;
  const assetsCount = vehicleAssets?.assets?.length || 0;

  let content = '';
  if (activeSubTab === 'trailers') {
    content = `<div class="grid-2">${gdd.trailers.map(t => `<div class="card"><div class="flex-between mb-1"><h4>${escapeHtml(t.name)}</h4><span class="badge badge-accent">${escapeHtml(t.tag)}</span></div><div class="flex-gap mb-1"><span class="badge">Масса: ${escapeHtml(t.mass)}</span><span class="badge badge-cyan">Проходимость: ${escapeHtml(t.mobility)}</span></div><div class="small mono muted mb-1">Large_Station=${t.slots.Large_Station} | Medium_Rack=${t.slots.Medium_Rack} | Vehicle_Dock=${t.slots.Vehicle_Dock}</div><p class="small"><strong>Плюсы:</strong> ${escapeHtml(t.pros)}</p><p class="small muted"><strong>Компромисс:</strong> ${escapeHtml(t.cons)}</p><div class="small" style="color:var(--green);"><strong>Где найти:</strong> ${escapeHtml(t.obtain)}</div></div>`).join('')}</div>`;
  } else if (activeSubTab === 'chassis') {
    content = `<div class="grid-2">${gdd.chassis.map(c => `<div class="card"><div class="flex-between mb-1"><h4>${escapeHtml(c.name)}</h4><span class="badge badge-cyan">${escapeHtml(c.tag)}</span></div><div class="small muted mb-1">${escapeHtml(c.where)} · Лимит груза: <strong>${c.cargoMaxKg} кг</strong></div><div class="grid-2 mt-1 mb-1">${miniStat('Проходимость', c.stats.pass)}${miniStat('Устойчивость', c.stats.stab)}${miniStat('Охлаждение', c.stats.cool)}${miniStat('Стойкость ЭМИ', c.stats.emp)}</div><p class="small"><strong>Сильные стороны:</strong> ${escapeHtml(c.pros)}</p><p class="small muted"><strong>Ограничения:</strong> ${escapeHtml(c.cons)}</p></div>`).join('')}</div>`;
  } else {
    content = buildAssetsContent(vehicleAssets);
  }

  container.innerHTML = `
    <div class="block-stack">
      <section class="block">
        <div class="block-header">
          <div><div class="section-kicker">Блок 04 // База и автопарк</div><h2>Техника, прицепы и 3D-ассеты</h2></div>
          <div class="pill-group">
            <button class="pill ${activeSubTab === 'trailers' ? 'active' : ''}" data-vtab="trailers">Прицепы базы (${gdd.trailers.length})</button>
            <button class="pill ${activeSubTab === 'chassis' ? 'active' : ''}" data-vtab="chassis">Кузова разведчиков (${gdd.chassis.length})</button>
            <button class="pill ${activeSubTab === 'assets' ? 'active' : ''}" data-vtab="assets">3D-ассеты (${assetsCount})</button>
          </div>
        </div>${content}
      </section>
      <section class="block">
        <div class="block-header">
          <div><div class="section-kicker">Блок 05 // Тактильный переезд</div><h3>Перенос модулей между прицепами (BaseModule → InteriorSlot)</h3></div>
          <span class="badge badge-green">Без потери лута</span>
        </div>
        <div class="grid-2">${gdd.migrationSteps.map((s, i) => `<div class="card"><div class="mono small" style="color:var(--accent);">ШАГ 0${i + 1}</div><div class="small mt-1">${escapeHtml(s)}</div></div>`).join('')}</div>
      </section>
    </div>`;

  container.querySelectorAll('[data-vtab]').forEach(b =>
    b.addEventListener('click', () => { activeSubTab = b.dataset.vtab; renderVehiclesBlock(container, data); })
  );

  container.querySelectorAll('[data-acat]').forEach(b =>
    b.addEventListener('click', () => { activeAssetCat = b.dataset.acat; renderVehiclesBlock(container, data); })
  );

  container.querySelectorAll('[data-asset-check]').forEach(cb =>
    cb.addEventListener('change', () => {
      const id = cb.dataset.assetCheck;
      saveStatus(id, cb.checked ? 'unity' : 'planned');
      renderVehiclesBlock(container, data);
    })
  );

  container.querySelectorAll('[data-asset-status]').forEach(b =>
    b.addEventListener('click', () => {
      const id = b.dataset.assetStatus;
      const current = loadStatuses()[id] || 'planned';
      const next = STATUS_FLOW[(STATUS_FLOW.indexOf(current) + 1) % STATUS_FLOW.length];
      saveStatus(id, next);
      renderVehiclesBlock(container, data);
    })
  );

  const hideDoneCb = container.querySelector('#vehicle-asset-hide-done');
  if (hideDoneCb) {
    hideDoneCb.addEventListener('change', e => {
      hideCompleted = e.target.checked;
      renderVehiclesBlock(container, data);
    });
  }

  const searchInput = container.querySelector('#vehicle-asset-search');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      assetQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderVehiclesBlock(container, data);
      const nextInput = container.querySelector('#vehicle-asset-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });
  }
}