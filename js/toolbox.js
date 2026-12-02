/**
 * 工具注册中心。
 *
 * 每个工具都是一个普通对象，调用 Toolbox.register 接入。
 * 工具脚本在 index.html 中、app.js 之前加载即可。
 */
(function () {
  const config = window.APP_CONFIG || {};
  const categories = Array.isArray(config.categories) ? config.categories : [];
  const registry = new Map();
  const order = [];

  function categoryOf(id) {
    return (
      categories.find((category) => category.id === id) || {
        id: id || 'other',
        label: '其他',
        color: '#7b8580'
      }
    );
  }

  function normalize(tool) {
    return {
      id: tool.id,
      name: tool.name || '未命名工具',
      summary: tool.summary || '',
      description: tool.description || tool.summary || '',
      icon: tool.icon || window.Icons.spark,
      accent: tool.accent || '#df6a3d',
      category: tool.category || 'other',
      tags: Array.isArray(tool.tags) ? tool.tags.filter(Boolean).map(String) : [],
      mount: typeof tool.mount === 'function' ? tool.mount : null,
      categoryMeta: categoryOf(tool.category)
    };
  }

  function register(tool) {
    if (!tool || !tool.id) {
      console.error('[Toolbox] 工具缺少 id，注册失败。', tool);
      return null;
    }
    if (!/^[a-z0-9-]+$/.test(tool.id)) {
      console.warn(`[Toolbox] 建议使用小写字母、数字和连字符作为 id：${tool.id}`);
    }
    if (registry.has(tool.id)) {
      console.warn(`[Toolbox] 工具 id 重复，已跳过：${tool.id}`);
      return registry.get(tool.id);
    }
    if (!tool.mount) {
      console.error(`[Toolbox] 工具 "${tool.id}" 缺少 mount 方法，注册失败。`);
      return null;
    }

    const normalized = normalize(tool);
    registry.set(normalized.id, normalized);
    order.push(normalized.id);
    return normalized;
  }

  function all() {
    return order.map((id) => registry.get(id)).filter(Boolean);
  }

  window.Toolbox = {
    register,
    get(id) {
      return registry.get(id) || null;
    },
    has(id) {
      return registry.has(id);
    },
    all,
    count() {
      return registry.size;
    },
    categories() {
      return categories;
    },
    categoryOf,
    icons: window.Icons
  };
})();
