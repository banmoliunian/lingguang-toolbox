/**
 * 本地数据层。
 * 所有内容都在浏览器 localStorage 中，刷新不丢；清空浏览器数据会丢。
 * 工具里可以直接使用 window.Store。
 */
(function () {
  const prefix = (window.APP_CONFIG && window.APP_CONFIG.storagePrefix) || 'lingguang.';
  const memory = new Map();

  function read(key, fallback) {
    const storageKey = prefix + key;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) return JSON.parse(raw);
    } catch (error) {
      // 隐私模式或存储被禁用时，退回内存存储
    }
    return memory.has(key) ? memory.get(key) : fallback;
  }

  function write(key, value) {
    memory.set(key, value);
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    } catch (error) {
      // 忽略写入失败，至少当前页面仍可用
    }
  }

  function emit(name, detail) {
    try {
      window.dispatchEvent(new CustomEvent(`store:${name}`, { detail }));
    } catch (error) {
      // CustomEvent 不可用时静默降级
    }
  }

  function normalizeIdeas(value) {
    return Array.isArray(value) ? value.filter((item) => item && item.id && item.text) : [];
  }

  const Store = {
    prefix,

    get(key, fallback) {
      return read(key, fallback);
    },

    set(key, value) {
      write(key, value);
      return value;
    },

    remove(key) {
      memory.delete(key);
      try {
        localStorage.removeItem(prefix + key);
      } catch (error) {
        // 忽略
      }
    },

    /* ---------------- 灵感箱 ---------------- */

    getIdeas() {
      return normalizeIdeas(read('ideas', []));
    },

    saveIdeas(ideas) {
      const normalized = normalizeIdeas(ideas).slice(0, 1000);
      write('ideas', normalized);
      emit('ideas', { ideas: normalized });
      return normalized;
    },

    addIdea(text, tag) {
      const body = String(text || '').trim();
      if (!body) return null;
      const idea = {
        id: window.Utils.uid('idea'),
        text: body.slice(0, 500),
        tag: String(tag || '').replace(/^#/, '').trim().slice(0, 16),
        done: false,
        createdAt: Date.now()
      };
      const ideas = [idea, ...this.getIdeas()];
      this.saveIdeas(ideas);
      return idea;
    },

    updateIdea(id, patch) {
      let updated = null;
      const ideas = this.getIdeas().map((idea) => {
        if (idea.id !== id) return idea;
        updated = { ...idea, ...patch, updatedAt: Date.now() };
        return updated;
      });
      if (updated) this.saveIdeas(ideas);
      return updated;
    },

    removeIdea(id) {
      const ideas = this.getIdeas();
      const removed = ideas.find((idea) => idea.id === id) || null;
      if (!removed) return null;
      this.saveIdeas(ideas.filter((idea) => idea.id !== id));
      return removed;
    },

    restoreIdea(idea) {
      if (!idea || !idea.id) return;
      const ideas = this.getIdeas().filter((item) => item.id !== idea.id);
      this.saveIdeas([idea, ...ideas]);
    },

    /* ---------------- 收藏 ---------------- */

    getFavorites() {
      const value = read('favorites', []);
      return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
    },

    isFavorite(id) {
      return this.getFavorites().includes(id);
    },

    toggleFavorite(id) {
      const favorites = this.getFavorites();
      const exists = favorites.includes(id);
      const next = exists ? favorites.filter((item) => item !== id) : [id, ...favorites];
      write('favorites', next);
      emit('favorites', { favorites: next, id, active: !exists });
      return !exists;
    },

    /* ---------------- 最近使用 ---------------- */

    getRecent() {
      const value = read('recent', []);
      if (!Array.isArray(value)) return [];
      return value.filter((item) => item && typeof item.id === 'string' && typeof item.at === 'number').slice(0, 8);
    },

    touchRecent(id) {
      const recent = this.getRecent().filter((item) => item.id !== id);
      recent.unshift({ id, at: Date.now() });
      const next = recent.slice(0, 8);
      write('recent', next);
      return next;
    },

    clearRecent() {
      write('recent', []);
      emit('recent', { recent: [] });
    },

    /* ---------------- 数据导出 ---------------- */

    exportData() {
      return {
        app: 'lingguang-toolbox',
        version: 1,
        exportedAt: new Date().toISOString(),
        ideas: this.getIdeas(),
        favorites: this.getFavorites(),
        recent: this.getRecent()
      };
    },

    resetAll() {
      const keys = ['ideas', 'favorites', 'recent', 'theme', 'perler-inventory', 'savings-jar'];
      keys.forEach((key) => this.remove(key));
      emit('reset', {});
    }
  };

  window.Store = Store;
})();
