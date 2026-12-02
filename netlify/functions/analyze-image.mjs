import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { analyzeImage } = require('../../lib/vision.js');

export default async (request) => {
  if (request.method !== 'POST') {
    return Response.json({ error: '只允许 POST 请求' }, { status: 405 });
  }

  let body;
  try {
    body = await request.json();
  } catch (error) {
    return Response.json({ error: '请求内容不是合法 JSON' }, { status: 400 });
  }

  try {
    const result = await analyzeImage(body || {});
    return Response.json(result, {
      headers: {
        'Cache-Control': 'no-store'
      }
    });
  } catch (error) {
    console.error('[analyze-image]', error.message);
    return Response.json(
      {
        error: error.message || '图纸识别失败',
        code: error.code || 'ANALYZE_FAILED'
      },
      {
        status: error.status || 500,
        headers: {
          'Cache-Control': 'no-store'
        }
      }
    );
  }
};
