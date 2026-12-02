/**
 * 灵光工具台 · 全局配置
 *
 * 想改名、换分类，只改这里即可。
 * 这里不存放任何私人数据，数据都在浏览器 localStorage 中。
 */
window.APP_CONFIG = Object.freeze({
  name: '灵光',
  fullName: '灵光工具台',
  englishName: 'LINGGUANG',
  tagline: '把一闪而过的念头，做成趁手的工具。',
  description: '一个可以不断长大的个人工具台。灵感、专注、文本、数据、设计，都收进同一张桌面。',
  version: '1.0.0',
  storagePrefix: 'lingguang.',

  // 工具分类：id 会被工具对象引用，color 用于卡片与侧栏
  categories: [
    { id: 'record', label: '记录', color: '#df6a3d' },
    { id: 'craft', label: '手作', color: '#c26a4a' },
    { id: 'savings', label: '储蓄', color: '#4f7d61' }
  ],

  // 首屏快速记录框的占位提示
  capturePlaceholder: '比如：一个能自动整理会议纪要的小工具…',

  greetings: {
    dawn: '夜深了',
    morning: '早上好',
    noon: '中午好',
    afternoon: '下午好',
    evening: '晚上好'
  }
});
