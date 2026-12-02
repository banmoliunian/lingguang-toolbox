(function () {
  'use strict';

  const cfg = window.APP_CONFIG;
  const Tools = window.Toolbox;
  const Store = window.Store;
  const U = window.Utils;
  const Icons = window.Icons;

  const els = {
    html: document.documentElement,
    sidebar: document.querySelector('#sidebar'),
    menuToggle: document.querySelector('#menu-toggle'),
    sidebarClose: document.querySelector('#sidebar-close'),
    drawerScrim: document.querySelector('#drawer-scrim'),
    themeToggle: document.querySelector('#theme-toggle'),
    themeLabel: document.querySelector('#theme-label'),
    pageEyebrow: document.querySelector('#page-eyebrow'),
    pageTitle: document.querySelector('#page-title'),
    backButton: document.querySelector('#back-button'),
    searchTrigger: document.querySelector('#search-trigger'),
    view: document.querySelector('#view'),
    main: document.querySelector('#main'),
    navAllCount: document.querySelector('#nav-all-count'),
    navFavoriteCount: document.querySelector('#nav-favorite-count'),
    categoryNav: document.querySelector('#category-nav'),
    commandLayer: document.querySelector('#command-layer'),
    commandInput: document.querySelector('#command-input'),
    commandResults: document.querySelector('#command-results'),
    toastRegion: document.querySelector('#toast-region')
  };

  const state = {
    route: { name: 'home' },
    category: 'all',
    cleanup: null,
    returnHash: '#/',
    commandIndex: 0,
    commandItems: [],
    lastCommandFocus: null
  };

  const systemTheme = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let themePreference = 'auto';

  const PAGE_META = {
    home: { eyebrow: 'PERSONAL WORKBENCH', title: '工具台' },
    favorites: { eyebrow: 'YOUR COLLECTION', title: '我的收藏' },
    recent: { eyebrow: 'RECENTLY USED', title: '最近使用' },
    guide: { eyebrow: 'MAKE IT YOURS', title: '扩展指南' }
  };

  const GUIDE_CODE = `(function () {
  const { register, icons } = window.Toolbox;

  register({
    id: 'my-tool',
    name: '我的新工具',
    summary: '一句话说明它能帮你做什么。',
    icon: icons.spark,
    accent: '#df6a3d',
    category: 'record',
    tags: ['自定义', '实验'],

    mount(container, ctx) {
      container.innerHTML = \`
        <section class="workspace-card">
          <div class="workspace-head">
            <p class="eyebrow">MY TOOL</p>
            <h2 class="workspace-title">你好，工具台</h2>
          </div>
          <button class="btn btn--primary" type="button" id="hello">
            点我
          </button>
        </section>
      \`;

      container.querySelector('#hello').addEventListener('click', () => {
        ctx.toast('新工具跑起来了');
      });

      // 有定时器或全局监听时，在这里清理
      return () => {};
    }
  });
})();`;

  /* ============================================================
     初始化
     ============================================================ */

  function init() {
    hydrateIcons(document);
    initTheme();
    renderCategoryNav();
    updateCounts();
    bindStaticEvents();
    handleRoute();
  }

  function hydrateIcons(root) {
    root.querySelectorAll('[data-icon]').forEach((node) => {
      const name = node.dataset.icon;
      if (Icons[name]) node.innerHTML = Icons[name];
    });
  }

  /* ============================================================
     主题
     ============================================================ */

  function initTheme() {
    const stored = Store.get('theme', null);
    themePreference = stored === 'dark' || stored === 'light' || stored === 'auto' ? stored : 'auto';
    applyTheme(themePreference);

    if (systemTheme) {
      const onChange = () => {
        if (themePreference === 'auto') applyTheme('auto');
      };
      if (typeof systemTheme.addEventListener === 'function') systemTheme.addEventListener('change', onChange);
      else if (typeof systemTheme.addListener === 'function') systemTheme.addListener(onChange);
    }
  }

  function applyTheme(preference) {
    const safe = preference === 'dark' || preference === 'light' ? preference : 'auto';
    const prefersDark = Boolean(systemTheme && systemTheme.matches);
    const resolved = safe === 'dark' || (safe === 'auto' && prefersDark) ? 'dark' : 'light';
    themePreference = safe;
    els.html.dataset.theme = resolved;
    els.themeLabel.textContent = resolved === 'dark' ? '浅色模式' : '深色模式';
    els.themeToggle.setAttribute('aria-label', `切换到${resolved === 'dark' ? '浅色' : '深色'}模式`);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0c110e' : '#202b27');
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    Store.set('theme', next);
    applyTheme(next);
    showToast(next === 'dark' ? '已切换到深色模式' : '已切换到浅色模式', { type: 'info' });
  }

  /* ============================================================
     路由
     ============================================================ */

  function parseRoute() {
    let raw = location.hash.replace(/^#\/?/, '');
    if (!raw) return { name: 'home' };
    const parts = raw
      .split('/')
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch (error) {
          return part;
        }
      });

    if (parts[0] === 'tool' && parts[1]) return { name: 'tool', id: parts[1] };
    if (parts[0] === 'favorites' || parts[0] === 'recent' || parts[0] === 'guide') {
      return { name: parts[0] };
    }
    return { name: 'home' };
  }

  function handleRoute() {
    const route = parseRoute();
    if (route.name === 'tool' && state.route.name !== 'tool') {
      state.returnHash = location.hash || '#/';
    }

    teardownTool();
    state.route = route;
    closeSidebar();
    closeCommand();
    setHeader(route);

    if (route.name === 'home') {
      renderHome();
    } else if (route.name === 'favorites') {
      renderFavorites();
    } else if (route.name === 'recent') {
      renderRecent();
    } else if (route.name === 'guide') {
      renderGuide();
    } else if (route.name === 'tool') {
      const tool = Tools.get(route.id);
      if (tool) {
        Store.touchRecent(tool.id);
        renderTool(tool);
      } else {
        renderNotFound(route.id);
      }
    }

    updateNavActive(route);
    updateCounts();
    scrollToTop();
  }

  function go(hash) {
    if ((location.hash || '#/') === hash) {
      handleRoute();
      return;
    }
    location.hash = hash;
  }

  function setHeader(route) {
    let meta = PAGE_META[route.name];
    if (route.name === 'tool') {
      const tool = Tools.get(route.id);
      meta = tool
        ? { eyebrow: `${tool.categoryMeta.label.toUpperCase()} · TOOL`, title: tool.name }
        : { eyebrow: 'TOOL NOT FOUND', title: '未找到工具' };
    }
    if (!meta) meta = PAGE_META.home;

    els.pageEyebrow.textContent = meta.eyebrow;
    els.pageTitle.textContent = meta.title;
    els.pageTitle.title = meta.title;
    els.backButton.hidden = route.name !== 'tool';
    els.backButton.setAttribute('aria-label', route.name === 'tool' ? '返回上一页' : '返回');

    document.title = route.name === 'home' ? cfg.fullName : `${meta.title} · ${cfg.fullName}`;
  }

  function scrollToTop() {
    window.requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 1024px)').matches) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        els.main.scrollTo({ top: 0, behavior: 'auto' });
      }
    });
  }

  function teardownTool() {
    if (typeof state.cleanup === 'function') {
      try {
        state.cleanup();
      } catch (error) {
        console.error('[Lingguang] 工具清理时出错：', error);
      }
    }
    state.cleanup = null;
  }

  /* ============================================================
     侧栏 / 计数
     ============================================================ */

  function availableCategories() {
    const categories = Tools.categories().slice();
    const known = new Set(categories.map((category) => category.id));
    Tools.all().forEach((tool) => {
      if (!known.has(tool.category)) {
        categories.push(tool.categoryMeta);
        known.add(tool.category);
      }
    });
    return categories;
  }

  function renderCategoryNav() {
    const categories = availableCategories();
    els.categoryNav.innerHTML = categories
      .map((category) => {
        const count = Tools.all().filter((tool) => tool.category === category.id).length;
        return `
          <button class="category-item" type="button" data-nav-category="${U.escapeHtml(category.id)}" style="--cat-color:${U.escapeHtml(category.color)}">
            <span class="category-dot"></span>
            <span>${U.escapeHtml(category.label)}</span>
            <span class="category-count">${count}</span>
          </button>`;
      })
      .join('');
  }

  function updateCounts() {
    const all = Tools.all();
    const favorites = Store.getFavorites().filter((id) => Tools.has(id)).length;
    if (els.navAllCount) els.navAllCount.textContent = all.length;
    if (els.navFavoriteCount) els.navFavoriteCount.textContent = favorites;
    document.querySelectorAll('[data-idea-count]').forEach((node) => {
      node.textContent = Store.getIdeas().length;
    });
  }

  function updateNavActive(route) {
    document.querySelectorAll('[data-nav]').forEach((node) => {
      const name = node.dataset.nav;
      const active = route.name === name && (name !== 'home' || state.category === 'all');
      node.classList.toggle('is-active', active);
    });

    let activeCategory = 'all';
    if (route.name === 'home') activeCategory = state.category;
    if (route.name === 'tool') {
      const tool = Tools.get(route.id);
      if (tool) activeCategory = tool.category;
    }

    els.categoryNav.querySelectorAll('[data-nav-category]').forEach((node) => {
      node.classList.toggle('is-active', node.dataset.navCategory === activeCategory);
    });

    document.querySelectorAll('.side-link').forEach((node) => {
      node.classList.toggle('is-active', route.name === 'guide' && node.getAttribute('href') === '#/guide');
    });
  }

  function openSidebar() {
    document.body.classList.add('nav-open');
    els.menuToggle.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    document.body.classList.remove('nav-open');
    if (els.menuToggle) els.menuToggle.setAttribute('aria-expanded', 'false');
  }

  /* ============================================================
     首页
     ============================================================ */

  function renderHome() {
    const all = Tools.all();
    const categories = availableCategories();
    if (state.category !== 'all' && !categories.some((category) => category.id === state.category)) {
      state.category = 'all';
    }

    const filtered = state.category === 'all' ? all : all.filter((tool) => tool.category === state.category);
    const ideas = Store.getIdeas();
    const paletteCount = Array.isArray(window.MARD_PALETTE) ? window.MARD_PALETTE.length : 0;
    const now = new Date();
    const categoryLabel =
      state.category === 'all'
        ? '全部工具'
        : (categories.find((category) => category.id === state.category) || { label: '工具' }).label;
    const chips = [{ id: 'all', label: '全部' }].concat(categories.map((category) => ({ id: category.id, label: category.label })));

    els.view.innerHTML = `
      <section class="hero">
        <div class="hero__content">
          <p class="hero__kicker"><span class="kicker-line"></span>${U.escapeHtml(U.fullDateLabel(now))}</p>
          <h2 class="hero__title">${U.escapeHtml(U.greeting(now))}，<em>今天想捣鼓点什么？</em></h2>
          <p class="hero__desc">${U.escapeHtml(cfg.tagline)} 这里收着已经做好的工具，也收着还没长成工具的点子。</p>
          <div class="hero__stats">
            <div class="hero-stat"><strong>${all.length}</strong><span>件工具</span></div>
            <span class="hero-stat__divider"></span>
            <div class="hero-stat"><strong data-idea-count>${ideas.length}</strong><span>条灵感</span></div>
            <span class="hero-stat__divider"></span>
            <div class="hero-stat"><strong>${paletteCount}</strong><span>色豆卡</span></div>
          </div>
        </div>

        <div class="capture-card">
          <div class="capture-card__head">
            <span class="capture-card__label">灵感暂存</span>
            <span class="capture-card__icon">${Icons.sparkles}</span>
          </div>
          <p class="capture-card__title">先记下来，<br>晚点再打磨。</p>
          <form class="capture-form" id="quick-capture">
            <input id="quick-idea" name="idea" type="text" maxlength="500" autocomplete="off"
              placeholder="${U.escapeHtml(cfg.capturePlaceholder)}" aria-label="快速记录一条灵感">
            <button type="submit" aria-label="保存灵感">${Icons.arrowRight}</button>
          </form>
          <div class="capture-card__foot">
            <span><b data-idea-count>${ideas.length}</b> 条已收集</span>
            <a href="#/tool/idea-inbox">打开灵感箱 ${Icons.arrowUpRight}</a>
          </div>
        </div>
      </section>

      <section class="tool-section">
        <div class="section-head">
          <div>
            <p class="eyebrow">YOUR TOOLBOX</p>
            <div class="section-head__title">
              <h2>${U.escapeHtml(categoryLabel)}</h2>
              <span class="section-count">${filtered.length} 件</span>
            </div>
          </div>
          <div class="chips" role="group" aria-label="按分类筛选">
            ${chips
              .map(
                (chip) =>
                  `<button class="chip ${chip.id === state.category ? 'is-active' : ''}" type="button" data-app="filter" data-category="${U.escapeHtml(chip.id)}">${U.escapeHtml(chip.label)}</button>`
              )
              .join('')}
          </div>
        </div>

        ${
          filtered.length
            ? `<div class="tool-grid">
                ${filtered.map((tool, index) => toolCardHTML(tool, index)).join('')}
                ${newToolCardHTML(filtered.length)}
              </div>`
            : `<div class="empty-state">
                <span class="empty-state__art">${Icons.grid}</span>
                <h2>这个分类还是空的</h2>
                <p>正好，留一块空地给下一个念头。做一件只属于你的工具吧。</p>
                <div class="empty-state__actions">
                  <button class="btn btn--primary" type="button" data-app="filter" data-category="all">查看全部工具</button>
                  <a class="btn btn--ghost" href="#/guide">去扩展指南 ${Icons.arrowRight}</a>
                </div>
              </div>`
        }
      </section>
    `;

    updateNavActive(state.route);
    updateCounts();
  }

  function toolCardHTML(tool, index) {
    const favorite = Store.isFavorite(tool.id);
    const tags = tool.tags
      .slice(0, 2)
      .map((tag) => `<span class="tool-tag"># ${U.escapeHtml(tag)}</span>`)
      .join('');

    return `
      <article class="tool-card" style="--accent:${U.escapeHtml(tool.accent)};--i:${index}">
        <a class="tool-card__hit" href="#/tool/${U.escapeHtml(tool.id)}" aria-label="打开 ${U.escapeHtml(tool.name)}"></a>
        <div class="tool-card__top">
          <span class="tool-icon">${tool.icon}</span>
          <div class="tool-card__actions">
            <button class="star-btn ${favorite ? 'is-active' : ''}" type="button" data-app="toggle-favorite" data-id="${U.escapeHtml(tool.id)}"
              aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'} ${U.escapeHtml(tool.name)}" title="${favorite ? '取消收藏' : '收藏'}">
              ${Icons.star}
            </button>
          </div>
        </div>
        <div class="tool-card__body">
          <h4>${U.escapeHtml(tool.name)}</h4>
          <p>${U.escapeHtml(tool.summary)}</p>
        </div>
        <div class="tool-card__meta">${tags}</div>
        <div class="tool-card__foot">
          <span class="tool-card__category"><i></i>${U.escapeHtml(tool.categoryMeta.label)}</span>
          <span class="tool-card__open">打开 ${Icons.arrowUpRight}</span>
        </div>
      </article>`;
  }

  function newToolCardHTML(index) {
    return `
      <a class="tool-card tool-card--new" href="#/guide" style="--i:${index}">
        <span class="new-card__plus">${Icons.plus}</span>
        <h4>拓展一件新工具</h4>
        <p>复制模板，注册一个对象，就能长在这张工具台上。</p>
        <span class="new-card__link">查看扩展指南 ${Icons.arrowRight}</span>
      </a>`;
  }

  /* ============================================================
     收藏
     ============================================================ */

  function renderFavorites() {
    const favoriteTools = Store.getFavorites()
      .map((id) => Tools.get(id))
      .filter(Boolean);

    els.view.innerHTML = `
      <section class="collection-hero">
        <div class="collection-hero__copy">
          <p class="eyebrow">YOUR COLLECTION</p>
          <h2>把顺手的，<em>留在手边。</em></h2>
          <p>这里是你的私人快捷区。点亮工具卡片右上角的星星，它就会出现在这里。</p>
        </div>
        <div class="collection-hero__count"><strong>${favoriteTools.length}</strong>件收藏</div>
      </section>
      <div class="collection-body">
        ${
          favoriteTools.length
            ? `<div class="tool-grid">${favoriteTools.map((tool, index) => toolCardHTML(tool, index)).join('')}</div>`
            : `<div class="empty-state">
                <span class="empty-state__art">${Icons.star}</span>
                <h2>收藏夹还是空的</h2>
                <p>逛一圈工具台，点亮那颗星星。常用的工具，值得一个更近的位置。</p>
                <div class="empty-state__actions">
                  <a class="btn btn--primary" href="#/">去逛工具台 ${Icons.arrowRight}</a>
                </div>
              </div>`
        }
      </div>
    `;

    updateNavActive(state.route);
    updateCounts();
  }

  /* ============================================================
     最近使用
     ============================================================ */

  function renderRecent() {
    const entries = Store.getRecent()
      .map((entry) => ({ tool: Tools.get(entry.id), at: entry.at }))
      .filter((entry) => Boolean(entry.tool));

    els.view.innerHTML = `
      <section class="collection-hero">
        <div class="collection-hero__copy">
          <p class="eyebrow">RECENTLY USED</p>
          <h2>刚刚碰过的，<em>顺手再来。</em></h2>
          <p>工具台会记住你最近打开的工具，最多保留 8 个。它是你的使用轨迹，也只存在本地。</p>
        </div>
        <div class="collection-hero__count">
          <strong>${entries.length}</strong>件最近使用
          ${entries.length ? '<button class="text-link" type="button" data-app="clear-recent">清空记录</button>' : ''}
        </div>
      </section>
      <div class="collection-body">
        ${
          entries.length
            ? `<div class="recent-list">
                ${entries
                  .map(
                    (entry) => `
                    <div class="recent-row">
                      <a class="recent-row__hit" href="#/tool/${U.escapeHtml(entry.tool.id)}" aria-label="打开 ${U.escapeHtml(entry.tool.name)}"></a>
                      <span class="recent-row__icon" style="--accent:${U.escapeHtml(entry.tool.accent)}">${entry.tool.icon}</span>
                      <div class="recent-row__body">
                        <h3>${U.escapeHtml(entry.tool.name)}</h3>
                        <p>${U.escapeHtml(entry.tool.summary)}</p>
                      </div>
                      <div class="recent-row__meta">
                        <span>${U.escapeHtml(entry.tool.categoryMeta.label)}</span>
                        <span class="recent-row__time">${U.relativeDate(entry.at)}</span>
                        <span class="recent-row__arrow">${Icons.arrowUpRight}</span>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : `<div class="empty-state">
                <span class="empty-state__art">${Icons.history}</span>
                <h2>还没有留下脚印</h2>
                <p>打开任意一个工具，这里就会自动记录。下次回来，从上次停下的地方继续。</p>
                <div class="empty-state__actions">
                  <a class="btn btn--primary" href="#/">去挑一件工具 ${Icons.arrowRight}</a>
                </div>
              </div>`
        }
      </div>
    `;

    updateNavActive(state.route);
    updateCounts();
  }

  /* ============================================================
     工具页
     ============================================================ */

  function renderTool(tool) {
    const favorite = Store.isFavorite(tool.id);
    const tags = tool.tags
      .slice(0, 3)
      .map((tag) => `<span class="tool-tag"># ${U.escapeHtml(tag)}</span>`)
      .join('');

    els.view.innerHTML = `
      <section class="tool-page" style="--accent:${U.escapeHtml(tool.accent)}">
        <div class="tool-page__meta">
          <div class="tool-page__identity">
            <span class="tool-page__icon">${tool.icon}</span>
            <div>
              <p class="tool-page__desc">${U.escapeHtml(tool.description || tool.summary)}</p>
              <div class="tool-page__tags">${tags}</div>
            </div>
          </div>
          <div class="tool-page__actions">
            <span class="category-pill"><i></i>${U.escapeHtml(tool.categoryMeta.label)}</span>
            <button class="favorite-wide ${favorite ? 'is-active' : ''}" type="button" data-app="toggle-favorite" data-id="${U.escapeHtml(tool.id)}"
              aria-pressed="${favorite}" aria-label="${favorite ? '取消收藏' : '收藏'} ${U.escapeHtml(tool.name)}">
              ${Icons.star}<span data-fav-label>${favorite ? '已收藏' : '收藏'}</span>
            </button>
          </div>
        </div>
        <div class="tool-workspace" id="tool-workspace"></div>
      </section>
    `;

    const mountPoint = els.view.querySelector('#tool-workspace');
    const context = createToolContext(tool);

    try {
      const cleanup = tool.mount(mountPoint, context);
      if (typeof cleanup === 'function') state.cleanup = cleanup;
    } catch (error) {
      console.error(`[Lingguang] 工具 "${tool.id}" 挂载失败：`, error);
      mountPoint.innerHTML = `
        <div class="empty-state">
          <span class="empty-state__art">${Icons.alert}</span>
          <h2>这个工具暂时没能启动</h2>
          <p>${U.escapeHtml(error && error.message ? error.message : '未知错误')}</p>
          <div class="empty-state__actions"><a class="btn btn--primary" href="#/">返回工具台</a></div>
        </div>`;
    }

    updateNavActive(state.route);
  }

  function createToolContext(tool) {
    return {
      config: cfg,
      store: Store,
      utils: U,
      icons: Icons,
      tool,
      toast: showToast,
      navigate: go,
      openTool(id) {
        if (Tools.has(id)) go(`#/tool/${id}`);
      },
      refresh() {
        updateCounts();
      }
    };
  }

  function renderNotFound(id) {
    els.view.innerHTML = `
      <div class="empty-state">
        <span class="empty-state__art">${Icons.compass}</span>
        <h2>没有找到这件工具</h2>
        <p>它可能还没有被注册，或者 id 写错了：<code>${U.escapeHtml(id || '')}</code>。回到工具台，看看现有的工具吧。</p>
        <div class="empty-state__actions">
          <a class="btn btn--primary" href="#/">返回工具台 ${Icons.arrowRight}</a>
        </div>
      </div>`;
    updateNavActive(state.route);
  }

  /* ============================================================
     扩展指南
     ============================================================ */

  function renderGuide() {
    const escapedCode = U.escapeHtml(GUIDE_CODE);

    els.view.innerHTML = `
      <section class="guide-hero">
        <div class="guide-hero__copy">
          <p class="eyebrow">MAKE IT YOURS</p>
          <h2>工具台不是一个页面，<br><em>而是一张工作台。</em></h2>
          <p>每多一个念头，就多一件可以自己用的工具。不需要构建工具，不需要后端，一个普通 JavaScript 对象就能接进来。</p>
          <div class="guide-actions">
            <button class="btn btn--primary" type="button" data-app="copy-code" data-copy-target="#tool-code">${Icons.copy}<span>复制工具模板</span></button>
            <a class="btn btn--ghost" href="tools/_template.js" target="_blank" rel="noopener">打开模板文件 ${Icons.external}</a>
          </div>
        </div>
        <div class="guide-hero__mark">${Icons.spark}</div>
      </section>

      <section class="guide-steps">
        <article class="guide-step">
          <span class="guide-step__num">01</span>
          <h3>复制模板</h3>
          <p>把 <code>tools/_template.js</code> 复制成 <code>tools/my-tool.js</code>，从最小的结构开始。</p>
          <span class="guide-step__arrow">${Icons.arrowUpRight}</span>
        </article>
        <article class="guide-step">
          <span class="guide-step__num">02</span>
          <h3>写一个对象</h3>
          <p>起一个唯一的 id，填上名字、图标和分类，再把你的界面写进 mount 里。</p>
          <span class="guide-step__arrow">${Icons.arrowUpRight}</span>
        </article>
        <article class="guide-step">
          <span class="guide-step__num">03</span>
          <h3>挂上一行脚本</h3>
          <p>在 index.html 的工具列表里加一行 script，刷新页面，它就在工具台上了。</p>
          <span class="guide-step__arrow">${Icons.arrowUpRight}</span>
        </article>
      </section>

      <div class="guide-layout">
        <div class="guide-main">
          <section class="guide-card">
            <div class="guide-card__head">
              <div>
                <p class="eyebrow">THE CONTRACT</p>
                <h3>一个工具，长这样</h3>
                <p class="guide-sub">保存为 <code>tools/my-tool.js</code>，再在 <code>index.html</code> 里引入。</p>
              </div>
            </div>
            <div class="code-window">
              <div class="code-window__bar">
                <span class="code-window__dots"><i></i><i></i><i></i></span>
                <span class="code-window__file">tools/my-tool.js</span>
                <button class="code-window__copy" type="button" data-app="copy-code" data-copy-target="#tool-code">${Icons.copy}<span>复制</span></button>
              </div>
              <pre><code id="tool-code">${escapedCode}</code></pre>
            </div>
            <div class="guide-callout">
              ${Icons.info}
              <span>不用打包，不用安装依赖。写完后直接刷新浏览器即可看到新工具。工具台会负责导航、收藏、搜索和主题。</span>
            </div>
          </section>

          <section class="guide-card">
            <div class="guide-card__head">
              <div>
                <p class="eyebrow">PROPERTIES</p>
                <h3>工具对象的字段</h3>
              </div>
            </div>
            <div class="contract-list">
              <div class="contract-row"><span class="contract-key">id</span><span class="contract-desc"><strong>唯一标识。</strong>只用小写字母、数字和连字符，例如 <code>my-tool</code>。路由和收藏都靠它。</span></div>
              <div class="contract-row"><span class="contract-key">name / summary</span><span class="contract-desc"><strong>名字与一句话介绍。</strong>summary 会显示在工具卡片和搜索结果里。</span></div>
              <div class="contract-row"><span class="contract-key">icon / accent</span><span class="contract-desc"><strong>视觉身份。</strong>icon 可以是 <code>icons.spark</code> 之类的内联 SVG，accent 是卡片强调色。</span></div>
              <div class="contract-row"><span class="contract-key">category / tags</span><span class="contract-desc"><strong>归类和搜索词。</strong>category 使用 <code>js/config.js</code> 里的分类 id，tags 用来辅助搜索。</span></div>
              <div class="contract-row"><span class="contract-key">mount(container, ctx)</span><span class="contract-desc"><strong>工具入口。</strong>在这里渲染界面、绑定事件。如果有定时器或全局监听，返回一个清理函数。</span></div>
            </div>
          </section>

          <section class="guide-card">
            <div class="guide-card__head">
              <div>
                <p class="eyebrow">THE CONTEXT</p>
                <h3>ctx 里有什么</h3>
              </div>
            </div>
            <div class="contract-list">
              <div class="contract-row"><span class="contract-key">ctx.toast()</span><span class="contract-desc">显示一条底部提示。支持 <code>{ type: 'info' | 'error', actionLabel, onAction }</code>。</span></div>
              <div class="contract-row"><span class="contract-key">ctx.store</span><span class="contract-desc">本地存储层。用 <code>get / set</code> 保存工具自己的数据，跨刷新保留。</span></div>
              <div class="contract-row"><span class="contract-key">ctx.navigate()</span><span class="contract-desc">跳转页面，传入 hash，例如 <code>ctx.navigate('#/guide')</code>。</span></div>
              <div class="contract-row"><span class="contract-key">ctx.openTool()</span><span class="contract-desc">按 id 打开另一件工具，适合把几个小工具串成工作流。</span></div>
              <div class="contract-row"><span class="contract-key">ctx.utils / ctx.icons</span><span class="contract-desc">转义、复制、日期、下载等小工具，以及全套内联图标。</span></div>
            </div>
          </section>
        </div>

        <aside class="guide-aside">
          <div class="guide-card guide-card--tint">
            <p class="eyebrow">CHECKLIST</p>
            <h4>发布前看一眼</h4>
            <ul class="checklist">
              <li>${Icons.checkCircle}<span>id 没有和其他工具重复</span></li>
              <li>${Icons.checkCircle}<span>定时器和全局事件已经清理</span></li>
              <li>${Icons.checkCircle}<span>文字不会上传到服务器</span></li>
              <li>${Icons.checkCircle}<span>手机上也能正常使用</span></li>
              <li>${Icons.checkCircle}<span>在自己的浏览器里实际点一遍</span></li>
            </ul>
          </div>
          <div class="guide-card">
            <p class="eyebrow">FILES</p>
            <h4>项目地图</h4>
            <div class="file-tree">
              <span><b>index.html</b>      入口与工具清单</span>
              <span><b>css/</b>            设计系统</span>
              <span><b>js/</b>             框架与数据层</span>
              <span><b>tools/</b>          你的工具</span>
              <span>  ├ idea-inbox.js</span>
              <span>  ├ perler-workbench.js</span>
              <span>  ├ savings-jar.js</span>
              <span>  ├ data/</span>
              <span>  ├ _template.js</span>
              <span>  └ my-tool.js  ← 从这里开始</span>
            </div>
            <div class="guide-callout">${Icons.info}<span>灵感与库存默认只保存在当前浏览器。只有主动上传图纸识别时，图片才会发送到配置的视觉模型服务；清理站点数据前记得导出备份。</span></div>
          </div>
        </aside>
      </div>

      <div class="guide-footer-cta">
        <div>
          <h3>现在，去做一件只有你需要的小工具。</h3>
          <p>它可以从一个按钮、一个输入框开始。先有用，再变好。</p>
        </div>
        <a class="btn btn--primary" href="tools/_template.js" target="_blank" rel="noopener">查看完整模板 ${Icons.external}</a>
      </div>
    `;

    updateNavActive(state.route);
  }

  /* ============================================================
     事件
     ============================================================ */

  function bindStaticEvents() {
    els.menuToggle.addEventListener('click', openSidebar);
    els.sidebarClose.addEventListener('click', closeSidebar);
    els.drawerScrim.addEventListener('click', closeSidebar);
    els.themeToggle.addEventListener('click', toggleTheme);
    els.searchTrigger.addEventListener('click', openCommand);
    els.backButton.addEventListener('click', () => {
      const target = state.returnHash && state.returnHash !== location.hash ? state.returnHash : '#/';
      go(target);
    });

    els.view.addEventListener('submit', handleViewSubmit);

    els.categoryNav.addEventListener('click', (event) => {
      const button = event.target.closest('[data-nav-category]');
      if (!button) return;
      state.category = button.dataset.navCategory;
      closeSidebar();
      if (state.route.name !== 'home') {
        go('#/');
      } else {
        renderHome();
        updateNavActive(state.route);
      }
    });

    document.addEventListener('click', handleDocumentClick);

    els.commandLayer.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-command]')) closeCommand();
    });

    els.commandInput.addEventListener('input', () => {
      renderCommandResults(els.commandInput.value);
    });

    els.commandInput.addEventListener('keydown', handleCommandKeydown);

    els.commandResults.addEventListener('click', (event) => {
      const item = event.target.closest('[data-command-index]');
      if (!item) return;
      activateCommand(Number(item.dataset.commandIndex));
    });

    document.addEventListener('keydown', handleGlobalKeydown);

    window.addEventListener('hashchange', handleRoute);

    window.addEventListener('store:ideas', updateCounts);
    window.addEventListener('store:favorites', updateCounts);

    window.addEventListener('beforeunload', teardownTool);
  }

  function handleViewSubmit(event) {
    if (event.target.id !== 'quick-capture') return;
    event.preventDefault();
    const input = event.target.querySelector('#quick-idea');
    const text = input ? input.value.trim() : '';
    if (!text) {
      showToast('先写下一个念头吧', { type: 'info' });
      if (input) input.focus();
      return;
    }
    Store.addIdea(text);
    if (input) {
      input.value = '';
      input.focus();
    }
    showToast('已收进灵感箱');
  }

  function handleDocumentClick(event) {
    const actionNode = event.target.closest('[data-app]');
    if (actionNode) {
      handleAppAction(actionNode, event);
      return;
    }

    // 已经在首页时，点击「全部工具」或品牌不会触发 hashchange，
    // 这里手动清除分类筛选，避免链接看起来失效。
    const homeLink = event.target.closest('a[href="#/"]');
    if (homeLink) {
      closeSidebar();
      if (state.route.name === 'home') {
        event.preventDefault();
        if (state.category !== 'all') {
          state.category = 'all';
          renderHome();
          updateNavActive(state.route);
        }
      }
      return;
    }

    const toolLink = event.target.closest('a[href^="#/tool/"]');
    if (toolLink && state.route.name !== 'tool') {
      state.returnHash = location.hash || '#/';
    }
  }

  function handleAppAction(node, event) {
    const action = node.dataset.app;

    if (action === 'filter') {
      event.preventDefault();
      state.category = node.dataset.category || 'all';
      renderHome();
      updateNavActive(state.route);
      return;
    }

    if (action === 'toggle-favorite') {
      event.preventDefault();
      const id = node.dataset.id;
      const tool = Tools.get(id);
      if (!tool) return;
      const active = Store.toggleFavorite(id);

      document.querySelectorAll(`[data-app="toggle-favorite"][data-id="${id}"]`).forEach((button) => {
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
        button.setAttribute('aria-label', `${active ? '取消收藏' : '收藏'} ${tool.name}`);
        const label = button.querySelector('[data-fav-label]');
        if (label) label.textContent = active ? '已收藏' : '收藏';
      });

      showToast(active ? '已加入收藏' : '已取消收藏');

      if (state.route.name === 'favorites') {
        renderFavorites();
        updateNavActive(state.route);
      }
      return;
    }

    if (action === 'clear-recent') {
      event.preventDefault();
      Store.clearRecent();
      showToast('已清空最近使用记录', { type: 'info' });
      if (state.route.name === 'recent') {
        renderRecent();
        updateNavActive(state.route);
      }
      return;
    }

    if (action === 'copy-code') {
      event.preventDefault();
      const selector = node.dataset.copyTarget;
      const target = selector ? document.querySelector(selector) : null;
      if (!target) {
        showToast('没有找到可复制的内容', { type: 'error' });
        return;
      }
      U.copyText(target.textContent).then((ok) => {
        showToast(ok ? '模板代码已复制' : '复制失败，请手动选择', { type: ok ? 'success' : 'error' });
      });
    }
  }

  function handleGlobalKeydown(event) {
    const isModifier = event.ctrlKey || event.metaKey;

    if (isModifier && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (els.commandLayer.hidden) openCommand();
      else closeCommand();
      return;
    }

    if (event.key === 'Escape') {
      if (!els.commandLayer.hidden) {
        closeCommand();
        return;
      }
      if (document.body.classList.contains('nav-open')) {
        closeSidebar();
        return;
      }
    }

    if (
      event.key === '/' &&
      !isModifier &&
      els.commandLayer.hidden &&
      !isEditable(event.target)
    ) {
      event.preventDefault();
      openCommand();
    }
  }

  function isEditable(node) {
    return Boolean(
      node &&
        (node.tagName === 'INPUT' ||
          node.tagName === 'TEXTAREA' ||
          node.tagName === 'SELECT' ||
          node.isContentEditable)
    );
  }

  /* ============================================================
     命令面板
     ============================================================ */

  function openCommand() {
    state.lastCommandFocus = document.activeElement;
    els.commandLayer.hidden = false;
    document.body.classList.add('command-open');
    els.commandInput.value = '';
    renderCommandResults('');
    window.requestAnimationFrame(() => {
      els.commandInput.focus();
      els.commandInput.select();
    });
  }

  function closeCommand() {
    if (els.commandLayer.hidden) return;
    els.commandLayer.hidden = true;
    document.body.classList.remove('command-open');
    els.commandInput.value = '';
    const last = state.lastCommandFocus;
    state.lastCommandFocus = null;
    if (last && typeof last.focus === 'function' && document.contains(last)) {
      last.focus({ preventScroll: true });
    }
  }

  function scoreTool(tool, query) {
    if (!query) return 1;
    const name = tool.name.toLowerCase();
    const tags = tool.tags.join(' ').toLowerCase();
    const summary = tool.summary.toLowerCase();
    const description = String(tool.description || '').toLowerCase();
    const category = tool.categoryMeta.label.toLowerCase();
    let score = 0;

    if (name === query) score += 120;
    else if (name.startsWith(query)) score += 90;
    else if (name.includes(query)) score += 70;

    if (tags.includes(query)) score += 45;
    if (category.includes(query)) score += 20;
    if (summary.includes(query)) score += 18;
    if (description.includes(query)) score += 8;
    return score;
  }

  function buildCommandItems(query) {
    const normalized = String(query || '').trim().toLowerCase();
    const toolItems = Tools.all()
      .map((tool) => ({ tool, score: scoreTool(tool, normalized) }))
      .filter((entry) => !normalized || entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ tool }) => ({
        kind: 'tool',
        id: tool.id,
        label: tool.name,
        sub: tool.summary,
        meta: tool.categoryMeta.label,
        icon: tool.icon,
        accent: tool.accent
      }));

    const resolvedTheme = document.documentElement.dataset.theme;
    const actions = [
      {
        kind: 'route',
        hash: '#/guide',
        label: '打开扩展指南',
        sub: '了解如何新增一件工具',
        meta: '页面',
        icon: Icons.compass
      },
      {
        kind: 'theme',
        label: resolvedTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式',
        sub: '换一种光线继续工作',
        meta: '外观',
        icon: resolvedTheme === 'dark' ? Icons.sun : Icons.moon
      }
    ].filter((action) => {
      if (!normalized) return true;
      return `${action.label} ${action.sub} ${action.meta}`.toLowerCase().includes(normalized);
    });

    return toolItems.concat(actions);
  }

  function renderCommandResults(query) {
    state.commandItems = buildCommandItems(query);
    state.commandIndex = 0;

    if (!state.commandItems.length) {
      els.commandResults.innerHTML = `
        <div class="command-empty">
          ${Icons.search}
          <strong>没有找到匹配项</strong>
          <span>试试工具名、标签或分类</span>
        </div>`;
      els.commandInput.removeAttribute('aria-activedescendant');
      return;
    }

    els.commandResults.innerHTML = state.commandItems
      .map((item, index) => {
        const style = item.accent ? ` style="--item-accent:${U.escapeHtml(item.accent)}"` : '';
        return `
          <button class="command-item" type="button" role="option" tabindex="-1"
            id="command-option-${index}" data-command-index="${index}" aria-selected="false"${style}>
            <span class="command-item__icon">${item.icon}</span>
            <span class="command-item__text">
              <strong>${U.escapeHtml(item.label)}</strong>
              <small>${U.escapeHtml(item.sub || '')}</small>
            </span>
            <span class="command-item__meta">${U.escapeHtml(item.meta || '')}</span>
            <span class="command-item__enter">↵</span>
          </button>`;
      })
      .join('');

    updateCommandSelection(0, false);
  }

  function updateCommandSelection(index, scroll) {
    if (!state.commandItems.length) return;
    const total = state.commandItems.length;
    state.commandIndex = ((index % total) + total) % total;
    const buttons = els.commandResults.querySelectorAll('[data-command-index]');
    buttons.forEach((button, buttonIndex) => {
      const active = buttonIndex === state.commandIndex;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    const activeButton = els.commandResults.querySelector(`[data-command-index="${state.commandIndex}"]`);
    if (activeButton) {
      els.commandInput.setAttribute('aria-activedescendant', activeButton.id);
      if (scroll) activeButton.scrollIntoView({ block: 'nearest' });
    }
  }

  function handleCommandKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeCommand();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateCommandSelection(state.commandIndex + 1, true);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateCommandSelection(state.commandIndex - 1, true);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      activateCommand(state.commandIndex);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      els.commandInput.focus();
    }
  }

  function activateCommand(index) {
    const item = state.commandItems[index];
    if (!item) return;

    if (item.kind === 'tool') {
      closeCommand();
      go(`#/tool/${item.id}`);
      return;
    }
    if (item.kind === 'route') {
      closeCommand();
      go(item.hash);
      return;
    }
    if (item.kind === 'theme') {
      closeCommand();
      toggleTheme();
    }
  }

  /* ============================================================
     Toast
     ============================================================ */

  function showToast(message, options) {
    const config = typeof options === 'string' ? { type: options } : options || {};
    const type = config.type === 'error' || config.type === 'info' ? config.type : 'success';
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;

    const icon = document.createElement('span');
    icon.className = 'toast__icon';
    icon.innerHTML = type === 'error' ? Icons.alert : type === 'info' ? Icons.info : Icons.check;

    const text = document.createElement('span');
    text.className = 'toast__text';
    text.textContent = message;

    toast.appendChild(icon);
    toast.appendChild(text);

    let timeout = 0;
    const remove = () => {
      window.clearTimeout(timeout);
      if (!toast.isConnected || toast.classList.contains('is-leaving')) return;
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 210);
    };

    if (config.actionLabel && typeof config.onAction === 'function') {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'toast__action';
      action.textContent = config.actionLabel;
      action.addEventListener('click', () => {
        try {
          config.onAction();
        } catch (error) {
          console.error('[Lingguang] Toast 操作失败：', error);
        }
        remove();
      });
      toast.appendChild(action);
    }

    while (els.toastRegion.children.length >= 3) {
      els.toastRegion.firstElementChild.remove();
    }

    els.toastRegion.appendChild(toast);
    timeout = window.setTimeout(remove, config.duration || (config.actionLabel ? 5200 : 3000));
  }

  /* ============================================================
     启动
     ============================================================ */

  init();

  // 暴露一个小的调试 / 扩展入口，方便在控制台查看
  window.Lingguang = {
    config: cfg,
    tools: Tools,
    store: Store,
    refresh() {
      updateCounts();
      handleRoute();
    },
    openTool(id) {
      if (Tools.has(id)) go(`#/tool/${id}`);
    }
  };
})();
