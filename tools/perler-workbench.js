(function () {
  const { register, icons } = window.Toolbox;
  const { escapeHtml, uid, dateKey, download, formatBytes, copyText } = window.Utils;

  const PALETTE = (window.MARD_PALETTE || []).map((color) => ({
    id: color.id,
    rgb: color.rgb,
    hex: `#${color.rgb.map((channel) => Number(channel).toString(16).padStart(2, '0')).join('').toUpperCase()}`,
    series: color.id.charAt(0).toUpperCase()
  }));

  const BY_ID = new Map(PALETTE.map((color) => [color.id, color]));
  const SERIES_ORDER = [];
  const BY_SERIES = new Map();
  PALETTE.forEach((color) => {
    if (!BY_SERIES.has(color.series)) {
      BY_SERIES.set(color.series, []);
      SERIES_ORDER.push(color.series);
    }
    BY_SERIES.get(color.series).push(color);
  });

  const SERIES_COLORS = {
    A: '#d5a526',
    B: '#4f8b5b',
    C: '#3f7fa8',
    D: '#7b5db0',
    E: '#c05d83',
    F: '#c45142',
    G: '#996a3c',
    H: '#6d756f',
    M: '#8a7b6a'
  };

  const STORAGE_KEY = 'perler-inventory';
  const MAX_LOGS = 120;
  const DEFAULT_THRESHOLD = 200;
  const MAX_QUANTITY = 9999999;

  const LOG_META = {
    restock: { label: '补货', color: '#438162', icon: icons.plus },
    consume: { label: '消耗', color: '#b35d7d', icon: icons.minus },
    adjust: { label: '校正', color: '#4b7bab', icon: icons.sliders },
    deduct: { label: '扣料', color: '#c26a4a', icon: icons.package },
    batch: { label: '批量', color: '#c79b3e', icon: icons.package },
    undo: { label: '撤销', color: '#9b6c3c', icon: icons.undo },
    import: { label: '导入', color: '#7b8580', icon: icons.upload }
  };

  function clampInt(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(number)));
  }

  function formatNumber(value) {
    return Math.round(Number(value) || 0).toLocaleString('zh-CN');
  }

  function formatCompact(value) {
    const number = Math.max(0, Math.round(Number(value) || 0));
    if (number >= 100000000) return `${(number / 100000000).toFixed(1).replace(/\.0$/, '')}亿`;
    if (number >= 10000) return `${(number / 10000).toFixed(number >= 100000 ? 0 : 1).replace(/\.0$/, '')}万`;
    return formatNumber(number);
  }

  function formatLogTime(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (number) => String(number).padStart(2, '0');
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  const VISION_ENDPOINT = '/api/analyze-image';

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('无法读取图片'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('图片格式无法解析'));
      image.src = source;
    });
  }

  async function prepareBlueprintImage(file) {
    if (!file || !String(file.type).startsWith('image/')) {
      throw new Error('请选择 PNG、JPG 或 WebP 图片');
    }
    if (file.size > 18 * 1024 * 1024) {
      throw new Error('原图超过 18MB，请先压缩');
    }

    const original = await readFileAsDataUrl(file);
    const image = await loadImage(original);
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('图片尺寸异常');

    if (file.size <= 2_400_000 && image.naturalWidth <= 2600 && image.naturalHeight <= 2600) {
      return {
        dataUrl: original,
        width: image.naturalWidth,
        height: image.naturalHeight,
        name: file.name,
        bytes: Math.round((original.length * 3) / 4)
      };
    }

    const maxSide = 2400;
    const scale = Math.min(1, maxSide / image.naturalWidth, maxSide / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);

    let quality = 0.9;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 4_000_000 && quality > 0.55) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 4_200_000) {
      throw new Error('图片压缩后仍然太大，请先裁剪到图纸或图例区域');
    }

    return {
      dataUrl,
      width,
      height,
      name: file.name,
      bytes: Math.round((dataUrl.length * 3) / 4)
    };
  }

  async function requestBlueprintRecognition(imageDataUrl, signal) {
    if (location.protocol === 'file:') {
      throw new Error('本地文件模式无法调用识别服务。请部署到 Vercel/Netlify 后再使用，或手动填写色号。');
    }
    const response = await fetch(VISION_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
      signal
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch (error) {
      // 404 页面通常不是 JSON，下面统一给友好提示
    }
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('识别接口还没有部署。请按 README 配置 Vercel/Netlify 函数。');
      }
      throw new Error((payload && payload.error) || `识别服务返回 ${response.status}`);
    }
    if (!payload || !Array.isArray(payload.items)) {
      throw new Error('识别服务返回格式不正确');
    }
    return payload;
  }

  function normalizeChanges(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const changes = {};
    Object.entries(raw).forEach(([id, value]) => {
      const normalizedId = String(id).trim().toUpperCase();
      const amount = Number(value);
      if (BY_ID.has(normalizedId) && Number.isFinite(amount) && amount !== 0) {
        changes[normalizedId] = clampInt(amount, -MAX_QUANTITY, MAX_QUANTITY, 0);
      }
    });
    return Object.keys(changes).length ? changes : null;
  }

  function normalizeState(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const stock = {};
    const rawStock = source.stock && typeof source.stock === 'object' && !Array.isArray(source.stock) ? source.stock : {};

    Object.entries(rawStock).forEach(([id, value]) => {
      const normalizedId = String(id).trim().toUpperCase();
      const amount = Number(value);
      if (BY_ID.has(normalizedId) && Number.isFinite(amount) && amount > 0) {
        stock[normalizedId] = clampInt(amount, 1, MAX_QUANTITY, 0);
      }
    });

    const logs = Array.isArray(source.logs)
      ? source.logs
          .filter((log) => log && typeof log === 'object')
          .slice(0, MAX_LOGS)
          .map((log) => {
            const type = LOG_META[log.type] ? log.type : 'adjust';
            const timestamp = Number(log.at || log.createdAt || log.created_at || Date.now());
            return {
              id: String(log.id || uid('log')),
              at: Number.isFinite(timestamp) ? timestamp : Date.now(),
              type,
              message: String(log.message || '库存发生变动').slice(0, 500),
              changes: normalizeChanges(log.changes),
              undone: Boolean(log.undone)
            };
          })
      : [];

    return {
      stock,
      logs,
      threshold: clampInt(source.threshold, 0, MAX_QUANTITY, DEFAULT_THRESHOLD),
      updatedAt: Number(source.updatedAt) || 0
    };
  }

  function logTypeLabel(type) {
    return (LOG_META[type] || LOG_META.adjust).label;
  }

  register({
    id: 'perler-workbench',
    name: '拼豆工作台',
    summary: '221 色豆子库存、缺货预警、图纸识别、补货扣料和流转记录。',
    description: '按 MARD 221 色卡管理豆子库存。可以逐色调整、批量补货、上传图纸识别色号与数量，再按作品扣料；设置缺货预警线，并保留可撤销的库存流转日志。数据只保存在当前浏览器。',
    icon: icons.beads,
    accent: '#c26a4a',
    category: 'craft',
    tags: ['拼豆', '库存', '图纸识别', '手作', 'MARD'],

    mount(container, ctx) {
      const Store = ctx.store;
      let state = normalizeState(Store.get(STORAGE_KEY, null));
      const expandedSeries = new Set([SERIES_ORDER[0] || 'A']);
      let query = '';
      let filter = 'all';

      container.innerHTML = `
        <div class="perler-tool">
          <section class="perler-overview workspace-card">
            <div class="perler-overview__head">
              <div class="perler-overview__copy">
                <p class="eyebrow">BEAD INVENTORY</p>
                <h2 class="workspace-title">豆子库房</h2>
                <p class="workspace-desc">MARD 221 色全色卡 · 缺货预警 · 可撤销流转日志</p>
              </div>
              <div class="perler-actions">
                <button class="btn btn--primary" type="button" data-tool-action="restock">${icons.plus}<span>快速补货</span></button>
                <button class="btn" type="button" data-tool-action="deduct">${icons.package}<span>作品扣料</span></button>
                <button class="btn" type="button" data-tool-action="logs">${icons.history}<span>操作记录</span><span class="perler-log-count" id="perler-log-count">0</span></button>
                <div class="perler-actions__more">
                  <button class="icon-btn" type="button" data-tool-action="batch" title="批量设置" aria-label="批量设置库存">${icons.sliders}</button>
                  <button class="icon-btn" type="button" data-tool-action="export" title="导出库存备份" aria-label="导出库存备份">${icons.download}</button>
                  <button class="icon-btn" type="button" data-tool-action="import" title="导入库存备份" aria-label="导入库存备份">${icons.upload}</button>
                </div>
              </div>
            </div>

            <div class="perler-stats">
              <div class="perler-stat">
                <span class="perler-stat__label">总库存</span>
                <div class="perler-stat__value"><strong id="perler-total">0</strong><small>颗</small></div>
                <p>221 色合计</p>
              </div>
              <div class="perler-stat">
                <span class="perler-stat__label">已入库色号</span>
                <div class="perler-stat__value"><strong id="perler-owned">0</strong><small>/ 221</small></div>
                <p>有库存的颜色</p>
              </div>
              <div class="perler-stat">
                <span class="perler-stat__label">低库存</span>
                <div class="perler-stat__value"><strong id="perler-low">0</strong><small>色</small></div>
                <p>低于预警线</p>
              </div>
              <label class="perler-threshold">
                <span class="perler-stat__label">缺货预警线</span>
                <span class="perler-threshold__input">
                  <input id="perler-threshold" type="number" min="0" max="9999999" step="10" value="${state.threshold}" inputmode="numeric" aria-label="缺货预警线">
                  <small>颗</small>
                </span>
                <p>低于此数量会提醒补货</p>
              </label>
            </div>
          </section>

          <div class="perler-banner" id="perler-banner"></div>

          <section class="perler-inventory" aria-label="豆子库存列表">
            <div class="perler-toolbar">
              <div class="perler-toolbar__left">
                <label class="perler-search">
                  ${icons.search}
                  <input id="perler-search" type="search" placeholder="搜索色号或色值，如 A1 / #FDF5CD" aria-label="搜索色号">
                </label>
                <div class="segmented perler-filters" id="perler-filters" role="group" aria-label="筛选库存">
                  <button class="is-active" type="button" data-perler-filter="all">全部</button>
                  <button type="button" data-perler-filter="low">低库存</button>
                  <button type="button" data-perler-filter="in">有库存</button>
                </div>
              </div>
              <div class="perler-toolbar__right">
                <span class="perler-result" id="perler-result">221 色</span>
                <button class="text-link" id="perler-expand" type="button">展开全部</button>
              </div>
            </div>
            <div class="perler-series" id="perler-series"></div>
          </section>

          <dialog class="bead-dialog" id="perler-dialog" aria-label="拼豆库存操作"></dialog>
          <input id="perler-import" type="file" accept=".json,application/json" hidden>
          <datalist id="perler-color-options">
            ${PALETTE.map((color) => `<option value="${color.id}">${color.id} · ${color.hex}</option>`).join('')}
          </datalist>
        </div>
      `;

      const refs = {
        total: container.querySelector('#perler-total'),
        owned: container.querySelector('#perler-owned'),
        low: container.querySelector('#perler-low'),
        threshold: container.querySelector('#perler-threshold'),
        banner: container.querySelector('#perler-banner'),
        series: container.querySelector('#perler-series'),
        search: container.querySelector('#perler-search'),
        filters: container.querySelector('#perler-filters'),
        result: container.querySelector('#perler-result'),
        expand: container.querySelector('#perler-expand'),
        logCount: container.querySelector('#perler-log-count'),
        dialog: container.querySelector('#perler-dialog'),
        importInput: container.querySelector('#perler-import')
      };

      const dialog = refs.dialog;
      let noticeTimer = 0;

      function notify(message, options) {
        const opts = typeof options === 'string' ? { type: options } : options || {};
        if (!dialog.open) {
          ctx.toast(message, opts);
          return;
        }
        const body = dialog.querySelector('.bead-dialog__body');
        if (!body) {
          ctx.toast(message, opts);
          return;
        }
        let notice = dialog.querySelector('.bead-dialog__notice');
        if (!notice) {
          notice = document.createElement('div');
          notice.className = 'bead-dialog__notice';
          notice.innerHTML = '<span class="bead-dialog__notice-icon"></span><span class="bead-dialog__notice-text"></span>';
          body.prepend(notice);
        }
        const type = opts.type === 'error' || opts.type === 'info' ? opts.type : 'success';
        notice.className = `bead-dialog__notice is-${type}`;
        notice.querySelector('.bead-dialog__notice-icon').innerHTML =
          type === 'error' ? icons.alert : type === 'info' ? icons.info : icons.check;
        notice.querySelector('.bead-dialog__notice-text').textContent = message;
        notice.hidden = false;
        window.requestAnimationFrame(() => {
          if (notice.isConnected) notice.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
        window.clearTimeout(noticeTimer);
        noticeTimer = window.setTimeout(() => {
          if (notice.isConnected) notice.hidden = true;
        }, 4400);
      }

      /* ---------------- 数据操作 ---------------- */

      function stockOf(id) {
        return Number(state.stock[id]) || 0;
      }

      function totalStock() {
        return Object.values(state.stock).reduce((sum, value) => sum + Number(value || 0), 0);
      }

      function ownedColors() {
        return Object.keys(state.stock).filter((id) => stockOf(id) > 0).length;
      }

      function lowColors() {
        return PALETTE.filter((color) => stockOf(color.id) < state.threshold);
      }

      function save() {
        state.updatedAt = Date.now();
        Store.set(STORAGE_KEY, state);
      }

      function applyChanges(changes) {
        const applied = {};
        Object.entries(changes || {}).forEach(([id, delta]) => {
          if (!BY_ID.has(id)) return;
          const amount = Number(delta);
          if (!Number.isFinite(amount)) return;
          const before = stockOf(id);
          const next = Math.max(0, Math.min(MAX_QUANTITY, Math.round(before + amount)));
          if (next === 0) delete state.stock[id];
          else state.stock[id] = next;
          const actual = next - before;
          if (actual !== 0) applied[id] = actual;
        });
        return applied;
      }

      function pushLog(type, message, changes) {
        state.logs.unshift({
          id: uid('log'),
          at: Date.now(),
          type: LOG_META[type] ? type : 'adjust',
          message: String(message).slice(0, 500),
          changes: normalizeChanges(changes),
          undone: false
        });
        state.logs = state.logs.slice(0, MAX_LOGS);
        save();
      }

      /* ---------------- 渲染 ---------------- */

      function updateStats() {
        const total = totalStock();
        const owned = ownedColors();
        const low = PALETTE.filter((color) => stockOf(color.id) < state.threshold).length;
        refs.total.textContent = formatNumber(total);
        refs.owned.textContent = owned;
        refs.low.textContent = low;
        refs.logCount.textContent = String(state.logs.length);
        if (document.activeElement !== refs.threshold) refs.threshold.value = String(state.threshold);
      }

      function renderBanner() {
        const total = totalStock();
        const low = lowColors().sort((a, b) => stockOf(a.id) - stockOf(b.id) || a.id.localeCompare(b.id));

        if (total === 0) {
          refs.banner.innerHTML = `
            <div class="perler-notice perler-notice--setup">
              <span class="perler-notice__icon">${icons.package}</span>
              <div class="perler-notice__copy">
                <strong>库房还空着</strong>
                <p>可以先把常买的色号补进来，或者用「批量设置」给全部 221 色一个初始数量。</p>
              </div>
              <div class="perler-notice__actions">
                <button class="btn btn--primary btn--sm" type="button" data-tool-action="batch">批量填充</button>
                <button class="btn btn--ghost btn--sm" type="button" data-tool-action="restock">逐色补货</button>
              </div>
            </div>`;
          return;
        }

        if (!low.length) {
          refs.banner.innerHTML = '';
          return;
        }

        const top = low.slice(0, 12);
        refs.banner.innerHTML = `
          <div class="perler-notice perler-notice--low">
            <span class="perler-notice__icon">${icons.alert}</span>
            <div class="perler-notice__copy">
              <strong>${low.length} 个色号低于预警线（${formatNumber(state.threshold)} 颗）</strong>
              <p>先补最紧缺的颜色，或查看完整低库存清单。</p>
              <div class="perler-low-chips">
                ${top
                  .map(
                    (color) => `<button class="perler-low-chip" type="button" data-bead-id="${color.id}" title="调整 ${color.id} 库存">
                      <span class="bead-swatch" style="--bead-color:${color.hex}"></span>
                      <b>${color.id}</b>
                      <span>${formatCompact(stockOf(color.id))}</span>
                    </button>`
                  )
                  .join('')}
                ${low.length > top.length ? `<span class="perler-low-more">还有 ${low.length - top.length} 色</span>` : ''}
              </div>
            </div>
            <button class="btn btn--ghost btn--sm" type="button" data-set-filter="low">只看低库存</button>
          </div>`;
      }

      function filteredColors() {
        const term = query.trim().toLowerCase().replace(/^#/, '');
        return PALETTE.filter((color) => {
          const stock = stockOf(color.id);
          if (filter === 'low' && stock >= state.threshold) return false;
          if (filter === 'in' && stock <= 0) return false;
          if (!term) return true;
          return color.id.toLowerCase().includes(term) || color.hex.toLowerCase().replace(/^#/, '').includes(term);
        });
      }

      function beadCardHTML(color) {
        const stock = stockOf(color.id);
        const isEmpty = stock === 0;
        const isLow = !isEmpty && stock < state.threshold;
        return `
          <button class="bead-card ${isLow ? 'is-low' : ''} ${isEmpty ? 'is-empty' : ''}"
            type="button" data-bead-id="${color.id}" style="--bead-color:${color.hex}"
            title="${color.id} · ${color.hex} · 库存 ${formatNumber(stock)} 颗"
            aria-label="${color.id} 色，库存 ${formatNumber(stock)} 颗，点击调整">
            <span class="bead-card__top">
              <span class="bead-swatch" style="--bead-color:${color.hex}"></span>
              <span class="bead-card__id">${color.id}</span>
              ${isEmpty ? '<span class="bead-card__low is-empty">空</span>' : isLow ? '<span class="bead-card__low">低</span>' : ''}
            </span>
            <span class="bead-card__stock">
              <strong>${formatCompact(stock)}</strong><small>颗</small>
            </span>
          </button>`;
      }

      function seriesHeadHTML(series, matches, clickable) {
        const allColors = BY_SERIES.get(series) || [];
        const total = matches.reduce((sum, color) => sum + stockOf(color.id), 0);
        const low = matches.filter((color) => stockOf(color.id) < state.threshold).length;
        const open = clickable ? expandedSeries.has(series) : true;
        const content = `
          <span class="bead-series__mark" style="--series-color:${SERIES_COLORS[series] || '#c26a4a'}">${series}</span>
          <span class="bead-series__title">
            <strong>${series} 系列</strong>
            <small>${matches.length}${clickable ? '' : ` / ${allColors.length}`} 色</small>
          </span>
          <span class="bead-series__stats">
            ${formatNumber(total)} 颗
            ${low ? `<em>${low} 色偏低</em>` : ''}
          </span>
          ${clickable ? `<span class="bead-series__chevron ${open ? 'is-open' : ''}">${icons.chevronDown}</span>` : ''}`;

        if (!clickable) {
          return `<div class="bead-series__head is-static">${content}</div>`;
        }
        return `<button class="bead-series__head" type="button" data-series-toggle="${series}" aria-expanded="${open}">${content}</button>`;
      }

      function renderSeries() {
        const colors = filteredColors();
        const filtering = Boolean(query.trim()) || filter !== 'all';
        refs.filters.querySelectorAll('[data-perler-filter]').forEach((button) => {
          const active = button.dataset.perlerFilter === filter;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
        });
        refs.result.textContent = `${colors.length} 色`;
        refs.expand.hidden = filtering;

        if (!filtering) {
          const allOpen = SERIES_ORDER.every((series) => expandedSeries.has(series));
          refs.expand.textContent = allOpen ? '收起全部' : '展开全部';
        }

        if (!colors.length) {
          refs.series.innerHTML = `
            <div class="bead-empty">
              <span class="bead-empty__icon">${icons.search}</span>
              <h3>没有找到匹配的色号</h3>
              <p>试试只输入色号，或清除当前筛选。</p>
              <button class="btn btn--ghost btn--sm" type="button" data-reset-filters>清除筛选</button>
            </div>`;
          return;
        }

        const groups = new Map();
        colors.forEach((color) => {
          if (!groups.has(color.series)) groups.set(color.series, []);
          groups.get(color.series).push(color);
        });

        refs.series.innerHTML = SERIES_ORDER.filter((series) => groups.has(series))
          .map((series) => {
            const matches = groups.get(series);
            const clickable = !filtering;
            const open = clickable ? expandedSeries.has(series) : true;
            return `
              <section class="bead-series ${open ? 'is-open' : ''}">
                ${seriesHeadHTML(series, matches, clickable)}
                ${
                  open
                    ? `<div class="bead-grid">${matches.map(beadCardHTML).join('')}</div>`
                    : ''
                }
              </section>`;
          })
          .join('');
      }

      function refreshAll() {
        updateStats();
        renderBanner();
        renderSeries();
      }

      function clearFilters() {
        query = '';
        filter = 'all';
        refs.search.value = '';
        renderSeries();
      }

      /* ---------------- 弹窗基础 ---------------- */

      function showDialog(options) {
        const wasOpen = dialog.open;
        const title = options.title || '';
        const subtitle = options.subtitle || '';
        const eyebrow = options.eyebrow || 'BEAD WORKBENCH';
        const size = options.size ? ` ${options.size}` : '';

        window.clearTimeout(noticeTimer);
        dialog.className = `bead-dialog${size}`;
        dialog.setAttribute('aria-label', title || '拼豆库存操作');
        dialog.innerHTML = `
          <div class="bead-dialog__panel">
            <header class="bead-dialog__head">
              <div>
                <p class="eyebrow">${escapeHtml(eyebrow)}</p>
                <h2>${escapeHtml(title)}</h2>
                ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
              </div>
              <button class="icon-btn bead-dialog__close" type="button" data-dialog-close aria-label="关闭">${icons.close}</button>
            </header>
            <div class="bead-dialog__body">${options.body || ''}</div>
            ${options.footer ? `<footer class="bead-dialog__footer">${options.footer}</footer>` : ''}
          </div>`;

        if (!wasOpen) {
          dialog.showModal();
          document.body.classList.add('bead-modal-open');
        }

        dialog.querySelectorAll('[data-dialog-close]').forEach((button) => {
          button.addEventListener('click', () => dialog.close());
        });

        window.requestAnimationFrame(() => {
          const focusTarget = dialog.querySelector('[data-autofocus]');
          if (focusTarget) focusTarget.focus();
        });
      }

      dialog.addEventListener('close', () => {
        window.clearTimeout(noticeTimer);
        document.body.classList.remove('bead-modal-open');
        dialog.innerHTML = '';
      });

      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });

      /* ---------------- 单个色号调整 ---------------- */

      function openBeadDialog(color) {
        let stock = stockOf(color.id);
        showDialog({
          size: 'is-narrow',
          eyebrow: 'COLOR DETAIL',
          title: `${color.id} 号豆`,
          subtitle: `${color.hex} · RGB(${color.rgb.join(', ')})`,
          view: 'bead',
          body: `
            <div class="bead-detail" style="--bead-color:${color.hex}">
              <span class="bead-detail__swatch"></span>
              <div class="bead-detail__copy">
                <span>当前库存</span>
                <div class="bead-detail__value"><strong id="bead-stock-value">${formatNumber(stock)}</strong><small>颗</small></div>
              </div>
              <button class="icon-btn" type="button" data-copy-hex title="复制色值" aria-label="复制色值">${icons.copy}</button>
            </div>

            <div class="bead-adjust">
              <label class="bead-field">
                <span>数量</span>
                <input class="input" id="bead-amount" type="number" min="0" max="9999999" step="1" value="100" inputmode="numeric" data-autofocus>
              </label>
              <div class="bead-quick-amounts">
                ${[10, 50, 100, 500].map((amount) => `<button type="button" data-bead-amount="${amount}">${amount}</button>`).join('')}
              </div>
              <div class="bead-adjust__buttons">
                <button class="btn btn--primary" type="button" data-bead-adjust="add">${icons.plus}<span>补充</span></button>
                <button class="btn" type="button" data-bead-adjust="consume">${icons.minus}<span>消耗</span></button>
                <button class="btn btn--ghost" type="button" data-bead-adjust="set">设为</button>
              </div>
              <p class="bead-hint">「设为」会直接把库存改成输入数量；所有变动都会进入操作记录，可撤销。</p>
            </div>`,
          footer: `<button class="btn btn--ghost" type="button" data-dialog-close>完成</button>`
        });

        const amountInput = dialog.querySelector('#bead-amount');
        const stockValue = dialog.querySelector('#bead-stock-value');
        const markColor = dialog.querySelector('.bead-detail__swatch');

        function currentAmount() {
          const amount = Number(amountInput.value);
          if (!Number.isFinite(amount) || amount < 0) {
            notify('请输入不小于 0 的数量', { type: 'info' });
            amountInput.focus();
            return null;
          }
          return clampInt(amount, 0, MAX_QUANTITY, 0);
        }

        function refreshDetail() {
          stock = stockOf(color.id);
          stockValue.textContent = formatNumber(stock);
          markColor.style.setProperty('--bead-color', color.hex);
        }

        function adjust(mode) {
          const amount = currentAmount();
          if (amount == null) return;
          if (mode !== 'set' && amount <= 0) {
            notify('补充或消耗的数量必须大于 0', { type: 'info' });
            amountInput.focus();
            return;
          }
          const before = stockOf(color.id);
          let delta;
          let type;
          let message;

          if (mode === 'add') {
            delta = amount;
            type = 'restock';
            message = `色号 ${color.id} 补充 ${formatNumber(amount)} 颗（${formatNumber(before)} → ${formatNumber(before + amount)}）`;
          } else if (mode === 'consume') {
            if (amount > before) {
              notify(`库存不足：当前只有 ${formatNumber(before)} 颗`, { type: 'error' });
              return;
            }
            delta = -amount;
            type = 'consume';
            message = `色号 ${color.id} 消耗 ${formatNumber(amount)} 颗（${formatNumber(before)} → ${formatNumber(before - amount)}）`;
          } else {
            delta = amount - before;
            if (delta === 0) {
              notify('库存没有变化', { type: 'info' });
              return;
            }
            type = 'adjust';
            message = `色号 ${color.id} 库存校正为 ${formatNumber(amount)} 颗（原 ${formatNumber(before)} 颗）`;
          }

          const applied = applyChanges({ [color.id]: delta });
          if (!Object.keys(applied).length) {
            notify('库存没有变化', { type: 'info' });
            return;
          }
          pushLog(type, message, applied);
          refreshDetail();
          refreshAll();
          notify(mode === 'consume' ? '已记录消耗' : mode === 'set' ? '库存已校正' : '补货已记录');
        }

        dialog.querySelectorAll('[data-bead-amount]').forEach((button) => {
          button.addEventListener('click', () => {
            amountInput.value = button.dataset.beadAmount;
            amountInput.focus();
          });
        });

        dialog.querySelector('[data-copy-hex]').addEventListener('click', async () => {
          const ok = await copyText(color.hex);
          notify(ok ? '色值已复制' : '复制失败', { type: ok ? 'success' : 'error' });
        });

        dialog.querySelectorAll('[data-bead-adjust]').forEach((button) => {
          button.addEventListener('click', () => adjust(button.dataset.beadAdjust));
        });

        amountInput.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            adjust('add');
          }
        });
      }

      /* ---------------- 快速补货 ---------------- */

      function openRestockDialog() {
        const selected = new Set();
        let restockQuery = '';

        showDialog({
          size: 'is-wide',
          eyebrow: 'QUICK RESTOCK',
          title: '快速补货',
          subtitle: '选择一个或多个色号，为它们补充同样的数量。',
          body: `
            <div class="restock-search">
              ${icons.search}
              <input class="input" id="restock-search" type="search" placeholder="搜索色号或色值" data-autofocus>
            </div>
            <div class="restock-meta">
              <span id="restock-selected">未选择色号</span>
              <div>
                <button class="text-link" type="button" data-restock-select="low">全选低库存</button>
                <button class="text-link" type="button" data-restock-select="none">清空选择</button>
              </div>
            </div>
            <div class="restock-list" id="restock-list"></div>`,
          footer: `
            <label class="restock-amount">每个色号补充
              <input class="input" id="restock-amount" type="number" min="1" max="9999999" step="10" value="500" inputmode="numeric">
              <span>颗</span>
            </label>
            <button class="btn btn--primary" type="button" id="restock-confirm" disabled>选择色号后补货</button>`
        });

        const list = dialog.querySelector('#restock-list');
        const search = dialog.querySelector('#restock-search');
        const selectedLabel = dialog.querySelector('#restock-selected');
        const confirmButton = dialog.querySelector('#restock-confirm');

        function matches(color) {
          const term = restockQuery.trim().toLowerCase().replace(/^#/, '');
          if (!term) return true;
          return color.id.toLowerCase().includes(term) || color.hex.toLowerCase().replace(/^#/, '').includes(term);
        }

        function updateSelection() {
          selectedLabel.textContent = selected.size ? `已选择 ${selected.size} 个色号` : '未选择色号';
          confirmButton.disabled = selected.size === 0;
          confirmButton.textContent = selected.size ? `为 ${selected.size} 个色号补充` : '选择色号后补货';
          list.querySelectorAll('[data-restock-id]').forEach((button) => {
            button.classList.toggle('is-selected', selected.has(button.dataset.restockId));
            button.setAttribute('aria-pressed', String(selected.has(button.dataset.restockId)));
          });
        }

        function renderList() {
          const colors = PALETTE.filter(matches);
          list.innerHTML = colors.length
            ? colors
                .map(
                  (color) => `
                    <button class="restock-item ${selected.has(color.id) ? 'is-selected' : ''}" type="button"
                      data-restock-id="${color.id}" aria-pressed="${selected.has(color.id)}"
                      style="--bead-color:${color.hex}">
                      <span class="bead-swatch"></span>
                      <span class="restock-item__id">${color.id}</span>
                      <span class="restock-item__stock">${formatCompact(stockOf(color.id))}</span>
                      <span class="restock-item__check">${icons.check}</span>
                    </button>`
                )
                .join('')
            : `<div class="restock-empty">没有找到色号</div>`;
          updateSelection();
        }

        list.addEventListener('click', (event) => {
          const button = event.target.closest('[data-restock-id]');
          if (!button) return;
          const id = button.dataset.restockId;
          if (selected.has(id)) selected.delete(id);
          else selected.add(id);
          updateSelection();
        });

        search.addEventListener('input', () => {
          restockQuery = search.value;
          renderList();
        });

        dialog.querySelectorAll('[data-restock-select]').forEach((button) => {
          button.addEventListener('click', () => {
            if (button.dataset.restockSelect === 'low') {
              lowColors().forEach((color) => selected.add(color.id));
            } else {
              selected.clear();
            }
            updateSelection();
          });
        });

        confirmButton.addEventListener('click', () => {
          if (!selected.size) return;
          const amount = clampInt(dialog.querySelector('#restock-amount').value, 1, MAX_QUANTITY, 0);
          if (!amount) {
            notify('补充数量必须大于 0', { type: 'info' });
            return;
          }
          const changes = {};
          selected.forEach((id) => {
            changes[id] = amount;
          });
          const applied = applyChanges(changes);
          if (!Object.keys(applied).length) {
            notify('没有产生库存变动', { type: 'info' });
            return;
          }
          pushLog('restock', `为 ${Object.keys(applied).length} 个色号各补充 ${formatNumber(amount)} 颗`, applied);
          dialog.close();
          refreshAll();
          notify(`已为 ${Object.keys(applied).length} 个色号补货`);
        });

        renderList();
      }

      /* ---------------- 作品扣料 ---------------- */

      function openDeductDialog() {
        showDialog({
          size: 'is-wide',
          eyebrow: 'PROJECT DEDUCTION',
          title: '作品扣料',
          subtitle: '上传图纸自动识别，或手动填写色号；确认后才会扣减库存。',
          body: `
            <label class="bead-field bead-field--wide">
              <span>作品名称</span>
              <input class="input" id="deduct-subject" type="text" maxlength="40" placeholder="例如：草莓挂件" data-autofocus>
            </label>

            <div class="blueprint-box" id="blueprint-box">
              <input id="blueprint-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
              <div class="blueprint-drop" id="blueprint-drop" role="button" tabindex="0">
                <span class="blueprint-drop__icon">${icons.image}</span>
                <div class="blueprint-drop__copy">
                  <strong>上传图纸，自动识别色号</strong>
                  <p>支持 PNG / JPG。请确保图片中包含“用料清单 / 图例”区域。</p>
                </div>
                <span class="btn btn--ghost btn--sm">选择图纸</span>
              </div>
              <div class="blueprint-selected" id="blueprint-selected" hidden>
                <span class="blueprint-thumb"><img id="blueprint-preview" alt="图纸预览"></span>
                <div class="blueprint-fileinfo">
                  <strong id="blueprint-name"></strong>
                  <span id="blueprint-meta"></span>
                </div>
                <button class="btn btn--ghost btn--sm" type="button" data-blueprint-pick>更换</button>
                <button class="icon-btn" type="button" data-blueprint-remove aria-label="移除图纸">${icons.close}</button>
              </div>
              <div class="blueprint-recognize-row" id="blueprint-recognize-row" hidden>
                <span>识别结果会先填入下方清单，核对后再扣减</span>
                <button class="btn btn--primary btn--sm" type="button" id="blueprint-recognize">${icons.scan}<span>识别图纸</span></button>
              </div>
              <div class="blueprint-status" id="blueprint-status" hidden></div>
              <p class="blueprint-note" id="blueprint-note">点击识别时，图纸会发送到部署的视觉模型服务，仅用于提取色号与数量。</p>
            </div>

            <div class="deduct-rows" id="deduct-rows"></div>
            <button class="deduct-add" type="button" data-deduct-add>${icons.plus}<span>手动添加一行色号</span></button>
            <p class="deduct-total" id="deduct-total">尚未填写扣料清单</p>
            <p class="bead-hint">库存不足时不会执行扣减。保存后会写入操作记录，也可以撤销。</p>`,
          footer: `
            <button class="btn btn--ghost" type="button" data-dialog-close>取消</button>
            <button class="btn btn--primary" type="button" id="deduct-confirm">${icons.package}<span>确认扣减</span></button>`
        });

        const rowsNode = dialog.querySelector('#deduct-rows');
        const fileInput = dialog.querySelector('#blueprint-file');
        const dropZone = dialog.querySelector('#blueprint-drop');
        const selectedNode = dialog.querySelector('#blueprint-selected');
        const previewImage = dialog.querySelector('#blueprint-preview');
        const nameNode = dialog.querySelector('#blueprint-name');
        const metaNode = dialog.querySelector('#blueprint-meta');
        const recognizeRow = dialog.querySelector('#blueprint-recognize-row');
        const recognizeButton = dialog.querySelector('#blueprint-recognize');
        const statusNode = dialog.querySelector('#blueprint-status');
        const noteNode = dialog.querySelector('#blueprint-note');
        const totalNode = dialog.querySelector('#deduct-total');
        const confirmButton = dialog.querySelector('#deduct-confirm');

        let currentImage = null;
        let recognizing = false;
        let recognizeController = null;
        let recognizedOnce = false;

        if (location.protocol === 'file:') {
          noteNode.textContent = '当前是本地文件模式，识别服务不可用；你仍然可以手动填写扣料清单。';
          noteNode.classList.add('is-warning');
        }

        function setStatus(type, message) {
          statusNode.hidden = false;
          statusNode.className = `blueprint-status is-${type}`;
          const icon =
            type === 'error' ? icons.alert : type === 'success' ? icons.check : type === 'info' ? icons.info : '';
          statusNode.innerHTML =
            type === 'loading'
              ? '<span class="blueprint-spinner"></span><span class="blueprint-status__text"></span>'
              : `<span class="blueprint-status__icon">${icon}</span><span class="blueprint-status__text"></span>`;
          statusNode.querySelector('.blueprint-status__text').textContent = message;
        }

        function hideStatus() {
          statusNode.hidden = true;
          statusNode.innerHTML = '';
        }

        function updateSummary() {
          let colors = 0;
          let total = 0;
          let short = 0;
          rowsNode.querySelectorAll('.deduct-row').forEach((row) => {
            const id = row.querySelector('.deduct-id').value.trim().toUpperCase();
            const count = Number(row.querySelector('.deduct-count').value);
            if (!BY_ID.has(id) || !Number.isFinite(count) || count <= 0) return;
            colors += 1;
            total += Math.floor(count);
            if (stockOf(id) < count) short += 1;
          });
          totalNode.classList.toggle('is-warning', short > 0);
          totalNode.textContent = colors
            ? `共 ${colors} 色 · ${formatNumber(total)} 颗${short ? ` · ${short} 色库存不足` : ''}`
            : '尚未填写扣料清单';
          confirmButton.innerHTML = `${icons.package}<span>${colors ? `确认扣减 ${formatNumber(total)} 颗` : '确认扣减'}</span>`;
        }

        function updateRow(row) {
          const idInput = row.querySelector('.deduct-id');
          const countInput = row.querySelector('.deduct-count');
          const swatch = row.querySelector('.deduct-swatch');
          const status = row.querySelector('.deduct-stock');
          const id = idInput.value.trim().toUpperCase();
          const count = Number(countInput.value) || 0;
          const color = BY_ID.get(id);
          const stock = color ? stockOf(color.id) : 0;

          swatch.style.setProperty('--bead-color', color ? color.hex : 'transparent');
          swatch.classList.toggle('is-empty', !color);
          row.classList.toggle('is-invalid', Boolean(id) && !color);
          row.classList.toggle('is-insufficient', Boolean(color) && count > stock);

          if (!id) status.textContent = '选择色号';
          else if (!color) status.textContent = '没有这个色号';
          else status.textContent = `库存 ${formatNumber(stock)} 颗`;
          updateSummary();
        }

        function addRow(idValue, countValue, shouldFocus) {
          const row = document.createElement('div');
          row.className = 'deduct-row';
          row.innerHTML = `
            <span class="deduct-swatch bead-swatch" style="--bead-color:transparent"></span>
            <div class="deduct-row__id">
              <input class="input deduct-id" type="text" maxlength="4" list="perler-color-options" placeholder="A1" aria-label="色号">
              <small class="deduct-stock">选择色号</small>
            </div>
            <label class="deduct-row__count">
              <input class="input deduct-count" type="number" min="0" max="9999999" step="1" placeholder="0" aria-label="数量">
              <span>颗</span>
            </label>
            <button class="icon-btn" type="button" data-deduct-remove title="移除" aria-label="移除这一行">${icons.trash}</button>`;
          rowsNode.appendChild(row);
          const idInput = row.querySelector('.deduct-id');
          idInput.value = idValue || '';
          row.querySelector('.deduct-count').value = countValue || '';
          updateRow(row);
          row.querySelectorAll('input').forEach((input) => {
            input.addEventListener('input', () => updateRow(row));
          });
          row.querySelector('.deduct-id').addEventListener('change', (event) => {
            event.target.value = event.target.value.trim().toUpperCase();
            updateRow(row);
          });
          row.querySelector('[data-deduct-remove]').addEventListener('click', () => {
            if (rowsNode.children.length <= 1) {
              row.querySelector('.deduct-id').value = '';
              row.querySelector('.deduct-count').value = '';
              updateRow(row);
              row.querySelector('.deduct-id').focus();
            } else {
              row.remove();
              updateSummary();
            }
          });
          if (shouldFocus !== false) idInput.focus();
        }

        function setImage(info) {
          currentImage = info;
          previewImage.src = info.dataUrl;
          nameNode.textContent = info.name;
          metaNode.textContent = `${info.width} × ${info.height} · ${formatBytes(info.bytes)}`;
          dropZone.hidden = true;
          selectedNode.hidden = false;
          recognizeRow.hidden = false;
          hideStatus();
        }

        function clearImage() {
          if (recognizeController) recognizeController.abort();
          currentImage = null;
          fileInput.value = '';
          previewImage.removeAttribute('src');
          dropZone.hidden = false;
          selectedNode.hidden = true;
          recognizeRow.hidden = true;
          hideStatus();
        }

        async function handleImageFile(file) {
          if (!file || recognizing) return;
          try {
            setStatus('loading', '正在准备图片…');
            const info = await prepareBlueprintImage(file);
            setImage(info);
          } catch (error) {
            setStatus('error', error.message || '无法读取这张图片');
          } finally {
            fileInput.value = '';
          }
        }

        function pickFile() {
          if (!recognizing) fileInput.click();
        }

        function applyRecognized(items) {
          const merged = new Map();
          rowsNode.querySelectorAll('.deduct-row').forEach((row) => {
            const id = row.querySelector('.deduct-id').value.trim().toUpperCase();
            const count = Number(row.querySelector('.deduct-count').value);
            if (BY_ID.has(id) && Number.isFinite(count) && count > 0) {
              merged.set(id, Math.floor(count));
            }
          });
          items.forEach((item) => merged.set(item.id, item.count));

          rowsNode.innerHTML = '';
          if (!merged.size) {
            addRow('', '', false);
            return;
          }
          Array.from(merged.entries())
            .sort((a, b) => {
              if (a[0][0] !== b[0][0]) return a[0][0].localeCompare(b[0][0]);
              return Number(a[0].slice(1)) - Number(b[0].slice(1));
            })
            .forEach(([id, count]) => addRow(id, count, false));
          updateSummary();
        }

        async function recognizeBlueprint() {
          if (!currentImage || recognizing) return;
          recognizing = true;
          recognizeButton.disabled = true;
          recognizeButton.innerHTML = '<span class="blueprint-spinner"></span><span>识别中…</span>';
          setStatus('loading', '正在读取图纸中的色号与数量，通常需要几秒…');
          recognizeController = new AbortController();

          try {
            const payload = await requestBlueprintRecognition(currentImage.dataUrl, recognizeController.signal);
            const valid = [];
            const ignored = new Set(Array.isArray(payload.ignored) ? payload.ignored : []);
            payload.items.forEach((item) => {
              const id = String(item.id || '').trim().toUpperCase();
              const count = Number(item.count);
              if (BY_ID.has(id) && Number.isFinite(count) && count > 0) {
                valid.push({ id, count: Math.floor(count) });
              } else if (id || count) {
                ignored.add(id || String(item.count || ''));
              }
            });

            if (!valid.length) {
              throw new Error('没有识别到可用色号。请确认图纸包含清晰的图例，或裁剪到图例区域后重试。');
            }

            applyRecognized(valid);
            recognizedOnce = true;
            const extra = ignored.size ? `，忽略了 ${ignored.size} 个无法匹配的项` : '';
            setStatus('success', `识别到 ${valid.length} 个色号，已填入下方清单${extra}。请核对后再扣减。`);
          } catch (error) {
            if (error && error.name === 'AbortError') return;
            setStatus('error', error.message || '识别失败，请重试');
          } finally {
            recognizing = false;
            recognizeController = null;
            if (recognizeButton.isConnected) {
              recognizeButton.disabled = false;
              recognizeButton.innerHTML = `${icons.scan}<span>${recognizedOnce ? '重新识别' : '识别图纸'}</span>`;
            }
          }
        }

        dropZone.addEventListener('click', pickFile);
        dropZone.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            pickFile();
          }
        });

        fileInput.addEventListener('change', () => {
          const file = fileInput.files && fileInput.files[0];
          if (file) handleImageFile(file);
        });

        dialog.querySelectorAll('[data-blueprint-pick]').forEach((button) => {
          button.addEventListener('click', pickFile);
        });
        dialog.querySelector('[data-blueprint-remove]').addEventListener('click', clearImage);

        const box = dialog.querySelector('#blueprint-box');
        ['dragenter', 'dragover'].forEach((type) => {
          box.addEventListener(type, (event) => {
            event.preventDefault();
            if (!recognizing) box.classList.add('is-dragover');
          });
        });
        ['dragleave', 'drop'].forEach((type) => {
          box.addEventListener(type, (event) => {
            event.preventDefault();
            box.classList.remove('is-dragover');
          });
        });
        box.addEventListener('drop', (event) => {
          const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
          if (file) handleImageFile(file);
        });

        recognizeButton.addEventListener('click', recognizeBlueprint);

        dialog.addEventListener(
          'close',
          () => {
            if (recognizeController) recognizeController.abort();
            recognizeController = null;
          },
          { once: true }
        );

        dialog.querySelector('[data-deduct-add]').addEventListener('click', () => addRow('', ''));
        confirmButton.addEventListener('click', () => {
          const subject = dialog.querySelector('#deduct-subject').value.trim() || '未命名作品';
          const totals = {};
          let invalid = false;
          let hasAny = false;

          rowsNode.querySelectorAll('.deduct-row').forEach((row) => {
            const id = row.querySelector('.deduct-id').value.trim().toUpperCase();
            const count = Number(row.querySelector('.deduct-count').value);
            if (!id && !count) return;
            if (!BY_ID.has(id) || !Number.isFinite(count) || count <= 0) {
              invalid = true;
              row.classList.add('is-invalid');
              return;
            }
            hasAny = true;
            totals[id] = (totals[id] || 0) + Math.floor(count);
          });

          if (invalid) {
            notify('有色号或数量填写不正确', { type: 'error' });
            return;
          }
          if (!hasAny) {
            notify('至少填写一行色号和数量', { type: 'info' });
            return;
          }

          const insufficient = [];
          Object.entries(totals).forEach(([id, count]) => {
            if (stockOf(id) < count) {
              insufficient.push(`${id} 缺 ${formatNumber(count - stockOf(id))} 颗`);
            }
          });
          if (insufficient.length) {
            notify(`库存不足：${insufficient.slice(0, 3).join('、')}${insufficient.length > 3 ? ' 等' : ''}`, {
              type: 'error',
              duration: 5200
            });
            return;
          }

          const changes = {};
          Object.entries(totals).forEach(([id, count]) => {
            changes[id] = -count;
          });
          const applied = applyChanges(changes);
          const totalCount = Object.values(totals).reduce((sum, count) => sum + count, 0);
          pushLog('deduct', `用于制作【${subject}】，消耗 ${formatNumber(totalCount)} 颗豆子（${Object.keys(totals).length} 色）`, applied);
          dialog.close();
          refreshAll();
          notify(`已扣减 ${formatNumber(totalCount)} 颗豆子`);
        });

        addRow('', '', false);
        updateSummary();
      }

      /* ---------------- 批量设置 ---------------- */

      function openBatchDialog() {
        showDialog({
          size: 'is-narrow',
          eyebrow: 'BULK INITIALIZE',
          title: '批量设置库存',
          subtitle: '给全部 221 色一个统一的初始数量。',
          body: `
            <div class="batch-warning">
              ${icons.alert}
              <span>这会覆盖当前所有色号的库存记录。如果你只想补几个色号，请使用「快速补货」或直接点击色卡调整。</span>
            </div>
            <label class="bead-field bead-field--wide">
              <span>将全部色号设为</span>
              <span class="batch-amount">
                <input class="input" id="batch-amount" type="number" min="0" max="9999999" step="100" value="1000" inputmode="numeric" data-autofocus>
                <small>颗</small>
              </span>
            </label>
            <label class="batch-check">
              <input id="batch-confirm-check" type="checkbox">
              <span>我明白，这会覆盖现有库存</span>
            </label>`,
          footer: `
            <button class="btn btn--ghost" type="button" data-dialog-close>取消</button>
            <button class="btn btn--primary" type="button" id="batch-confirm" disabled>覆盖全部库存</button>`
        });

        const amountInput = dialog.querySelector('#batch-amount');
        const check = dialog.querySelector('#batch-confirm-check');
        const confirm = dialog.querySelector('#batch-confirm');

        check.addEventListener('change', () => {
          confirm.disabled = !check.checked;
        });

        confirm.addEventListener('click', () => {
          if (!check.checked) return;
          const amount = clampInt(amountInput.value, 0, MAX_QUANTITY, 0);
          state.stock = {};
          if (amount > 0) {
            PALETTE.forEach((color) => {
              state.stock[color.id] = amount;
            });
          }
          pushLog('batch', `将全部 ${PALETTE.length} 色库存设置为 ${formatNumber(amount)} 颗`, null);
          dialog.close();
          refreshAll();
          notify(amount > 0 ? `已将全部色号设为 ${formatNumber(amount)} 颗` : '已清空全部库存');
        });
      }

      /* ---------------- 操作记录与撤销 ---------------- */

      function canUndoLog(log) {
        return Boolean(log && log.changes && Object.keys(log.changes).length && !log.undone && log.type !== 'undo' && log.type !== 'batch' && log.type !== 'import');
      }

      function logItemHTML(log) {
        const meta = LOG_META[log.type] || LOG_META.adjust;
        const changeEntries = log.changes ? Object.entries(log.changes) : [];
        const added = changeEntries.filter(([, amount]) => amount > 0).reduce((sum, [, amount]) => sum + amount, 0);
        const removed = changeEntries.filter(([, amount]) => amount < 0).reduce((sum, [, amount]) => sum - amount, 0);
        return `
          <article class="log-item ${log.undone ? 'is-undone' : ''}" style="--log-color:${meta.color}">
            <span class="log-item__icon">${meta.icon}</span>
            <div class="log-item__body">
              <div class="log-item__meta">
                <span class="log-type">${logTypeLabel(log.type)}</span>
                <time>${formatLogTime(log.at)}</time>
                ${log.undone ? '<span class="log-undone">已撤销</span>' : ''}
                ${
                  canUndoLog(log)
                    ? `<button class="log-undo" type="button" data-undo-log="${log.id}">${icons.undo}<span>撤销</span></button>`
                    : ''
                }
              </div>
              <p class="log-message">${escapeHtml(log.message)}</p>
              ${
                changeEntries.length
                  ? `<details class="log-details">
                      <summary>${changeEntries.length} 个色号 · ${added ? `+${formatNumber(added)}` : ''}${added && removed ? ' / ' : ''}${removed ? `-${formatNumber(removed)}` : ''}</summary>
                      <div class="log-changes">
                        ${changeEntries
                          .map(([id, amount]) => {
                            const color = BY_ID.get(id);
                            return `<span class="log-change">
                              <span class="bead-swatch" style="--bead-color:${color ? color.hex : '#ccc'}"></span>
                              <b>${id}</b>
                              <em class="${amount > 0 ? 'is-plus' : 'is-minus'}">${amount > 0 ? '+' : ''}${formatNumber(amount)}</em>
                            </span>`;
                          })
                          .join('')}
                      </div>
                    </details>`
                  : ''
              }
            </div>
          </article>`;
      }

      function openLogsDialog() {
        const logs = state.logs;
        showDialog({
          size: 'is-wide',
          eyebrow: 'STOCK HISTORY',
          title: '库存流转记录',
          subtitle: `共 ${logs.length} 条，最多保留最近 ${MAX_LOGS} 条。`,
          body: logs.length
            ? `<div class="log-list">${logs.map(logItemHTML).join('')}</div>`
            : `<div class="bead-empty bead-empty--compact">
                <span class="bead-empty__icon">${icons.history}</span>
                <h3>还没有库存记录</h3>
                <p>补货、消耗、校正和作品扣料都会记录在这里。</p>
              </div>`,
          footer: `
            <span class="log-footer-hint">${icons.info}撤销会反向调整库存并保留原记录</span>
            <button class="btn btn--ghost btn--sm" type="button" data-tool-action="export">${icons.download}<span>导出备份</span></button>`
        });

        dialog.querySelectorAll('[data-undo-log]').forEach((button) => {
          button.addEventListener('click', () => undoLog(button.dataset.undoLog));
        });

        const exportButton = dialog.querySelector('[data-tool-action="export"]');
        if (exportButton) exportButton.addEventListener('click', exportInventory);
      }

      function undoLog(logId) {
        const log = state.logs.find((item) => item.id === logId);
        if (!log || !canUndoLog(log)) {
          notify('这条记录无法撤销', { type: 'info' });
          return;
        }
        const inverse = {};
        Object.entries(log.changes).forEach(([id, amount]) => {
          inverse[id] = -amount;
        });
        const applied = applyChanges(inverse);
        if (!Object.keys(applied).length) {
          notify('当前库存无法回退这条操作', { type: 'error' });
          return;
        }
        log.undone = true;
        const brief = log.message.length > 46 ? `${log.message.slice(0, 46)}…` : log.message;
        pushLog('undo', `撤销了「${brief}」并恢复库存`, applied);
        refreshAll();
        openLogsDialog();
        notify('已撤销并恢复库存');
      }

      /* ---------------- 导入 / 导出 ---------------- */

      function exportInventory() {
        const payload = {
          app: 'lingguang-perler-workbench',
          version: 1,
          palette: 'MARD-221',
          exportedAt: new Date().toISOString(),
          threshold: state.threshold,
          stock: state.stock,
          logs: state.logs
        };
        download(`拼豆库存-${dateKey()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
        notify('库存备份已导出');
      }

      async function handleImportFile(file) {
        if (!file) return;
        if (file.size > 4 * 1024 * 1024) {
          notify('文件太大，请选择 4MB 以内的备份', { type: 'error' });
          refs.importInput.value = '';
          return;
        }
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('备份内容不是对象');
          }
          const raw = parsed.stock && typeof parsed.stock === 'object' ? parsed : { stock: parsed };
          const imported = normalizeState(raw);
          if (!Object.keys(imported.stock).length && !imported.logs.length) {
            throw new Error('备份中没有可识别的库存');
          }
          const importedTotal = Object.values(imported.stock).reduce((sum, value) => sum + Number(value || 0), 0);

          showDialog({
            size: 'is-narrow',
            eyebrow: 'IMPORT BACKUP',
            title: '导入库存备份',
            subtitle: file.name,
            body: `
              <div class="import-summary">
                <div><strong>${Object.keys(imported.stock).length}</strong><span>个有库存色号</span></div>
                <div><strong>${formatNumber(importedTotal)}</strong><span>颗豆子</span></div>
                <div><strong>${imported.logs.length}</strong><span>条流转记录</span></div>
              </div>
              <div class="batch-warning">
                ${icons.alert}
                <span>导入会覆盖当前库存、预警线和操作记录。建议先导出当前数据作为备份。</span>
              </div>`,
            footer: `
              <button class="btn btn--ghost" type="button" data-dialog-close>取消</button>
              <button class="btn btn--primary" type="button" id="import-confirm">覆盖并导入</button>`
          });

          dialog.querySelector('#import-confirm').addEventListener('click', () => {
            state = imported;
            pushLog('import', `从备份文件「${file.name}」恢复库存数据`, null);
            dialog.close();
            refreshAll();
            notify(`已导入 ${Object.keys(imported.stock).length} 个色号`);
          });
        } catch (error) {
          console.error('[Perler] 导入失败：', error);
          notify('无法读取这个备份文件，请确认 JSON 格式正确', { type: 'error' });
        } finally {
          refs.importInput.value = '';
        }
      }

      /* ---------------- 事件 ---------------- */

      container.addEventListener('click', (event) => {
        const toolAction = event.target.closest('[data-tool-action]');
        if (toolAction && !dialog.open) {
          const action = toolAction.dataset.toolAction;
          if (action === 'restock') openRestockDialog();
          else if (action === 'deduct') openDeductDialog();
          else if (action === 'logs') openLogsDialog();
          else if (action === 'batch') openBatchDialog();
          else if (action === 'export') exportInventory();
          else if (action === 'import') refs.importInput.click();
          return;
        }

        const filterButton = event.target.closest('[data-perler-filter]');
        if (filterButton) {
          filter = filterButton.dataset.perlerFilter;
          renderSeries();
          return;
        }

        const setFilter = event.target.closest('[data-set-filter]');
        if (setFilter) {
          filter = setFilter.dataset.setFilter;
          renderSeries();
          window.requestAnimationFrame(() => {
            container.querySelector('.perler-inventory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
          return;
        }

        const seriesToggle = event.target.closest('[data-series-toggle]');
        if (seriesToggle) {
          const series = seriesToggle.dataset.seriesToggle;
          if (expandedSeries.has(series)) expandedSeries.delete(series);
          else expandedSeries.add(series);
          renderSeries();
          return;
        }

        const bead = event.target.closest('[data-bead-id]');
        if (bead) {
          const color = BY_ID.get(bead.dataset.beadId);
          if (color) openBeadDialog(color);
          return;
        }

        if (event.target.closest('[data-reset-filters]')) {
          clearFilters();
        }
      });

      refs.search.addEventListener('input', () => {
        query = refs.search.value;
        renderSeries();
      });

      refs.expand.addEventListener('click', () => {
        if (query.trim() || filter !== 'all') return;
        const allOpen = SERIES_ORDER.every((series) => expandedSeries.has(series));
        if (allOpen) expandedSeries.clear();
        else SERIES_ORDER.forEach((series) => expandedSeries.add(series));
        renderSeries();
      });

      refs.threshold.addEventListener('change', () => {
        const next = clampInt(refs.threshold.value, 0, MAX_QUANTITY, DEFAULT_THRESHOLD);
        state.threshold = next;
        refs.threshold.value = String(next);
        save();
        refreshAll();
      });

      refs.threshold.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          refs.threshold.blur();
        }
      });

      refs.importInput.addEventListener('change', () => {
        const file = refs.importInput.files && refs.importInput.files[0];
        if (file) handleImportFile(file);
      });

      refreshAll();

      return () => {
        document.body.classList.remove('bead-modal-open');
        if (dialog.open) dialog.close();
      };
    }
  });
})();
