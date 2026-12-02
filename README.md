# 灵光工具台

一个可以不断长大的个人工具台。把脑洞、常用的小工具和临时想起的念头，收进同一张桌面。

**零构建、离线可用。** 直接双击 `index.html` 就能打开。图纸识别功能需要部署一个轻量的视觉 API，详见下方说明。

![灵光工具台首页](preview.png)

---

## 已经有什么

| 工具 | 作用 |
| --- | --- |
| 灵感速记 | 记下念头、打标签、归档、搜索、导出 JSON；首页的快速记录框与它共用数据 |
| 拼豆工作台 | MARD 221 色库存、缺货预警、图纸识别、作品扣料、流转日志与撤销 |
| 存钱罐 | 存入 / 取出、目标进度、人民币风格纸币堆、存取记录 |

### 拼豆工作台

![拼豆工作台（示例数据）](perler-preview.png)

按 MARD 221 色色卡管理拼豆库存，按 A / B / C / D / E / F / G / H / M 系列折叠浏览。库存流程参考了 [perler-app-personal](https://github.com/banmoliunian/perler-app-personal)，并按当前工具台的结构重写为本地离线版本。

![图纸识别流程（示例图纸）](recognition-preview.png)

- 点击任意色卡即可单独补充、消耗或直接校正数量
- 支持多色快速补货、全选低库存
- 「作品扣料」支持上传拼豆图纸，自动识别图例中的色号和数量
- 识别结果会先填入可编辑清单，核对无误后才扣库存
- 可设置缺货预警线，顶部会列出最紧缺的颜色
- 库存操作都有流转记录，补货、消耗、扣料和校正可以撤销
- 支持导出 / 导入 JSON 备份
- 库存数据只保存在当前浏览器的 `localStorage` 中

### 存钱罐

![存钱罐（示例数据）](savings-preview.png)

- 存入和取出都会记录，并自动更新存款总额
- 金额按 100 / 50 / 20 / 10 / 5 / 1 元面额拆分
- 六种面额都使用中国印钞造币官方图样库中带“图样”水印的图片：100 红、50 绿、20 棕、10 蓝、5 紫、1 绿
- 按张数真实展开：200 元就是两张错开的 100 元，不是一张图贴一个 ×2
- 同一面额有多张时会逐张错位、带不同角度，像把钱摊在桌上
- 张数特别多时只渲染前 5 张，具体数量看下方明细
- 可以设置存钱目标，显示百分比和还差多少
- 支持备注、快速金额和撤销上一笔
- 数据只保存在当前浏览器的 `localStorage` 中

人民币图样的来源和公开使用提醒写在 [assets/rmb/SOURCE.md](assets/rmb/SOURCE.md)。这些图片仅用于个人存钱可视化，公开部署或商用前请先确认《人民币图样使用管理办法》的要求。

框架能力：

- 工具注册制，新增工具只需要一个 JS 文件 + 一行 `<script>`
- 全局搜索（`Ctrl / Cmd + K`），支持工具名、描述、标签、分类
- 收藏、最近使用、按分类筛选
- 明暗主题，跟随系统或手动切换
- 工具数据存在浏览器 `localStorage`；只有主动上传图纸识别时，图片才会发送到配置的视觉模型服务
- 响应式布局，手机也能用
- 统一的按钮、表单、卡片、代码块设计系统，工具可以复用

---

## 打开方式

### 最简单

双击 `index.html`。

所有脚本都是普通 `<script>`，不依赖模块加载或网络请求，`file://` 下也能运行。

> 图纸识别例外：它需要 `/api/analyze-image` 服务和视觉模型 Key。直接双击打开时，库存、补货、手动作业扣料都正常，只是「上传图纸识别」不可用。

### 本地服务器（可选）

如果习惯用本地服务：

```bash
python -m http.server 8080
```

然后访问 `http://localhost:8080`。

> 注意：`file://` 和 `http://localhost` 属于不同的存储来源，灵感、库存、收藏等数据不会自动互通。

---

## 目录结构

```text
.
├── index.html              # 页面骨架 + 工具脚本清单
├── css/
│   └── style.css           # 设计系统与全部样式
├── js/
│   ├── config.js           # 名称、分类、文案等全局配置
│   ├── icons.js            # 内联 SVG 图标库
│   ├── utils.js            # 转义、日期、复制、下载等工具
│   ├── store.js            # localStorage 数据层
│   ├── toolbox.js          # 工具注册中心
│   └── app.js              # 路由、首页、搜索、收藏、渲染
├── assets/
│   └── rmb/                # 官方人民币 WebP 图样与来源说明
├── tools/
│   ├── idea-inbox.js
│   ├── perler-workbench.js  # 拼豆工作台
│   ├── savings-jar.js       # 存钱罐
│   ├── data/
│   │   └── mard-palette.js  # MARD 221 色色卡
│   └── _template.js        # 新工具模板
├── api/
│   └── analyze-image.js    # Vercel 图纸识别接口
├── lib/
│   └── vision.js           # 视觉模型调用与结果解析
├── netlify/
│   └── functions/
│       └── analyze-image.mjs
├── vercel.json
├── netlify.toml
├── .env.example
└── README.md
```

---

## 新增一个工具

### 1. 复制模板

把 `tools/_template.js` 复制为 `tools/my-tool.js`，比如 `tools/random-picker.js`。

### 2. 写一个工具对象

```js
(function () {
  const { register, icons } = window.Toolbox;

  register({
    id: 'random-picker',            // 唯一，小写字母 / 数字 / 连字符
    name: '随机抽一个',
    summary: '选择困难的时候，把决定交给随机。',
    description: '更完整的介绍，会显示在工具页顶部。',
    icon: icons.spark,              // 也可以是 icons.lightbulb 等
    accent: '#df6a3d',              // 卡片强调色
    category: 'record',             // 使用 js/config.js 里的分类 id
    tags: ['随机', '选择'],

    mount(container, ctx) {
      container.innerHTML = `
        <section class="workspace-card">
          <div class="workspace-head">
            <p class="eyebrow">RANDOM</p>
            <h2 class="workspace-title">今天吃什么？</h2>
          </div>
          <button class="btn btn--primary" id="pick" type="button">抽一个</button>
          <p id="result" class="workspace-desc"></p>
        </section>
      `;

      const button = container.querySelector('#pick');
      const result = container.querySelector('#result');
      button.addEventListener('click', () => {
        const choices = ['面', '饭', '饺子', '沙拉'];
        result.textContent = choices[Math.floor(Math.random() * choices.length)];
        ctx.toast('决定了');
      });

      // 离开工具时的清理函数（可选）
      return () => {};
    }
  });
})();
```

### 3. 在 `index.html` 里挂上

找到这段：

```html
<script src="tools/idea-inbox.js"></script>
<script src="tools/data/mard-palette.js"></script>
<script src="tools/perler-workbench.js"></script>
```

加一行：

```html
<script src="tools/random-picker.js"></script>
```

刷新页面，新工具就会出现在卡片、搜索结果和分类里。

---

## 工具对象契约

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 唯一标识。建议 `[a-z0-9-]`，会进入 URL hash |
| `name` | 是 | 工具名 |
| `summary` | 是 | 一句话介绍，显示在卡片和搜索里 |
| `description` | 否 | 更长的介绍，显示在工具页 |
| `icon` | 否 | 内联 SVG 字符串，默认 `icons.spark` |
| `accent` | 否 | 强调色，默认橙色 `#df6a3d` |
| `category` | 否 | 分类 id，默认「其他」 |
| `tags` | 否 | 字符串数组，用于搜索 |
| `mount` | 是 | `mount(container, ctx)`，返回可选的清理函数 |

### `ctx` 提供什么

```js
ctx.toast('已保存');                         // 底部提示
ctx.toast('已删除', {
  type: 'info',
  actionLabel: '撤销',
  onAction: () => restore()
});
ctx.store.get('my-key', defaultValue);       // 读本地数据
ctx.store.set('my-key', value);              // 写本地数据
ctx.navigate('#/guide');                     // 跳转
ctx.openTool('idea-inbox');                  // 按 id 打开另一个工具
ctx.utils.copyText(text);                    // 复制
ctx.utils.download(name, content, mime);     // 下载
ctx.icons;                                   // 图标库
ctx.config;                                  // 全局配置
```

**记得清理。** 如果工具用了 `setInterval`、`setTimeout`、`document.addEventListener`、`window` 监听或 Web Audio，在 `mount` 末尾返回一个函数，把资源关掉。工具台在切换路由时会调用它。

---

## 数据存在哪里

统一使用 `localStorage`，前缀是 `lingguang.`：

| key | 内容 |
| --- | --- |
| `lingguang.ideas` | 灵感列表 |
| `lingguang.favorites` | 收藏的工具 id |
| `lingguang.recent` | 最近使用记录 |
| `lingguang.theme` | 主题偏好 |
| `lingguang.perler-inventory` | 拼豆库存、预警线、流转日志 |
| `lingguang.savings-jar` | 存钱罐余额、目标、存取记录 |

重要数据（比如灵感）建议偶尔用工具里的导出按钮备份。清理浏览器站点数据会一起清掉。

---

## 改名字、改分类

打开 `js/config.js`：

```js
window.APP_CONFIG = Object.freeze({
  name: '灵光',
  fullName: '灵光工具台',
  tagline: '把一闪而过的念头，做成趁手的工具。',
  // ...
});
```

分类也在这里：

```js
categories: [
  { id: 'record', label: '记录', color: '#df6a3d' },
  { id: 'craft', label: '手作', color: '#c26a4a' }
]
```

新增分类后，工具里把 `category` 改成对应 `id` 即可。没有在配置里声明的分类也会自动出现在侧栏，只是会使用默认颜色。

---

## 部署与图纸识别

静态页面本身可以放在任何地方，但**图纸识别需要 `/api/analyze-image` 这个服务端接口**，因为它要安全地保存视觉模型 Key。推荐部署到 Vercel；Netlify 也提供了对应函数。

### 方式 A：Vercel（推荐）

1. 把整个目录上传到 GitHub，或直接用 Vercel 导入这个目录。
2. Framework Preset 选 **Other**，Build Command 留空，Output Directory 填 `.`。
3. 在 Project Settings → Environment Variables 添加一个 Key，例如：
   - `DEEPSEEK_API_KEY`（推荐，使用 `deepseek-flash` 视觉模型）
   - 或 `ZHIPU_API_KEY`
   - 或 `QWEN_API_KEY`
   - 或 `OPENAI_API_KEY`
4. 部署后访问分配的域名。`api/analyze-image.js` 会自动成为 `/api/analyze-image`。
5. `vercel.json` 已把函数超时设置为 60 秒。

### 方式 B：Netlify

1. 导入目录，Build Command 留空，Publish directory 填 `.`。
2. 函数目录已经通过 `netlify.toml` 指向 `netlify/functions`。
3. 在 Site configuration → Environment variables 添加 Key。
4. 建议把 `VISION_TIMEOUT_MS` 设为 `22000`，避免超过 Netlify 函数时长限制。
5. `netlify.toml` 会把 `/api/analyze-image` 重写到 Netlify Function，前端代码不用改。

### 模型配置

`lib/vision.js` 使用 OpenAI 兼容的 Chat Completions 格式，按以下顺序选择服务：

| 配置 | 默认接口 | 默认模型 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | `https://api.deepseek.com` | `deepseek-flash` |
| `ZHIPU_API_KEY` | `https://open.bigmodel.cn/api/paas/v4` | `glm-5v-turbo` |
| `QWEN_API_KEY` | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-vl-max` |
| `OPENAI_API_KEY` | `https://api.openai.com/v1` | `gpt-4o-mini` |
| `VISION_API_KEY` + `VISION_BASE_URL` + `VISION_MODEL` | 自定义 | 自定义 |

可选变量：

- `VISION_MODEL`：覆盖默认模型
- `VISION_BASE_URL`：覆盖接口地址
- `VISION_PROVIDER`：显式指定 `deepseek` / `zhipu` / `qwen` / `openai` / `custom`
- `VISION_TIMEOUT_MS`：调用视觉模型的超时时间

DeepSeek 的官方视觉能力由 `deepseek-flash` 提供，支持 Base64 图片，格式与 OpenAI Chat Completions 兼容，详见 [DeepSeek Vision 文档](https://api-docs.deepseek.com/guides/vision/)。注意它会在推理前把图片缩放到约 1300×1300 的像素量；如果图纸很大、图例文字很小，建议先裁剪到图例区域再上传，识别会更稳。

可参考 [.env.example](.env.example)。**不要把 Key 写进 `js/config.js` 或任何前端文件。**

### 识别流程与隐私

1. 浏览器先把图片缩放到最长边 2400px，并压缩到 4MB 以内。
2. 只有点击「识别图纸」时，图片才会发到你部署的 `/api/analyze-image`。
3. 服务端把图片转发给视觉模型，不把图片写入磁盘或数据库。
4. 服务端只返回色号和数量；前端对照 MARD 221 色校验。
5. 结果先填入扣料清单，**必须点击「确认扣减」才会动库存**。
6. 识别不确定或数量不对时，可以直接在清单里改。

**安全提醒：** `/api/analyze-image` 本身没有内置登录鉴权，任何拿到接口地址的人都可以调用并消耗你的模型额度。公开部署时建议开启 Vercel Deployment Protection、Netlify 访问控制，或只把地址留给自己使用。

### 接口格式

```http
POST /api/analyze-image
Content-Type: application/json

{ "imageDataUrl": "data:image/jpeg;base64,..." }
```

返回：

```json
{
  "items": [{ "id": "A1", "count": 150 }],
  "ignored": [],
  "notes": "",
  "provider": "zhipu",
  "model": "glm-5v-turbo"
}
```

> 识别准确率取决于图纸清晰度和图例是否完整。如果图例太小，建议先裁剪到图例区域再上传。测试时最好准备一张实际图纸截图。

---

## 静态部署

如果不需要图纸识别，只使用灵感速记和拼豆库存/手动扣料，也可以直接放到 GitHub Pages、任意静态服务器或 NAS。把整个目录上传即可，不需要构建命令。

---

## 设计说明

- 奶油纸张底色 + 深绿侧栏 + 朱砂橙强调色
- 标题使用中文宋体，正文使用系统无衬线
- 卡片、圆角、细边框和低饱和阴影，避免工具页显得「后台管理系统」
- 暗色模式不是简单反色，重新调过背景层级、对比度和代码高亮
- 动效克制，并尊重 `prefers-reduced-motion`

---

## 下一步可以做什么

- 给工具增加排序 / 拖拽
- 数据导入与跨设备同步
- 把常用工具固定到首页顶部
- 增加全局快捷动作（新灵感、补货）
- 单独的工具设置页

这张工作台先交给你。下一个工具，从 `_template.js` 开始。
