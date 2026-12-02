'use strict';

const { analyzeImage } = require('../lib/vision.js');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: '只允许 POST 请求' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (error) {
      res.status(400).json({ error: '请求内容不是合法 JSON' });
      return;
    }
  }

  try {
    const result = await analyzeImage(body || {});
    res.status(200).json(result);
  } catch (error) {
    const status = error.status || 500;
    console.error('[analyze-image]', error.message);
    res.status(status).json({
      error: error.message || '图纸识别失败',
      code: error.code || 'ANALYZE_FAILED'
    });
  }
};

module.exports.config = { maxDuration: 60 };
