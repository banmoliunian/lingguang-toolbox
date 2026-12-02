'use strict';

const MAX_IMAGE_CHARS = 5_200_000;
const MAX_ITEMS = 400;

const PROMPT = `你是一个拼豆图纸识别器。用户上传了一张拼豆图纸，请读取图纸里的“用料清单 / 图例 / Legend”，提取色号和数量。

色号格式通常是：一个大写字母 + 1~2 位数字，例如 A1、H7、B12、M15。系列字母包括 A、B、C、D、E、F、G、H、M。
数量通常写在色号旁边或同一行，例如：x 150、×150、150颗、150。

任务：
1. 只读取图例/用料清单里的“色号 → 总数量”，不要统计网格里每一颗豆子的重复出现。
2. 如果图纸没有独立图例，请根据图纸上的色号标注和可见的统计信息推断每种色号的最终总数量；不要输出网格中重复的单项。
3. 忽略坐标尺数字、标题、日期、总用豆数、作者、图片边框等无关数字。
4. 每个色号只能输出一次，count 必须是整数。
5. 看不清或不确定的色号可以省略，绝对不要猜测。

只返回合法 JSON，不要 Markdown、不要代码块、不要解释：
{"items":[{"id":"A1","count":150},{"id":"H7","count":20}],"notes":""}`;

function httpError(message, status, code) {
  const error = new Error(message);
  error.status = status || 500;
  if (code) error.code = code;
  return error;
}

function normalizeId(value) {
  return String(value || '')
    .replace(/[\uFF01-\uFF5E]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .toUpperCase()
    .replace(/[\s\-_]/g, '');
}

function parseCount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.floor(value);
  const normalized = String(value == null ? '' : value)
    .replace(/[\uFF10-\uFF19]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[,\s]/g, '');
  const match = normalized.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function normalizeItems(rawItems) {
  const map = new Map();
  const ignored = [];
  const items = Array.isArray(rawItems) ? rawItems : [];

  items.slice(0, MAX_ITEMS * 2).forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const id = normalizeId(item.id || item.color || item.colorId || item.code);
    const count = parseCount(item.count ?? item.quantity ?? item.num ?? item.amount);

    if (!/^[A-HM]\d{1,2}$/.test(id) || !Number.isFinite(count) || count <= 0) {
      if (id || count) ignored.push(id || String(item.count || ''));
      return;
    }

    const existing = map.get(id);
    // 同一个色号重复出现时取较大值，避免模型把图例读两遍导致数量翻倍。
    if (!existing || count > existing.count) {
      map.set(id, { id, count: Math.min(count, 9_999_999) });
    }
  });

  const sorted = Array.from(map.values()).sort((a, b) => {
    if (a.id[0] !== b.id[0]) return a.id[0].localeCompare(b.id[0]);
    return Number(a.id.slice(1)) - Number(b.id.slice(1));
  });

  return { items: sorted.slice(0, MAX_ITEMS), ignored: ignored.slice(0, 30) };
}

function contentToText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('\n');
  }
  return '';
}

function extractJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw httpError('视觉模型返回了空内容，请重试', 502, 'EMPTY_RESPONSE');
  }

  let cleaned = text
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstObject = cleaned.indexOf('{');
  const firstArray = cleaned.indexOf('[');
  const lastObject = cleaned.lastIndexOf('}');
  const lastArray = cleaned.lastIndexOf(']');
  let start = -1;
  let end = -1;

  if (firstArray !== -1 && (firstObject === -1 || firstArray < firstObject)) {
    start = firstArray;
    end = lastArray;
  } else if (firstObject !== -1) {
    start = firstObject;
    end = lastObject;
  }

  if (start !== -1 && end > start) cleaned = cleaned.slice(start, end + 1);

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    throw httpError('视觉模型返回的内容不是合法 JSON，请重试', 502, 'INVALID_JSON');
  }

  if (Array.isArray(parsed)) return { items: parsed, notes: '' };
  if (!parsed || typeof parsed !== 'object') {
    throw httpError('视觉模型返回的数据格式不正确', 502, 'INVALID_RESPONSE');
  }
  return {
    items: Array.isArray(parsed.items) ? parsed.items : [],
    notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 500) : ''
  };
}

function resolveConfig() {
  const env = process.env;
  const explicit = String(env.VISION_PROVIDER || '').trim().toLowerCase();
  const genericKey = env.VISION_API_KEY;

  let provider = explicit;
  if (!provider) {
    if (genericKey) provider = 'custom';
    else if (env.DEEPSEEK_API_KEY) provider = 'deepseek';
    else if (env.ZHIPU_API_KEY) provider = 'zhipu';
    else if (env.QWEN_API_KEY) provider = 'qwen';
    else if (env.OPENAI_API_KEY) provider = 'openai';
  }

  if (!provider) {
    throw httpError(
      '识别服务还没有配置视觉模型 Key。请在部署环境设置 DEEPSEEK_API_KEY、ZHIPU_API_KEY、QWEN_API_KEY 或 VISION_API_KEY。',
      503,
      'NOT_CONFIGURED'
    );
  }

  const defaults = {
    deepseek: {
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      key: env.DEEPSEEK_API_KEY
    },
    zhipu: {
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-5v-turbo',
      key: env.ZHIPU_API_KEY
    },
    qwen: {
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-vl-max',
      key: env.QWEN_API_KEY
    },
    openai: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      key: env.OPENAI_API_KEY
    },
    custom: {
      baseUrl: '',
      model: '',
      key: ''
    }
  };

  if (!defaults[provider]) {
    throw httpError(`不支持的视觉服务：${provider}`, 500, 'BAD_PROVIDER');
  }

  const base = defaults[provider];
  const key = genericKey || base.key;
  const baseUrl = String(env.VISION_BASE_URL || base.baseUrl || '').replace(/\/$/, '');
  const model = String(env.VISION_MODEL || base.model || '').trim();

  if (!key) {
    throw httpError(`识别服务缺少 ${provider} 的 API Key`, 503, 'MISSING_KEY');
  }
  if (!baseUrl) {
    throw httpError('识别服务缺少 VISION_BASE_URL', 503, 'MISSING_BASE_URL');
  }
  if (!model) {
    throw httpError('识别服务缺少 VISION_MODEL', 503, 'MISSING_MODEL');
  }

  return {
    provider,
    key,
    baseUrl,
    model,
    endpoint: /\/chat\/completions$/.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`
  };
}

function normalizeImage(payload) {
  let dataUrl = payload.imageDataUrl || payload.image || '';
  if (!dataUrl && payload.base64Raw && payload.mimeType) {
    dataUrl = `data:${payload.mimeType};base64,${payload.base64Raw}`;
  }

  if (typeof dataUrl !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/i.test(dataUrl)) {
    throw httpError('请上传 PNG、JPG 或 WebP 格式的图纸', 400, 'BAD_IMAGE');
  }
  if (dataUrl.length > MAX_IMAGE_CHARS) {
    throw httpError('图片太大了，请压缩到 4MB 以内再试', 413, 'IMAGE_TOO_LARGE');
  }
  return dataUrl;
}

async function analyzeImage(payload) {
  const image = normalizeImage(payload || {});
  const config = resolveConfig();
  const timeout = Math.min(55_000, Math.max(5_000, Number(process.env.VISION_TIMEOUT_MS) || 45_000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  let response;
  try {
    response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.key}`
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: PROMPT },
              { type: 'image_url', image_url: { url: image } }
            ]
          }
        ],
        temperature: 0.1,
        max_tokens: 4000
      }),
      signal: controller.signal
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw httpError('视觉模型响应超时，请重试或换一张更小的图片', 504, 'TIMEOUT');
    }
    throw httpError(`无法连接视觉服务：${error.message}`, 502, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
  }

  const rawText = await response.text();
  let data = null;
  try {
    data = JSON.parse(rawText);
  } catch (error) {
    // 保留错误响应给下面统一处理
  }

  if (!response.ok) {
    const providerMessage =
      (data && data.error && (data.error.message || data.error.code)) ||
      (data && data.message) ||
      rawText.slice(0, 300) ||
      `HTTP ${response.status}`;
    throw httpError(`视觉服务返回错误：${providerMessage}`, response.status >= 500 ? 502 : 400, 'PROVIDER_ERROR');
  }

  const content = data && data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : '';
  const parsed = extractJson(contentToText(content));
  const normalized = normalizeItems(parsed.items);

  return {
    items: normalized.items,
    ignored: normalized.ignored,
    notes: parsed.notes || '',
    provider: config.provider,
    model: config.model
  };
}

module.exports = {
  analyzeImage,
  resolveConfig,
  normalizeItems,
  extractJson,
  PROMPT
};
