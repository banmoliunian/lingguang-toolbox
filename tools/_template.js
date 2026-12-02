/**
 * 工具模板 · 复制这个文件，开始做你自己的工具
 *
 * 1. 复制为 tools/my-tool.js
 * 2. 修改 id / name / summary / category，并且让 id 保持唯一
 * 3. 在 index.html 的工具脚本区加入：
 *      <script src="tools/my-tool.js"></script>
 * 4. 刷新页面
 */
(function () {
  const { register, icons } = window.Toolbox;

  register({
    id: 'my-tool', // 唯一 id，只用小写字母、数字和连字符
    name: '我的新工具',
    summary: '一句话说明它能帮你做什么。',
    description: '这里可以放更完整的介绍，会显示在工具页顶部。',
    icon: icons.spark, // 也可以换成 icons.lightbulb / icons.braces 等
    accent: '#df6a3d', // 工具卡片上的强调色
    category: 'record', // 使用 js/config.js 里的分类 id
    tags: ['自定义', '实验'],

    /**
     * 工具挂载函数。
     * @param {HTMLElement} container 已经准备好的工具容器
     * @param {object} ctx 工具台提供的能力
     */
    mount(container, ctx) {
      container.innerHTML = `
        <section class="workspace-card">
          <div class="workspace-head">
            <p class="eyebrow">MY TOOL</p>
            <h2 class="workspace-title">你好，工具台</h2>
            <p class="workspace-desc">这是一个最小的工具界面，改这里就好。</p>
          </div>
          <button class="btn btn--primary" type="button" id="my-tool-hello">
            ${icons.spark}<span>点我</span>
          </button>
        </section>
      `;

      const button = container.querySelector('#my-tool-hello');
      button.addEventListener('click', () => {
        ctx.toast('新工具跑起来了');
      });

      // 如果工具里有定时器、全局事件监听或音频，务必在这里清理。
      return () => {
        // window.clearInterval(timer);
        // document.removeEventListener('keydown', handler);
      };
    }
  });
})();
