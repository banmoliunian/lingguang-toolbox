(function () {
  const { register, icons } = window.Toolbox;
  const { escapeHtml, relativeDate, copyText, download, dateKey } = window.Utils;

  register({
    id: 'idea-inbox',
    name: '灵感速记',
    summary: '把一闪而过的念头先接住，再慢慢整理成工具。',
    description: '一个轻量的灵感收件箱：随时记下、打标签、归档，也能一键导出成 JSON。首页的「灵感暂存」与这里共用同一份数据。',
    icon: icons.lightbulb,
    accent: '#df6a3d',
    category: 'record',
    tags: ['灵感', '笔记', '收件箱'],

    mount(container, ctx) {
      const Store = ctx.store;
      let filter = 'all';
      let keyword = '';

      container.innerHTML = `
        <div class="idea-layout">
          <aside class="workspace-card idea-composer">
            <div class="workspace-head">
              <p class="eyebrow">QUICK CAPTURE</p>
              <h2 class="workspace-title">记下这一刻</h2>
              <p class="workspace-desc">不用完整，不用正确。先让念头落下来。</p>
            </div>
            <form id="idea-form" class="idea-form" autocomplete="off">
              <textarea id="idea-text" class="textarea idea-textarea" maxlength="500" placeholder="现在脑子里冒出了什么？&#10;&#10;一个想做的工具、一个奇怪的观察、一句想留住的话…" aria-label="灵感内容"></textarea>
              <div class="idea-form__foot">
                <input id="idea-tag" class="input" type="text" maxlength="16" placeholder="标签（可选）" aria-label="标签">
                <button class="btn btn--primary" type="submit">
                  ${icons.plus}<span>收进灵感箱</span>
                </button>
              </div>
            </form>
            <div class="idea-composer__hint"><kbd>Ctrl</kbd><span>+</span><kbd>Enter</kbd><span>快速保存</span></div>
          </aside>

          <section class="idea-main" aria-label="灵感列表">
            <div class="idea-toolbar">
              <div class="segmented" id="idea-filters" role="tablist" aria-label="筛选灵感">
                <button class="is-active" type="button" role="tab" aria-selected="true" data-filter="all">全部 <span data-count="all">0</span></button>
                <button type="button" role="tab" aria-selected="false" data-filter="open">待整理</button>
                <button type="button" role="tab" aria-selected="false" data-filter="done">已归档</button>
              </div>
              <div class="idea-toolbar__right">
                <label class="mini-search">
                  ${icons.search}
                  <input id="idea-search" type="search" placeholder="搜索灵感" aria-label="搜索灵感">
                </label>
                <button class="btn btn--ghost btn--sm" id="idea-export" type="button" title="导出全部灵感">
                  ${icons.download}<span>导出</span>
                </button>
              </div>
            </div>
            <div class="idea-list" id="idea-list"></div>
          </section>
        </div>
      `;

      const form = container.querySelector('#idea-form');
      const textarea = container.querySelector('#idea-text');
      const tagInput = container.querySelector('#idea-tag');
      const searchInput = container.querySelector('#idea-search');
      const list = container.querySelector('#idea-list');
      const filters = container.querySelector('#idea-filters');

      function items() {
        const all = Store.getIdeas();
        const query = keyword.trim().toLowerCase();
        return all.filter((idea) => {
          if (filter === 'open' && idea.done) return false;
          if (filter === 'done' && !idea.done) return false;
          if (!query) return true;
          return `${idea.text} ${idea.tag || ''}`.toLowerCase().includes(query);
        });
      }

      function updateCounts() {
        const all = Store.getIdeas();
        const allNode = container.querySelector('[data-count="all"]');
        if (allNode) allNode.textContent = all.length;
      }

      function emptyState() {
        if (keyword.trim()) {
          return `
            <div class="empty-inline">
              <span class="empty-inline__icon">${icons.search}</span>
              <h3>没有找到相关灵感</h3>
              <p>换一个关键词，或清空搜索再看看。</p>
            </div>`;
        }
        if (filter === 'done') {
          return `
            <div class="empty-inline">
              <span class="empty-inline__icon">${icons.archive}</span>
              <h3>还没有归档的灵感</h3>
              <p>整理完的灵感会安静地待在这里。</p>
            </div>`;
        }
        if (filter === 'open') {
          return `
            <div class="empty-inline">
              <span class="empty-inline__icon">${icons.checkCircle}</span>
              <h3>已经清空啦</h3>
              <p>所有灵感都整理完了，去泡杯茶吧。</p>
            </div>`;
        }
        return `
          <div class="empty-inline">
            <span class="empty-inline__icon">${icons.sparkles}</span>
            <h3>第一条灵感，往往是最好的开始</h3>
            <p>在左边写点什么。它不必有用，先被记住就好。</p>
          </div>`;
      }

      function itemHTML(idea) {
        const tag = idea.tag
          ? `<span class="idea-tag"># ${escapeHtml(idea.tag)}</span>`
          : '';
        return `
          <article class="idea-item ${idea.done ? 'is-done' : ''}" data-id="${idea.id}">
            <button class="idea-check" type="button" data-act="toggle" data-id="${idea.id}" aria-label="${idea.done ? '移回待整理' : '归档这条灵感'}" title="${idea.done ? '移回待整理' : '归档'}">
              ${idea.done ? icons.check : icons.circle}
            </button>
            <div class="idea-item__body">
              <p class="idea-item__text">${escapeHtml(idea.text)}</p>
              <div class="idea-item__meta">
                <span>${relativeDate(idea.createdAt)}</span>
                ${tag}
                ${idea.done ? '<span class="idea-done-label">已归档</span>' : ''}
              </div>
            </div>
            <div class="idea-item__actions">
              <button class="icon-btn" type="button" data-act="copy" data-id="${idea.id}" title="复制内容" aria-label="复制这条灵感">${icons.copy}</button>
              <button class="icon-btn icon-btn--danger" type="button" data-act="delete" data-id="${idea.id}" title="删除" aria-label="删除这条灵感">${icons.trash}</button>
            </div>
          </article>`;
      }

      function renderList() {
        const visible = items();
        list.innerHTML = visible.length ? visible.map(itemHTML).join('') : emptyState();
        updateCounts();
      }

      function submitIdea() {
        const text = textarea.value.trim();
        if (!text) {
          ctx.toast('先写点什么吧', { type: 'info' });
          textarea.focus();
          return;
        }
        Store.addIdea(text, tagInput.value);
        textarea.value = '';
        tagInput.value = '';
        filter = 'all';
        keyword = '';
        searchInput.value = '';
        filters.querySelectorAll('button').forEach((button) => {
          const active = button.dataset.filter === 'all';
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-selected', String(active));
        });
        textarea.focus();
        ctx.toast('已收进灵感箱');
      }

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        submitIdea();
      });

      textarea.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          submitIdea();
        }
      });

      filters.addEventListener('click', (event) => {
        const button = event.target.closest('[data-filter]');
        if (!button) return;
        filter = button.dataset.filter;
        filters.querySelectorAll('button').forEach((item) => {
          const active = item === button;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-selected', String(active));
        });
        renderList();
      });

      searchInput.addEventListener('input', () => {
        keyword = searchInput.value;
        renderList();
      });

      list.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-act]');
        if (!button) return;
        const id = button.dataset.id;
        const idea = Store.getIdeas().find((entry) => entry.id === id);
        if (!idea) return;

        if (button.dataset.act === 'toggle') {
          Store.updateIdea(id, { done: !idea.done });
          ctx.toast(idea.done ? '已移回待整理' : '已归档');
        }

        if (button.dataset.act === 'copy') {
          const ok = await copyText(idea.text);
          ctx.toast(ok ? '灵感已复制' : '复制失败，请手动选择文本', { type: ok ? 'success' : 'error' });
        }

        if (button.dataset.act === 'delete') {
          const removed = Store.removeIdea(id);
          if (!removed) return;
          ctx.toast('已删除这条灵感', {
            type: 'info',
            actionLabel: '撤销',
            onAction: () => Store.restoreIdea(removed)
          });
        }
      });

      container.querySelector('#idea-export').addEventListener('click', () => {
        const ideas = Store.getIdeas();
        if (!ideas.length) {
          ctx.toast('灵感箱还是空的', { type: 'info' });
          return;
        }
        download(`灵感箱-${dateKey()}.json`, JSON.stringify(ideas, null, 2), 'application/json;charset=utf-8');
        ctx.toast(`已导出 ${ideas.length} 条灵感`);
      });

      const onIdeasChanged = () => renderList();
      window.addEventListener('store:ideas', onIdeasChanged);

      renderList();

      return () => {
        window.removeEventListener('store:ideas', onIdeasChanged);
      };
    }
  });
})();
