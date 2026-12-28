/**
 * 随手记 - 极简零依赖 Node.js 后端
 * 功能：
 *  1. 托管前端静态文件（HTML / CSS / JS / PWA 图标）
 *  2. 访问密码保护（HMAC 签名 Token，重启服务不掉登录）
 *  3. 云端数据同步（原子写入 data/store.json + 每日自动备份）
 *  4. 订单截图智能识别代理（调用智谱 GLM-4V 视觉模型，隐藏 API Key）
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createUnifiedAuth } = require('./unified-auth');

const ROOT = __dirname;
loadEnvFile(path.join(ROOT, '.env'));

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const APP_PASSWORD = (process.env.APP_PASSWORD || '').trim();
const TOKEN_SECRET =
  (process.env.TOKEN_SECRET || '').trim() ||
  crypto.createHash('sha256').update(`suishouji:${APP_PASSWORD || 'local'}`).digest('hex');

const ZHIPU_API_KEY = (process.env.ZHIPU_API_KEY || '').trim();
const ZHIPU_MODEL = (process.env.ZHIPU_MODEL || 'glm-4v-flash').trim();
const ZHIPU_BASE_URL = (
  process.env.ZHIPU_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
).trim();

const SILICONFLOW_API_KEY = (process.env.SILICONFLOW_API_KEY || '').trim();
const SILICONFLOW_ASR_MODEL = (
  process.env.SILICONFLOW_ASR_MODEL || 'FunAudioLLM/SenseVoiceSmall'
).trim();
const SILICONFLOW_ASR_URL = (
  process.env.SILICONFLOW_ASR_URL || 'https://api.siliconflow.cn/v1/audio/transcriptions'
).trim();

const DATA_DIR = path.join(ROOT, 'data');
const BACKUP_DIR = path.join(ROOT, 'backups');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const unifiedAuth = createUnifiedAuth({
  appRoot: ROOT,
  fallbackPassword: APP_PASSWORD,
  fallbackUsername: process.env.APP_USERNAME || 'cangyue',
});

const ALLOWED_CATEGORIES = new Set([
  'drink', 'groceries', 'food', 'transport', 'travel', 'sports',
  'fun', 'digital', 'shopping', 'housing', 'daily', 'health',
  'study', 'pets', 'social', 'other'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

// ---------- .env Loader ----------
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

// ---------- Auth Helpers ----------
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createToken() {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!APP_PASSWORD) return true;
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number(data.exp) > Date.now();
  } catch (_) {
    return false;
  }
}

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAuth(req, res) {
  if (!unifiedAuth.isRequestAuthed(req)) {
    sendJson(res, 401, { error: '请先登录统一账号解锁' });
    return false;
  }
  return true;
}

// ---------- Storage Helpers ----------
function readStore() {
  if (!fs.existsSync(STORE_FILE)) {
    return { expenses: [], settings: { budget: 0, theme: 'blue' }, updatedAt: 0 };
  }
  try {
    const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    return {
      expenses: Array.isArray(data.expenses) ? data.expenses : [],
      settings: data.settings && typeof data.settings === 'object' ? data.settings : { budget: 0, theme: 'blue' },
      updatedAt: Number(data.updatedAt || 0)
    };
  } catch (_) {
    return { expenses: [], settings: { budget: 0, theme: 'blue' }, updatedAt: 0 };
  }
}

function backupDaily(content) {
  const today = getTodayStr();
  const backupPath = path.join(BACKUP_DIR, `store-${today}.json`);
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, content, 'utf8');
  }
  // Retain up to 30 daily backups
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('store-') && f.endsWith('.json'))
      .sort();
    while (files.length > 30) {
      const oldest = files.shift();
      fs.unlinkSync(path.join(BACKUP_DIR, oldest));
    }
  } catch (_) {
    // ignore cleanup errors
  }
}

function writeStore(payload) {
  const sanitizedExpenses = Array.isArray(payload.expenses)
    ? payload.expenses
        .map((i) => {
          if (!i || typeof i !== 'object') return null;
          const price = Math.round(Number(i.price) * 100) / 100;
          const date = String(i.date || '').trim();
          const name = String(i.name || '').trim().slice(0, 80);
          if (!name || !Number.isFinite(price) || price <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return null;
          }
          return {
            id: String(i.id || `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).slice(0, 64),
            name,
            price,
            category: ALLOWED_CATEGORIES.has(i.category) ? i.category : 'other',
            date,
            note: String(i.note || '').trim().slice(0, 200),
            createdAt: Number(i.createdAt) || Date.now()
          };
        })
        .filter(Boolean)
    : [];
  const rawSettings = payload.settings && typeof payload.settings === 'object' ? payload.settings : {};
  const normalized = {
    expenses: sanitizedExpenses,
    settings: {
      budget: Math.max(0, Number(rawSettings.budget) || 0),
      theme: typeof rawSettings.theme === 'string' ? rawSettings.theme.slice(0, 32) : 'blue'
    },
    updatedAt: Date.now()
  };
  const json = JSON.stringify(normalized, null, 2);
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, json, 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
  backupDaily(json);
  return normalized;
}

// ---------- HTTP Helpers ----------
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大，请减少图片数量或压缩后再试'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (_) {
        reject(new Error('JSON 格式错误'));
      }
    });
    req.on('error', reject);
  });
}

// ---------- Zhipu GLM-4V Order Screenshot Recognition ----------
function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractJsonArray(text) {
  const cleaned = String(text || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  try {
    const direct = JSON.parse(cleaned);
    if (Array.isArray(direct)) return direct;
    if (direct && Array.isArray(direct.items)) return direct.items;
    if (direct && Array.isArray(direct.orders)) return direct.orders;
  } catch (_) {
    // fallback bracket scan
  }
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start !== -1 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1));
  }
  return [];
}

async function recognizeSingleImage(dataUrl, today) {
  const prompt = `你是一个专业的记账订单识别助手。请仔细查看这张购物软件订单记录截图（淘宝/京东/拼多多/美团/饿了么/微信支付/支付宝账单等），提取图中【所有实际已付款】的消费订单。

严格规则：
1. 忽略“已取消”、“交易关闭”、“已退款”、“退款成功”、“待付款”的订单。
2. 金额必须取【实付款 / 实付 / 合计支付】金额，忽略划线原价、满减优惠金额。
3. name 请精简到 2～14 个字，能一眼看懂买了什么（例如“瑞幸生椰拿铁”、“猫粮2kg”、“蓝牙耳机”）。
4. date 格式为 YYYY-MM-DD；如果截图里没有具体年份，默认为今年；如果完全没显示日期，填 "${today}"。
5. category 只能从以下 ID 中选最贴切的一个：
   drink(饮品), groceries(买菜/生鲜/水果/超市), food(餐饮/外卖), transport(交通/打车/地铁), travel(旅行/机票/酒店), sports(运动/健身), fun(娱乐/电影/游戏), digital(数码/电子/订阅), shopping(购物/服饰/美妆), housing(居家/房租/水电), daily(日用/话费/理发), health(医疗/药品), study(学习/书籍), pets(宠物), social(人情/红包), other(其他)。
6. 只返回合法 JSON 数组，不要输出任何解释或多余文字。格式示例：
[{"name":"蓝牙耳机","price":129.9,"date":"${today}","category":"digital"}]`;

  const resp = await fetch(ZHIPU_BASE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ZHIPU_API_KEY}`
    },
    body: JSON.stringify({
      model: ZHIPU_MODEL,
      temperature: 0.1,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: dataUrl } }
          ]
        }
      ]
    })
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`视觉模型接口调用失败 (${resp.status}) ${errText.slice(0, 180)}`);
  }

  const data = await resp.json();
  const replyText =
    data &&
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content;

  const rawItems = extractJsonArray(replyText);
  return rawItems
    .map((item) => {
      const price = Math.round(Number(item.price) * 100) / 100;
      if (!Number.isFinite(price) || price <= 0) return null;
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || ''))
        ? String(item.date)
        : today;
      const category = ALLOWED_CATEGORIES.has(item.category) ? item.category : 'other';
      const name = String(item.name || '').trim().slice(0, 24) || '订单支出';
      return { name, price, date: dateStr, category };
    })
    .filter(Boolean);
}

async function recognizeOrdersFromImages(images) {
  if (!ZHIPU_API_KEY) {
    throw new Error('云端识别服务尚未配置完成，请联系管理员');
  }
  const urls = images
    .map((img) => (typeof img === 'string' ? img : img && img.dataUrl))
    .filter((u) => u && u.startsWith('data:image/'));

  if (urls.length === 0) {
    throw new Error('没有接收到有效的图片');
  }

  const today = getTodayStr();
  const allItems = [];
  const seen = new Set();
  const errors = [];

  for (let i = 0; i < urls.length; i++) {
    try {
      // 逐张调用，确保免费档 glm-4v-flash 每张图都能完整识别不漏单
      const items = await recognizeSingleImage(urls[i], today);
      for (const it of items) {
        const key = `${it.date}|${it.price.toFixed(2)}|${it.name.toLowerCase().replace(/\s+/g, '')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        allItems.push(it);
      }
    } catch (err) {
      errors.push(`第 ${i + 1} 张失败：${err.message}`);
    }
  }

  if (allItems.length === 0 && errors.length === urls.length) {
    throw new Error(errors[0] || '识别失败');
  }

  return {
    items: allItems,
    totalImages: urls.length,
    failedCount: errors.length,
    errors
  };
}

// ---------- SiliconFlow SenseVoiceSmall ASR ----------
function guessAudioExt(mimeType) {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'mp4';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'webm';
}

async function transcribeAudio(audioBase64, mimeType) {
  if (!SILICONFLOW_API_KEY) {
    throw new Error('云端语音服务尚未配置，请在服务器 .env 中填入 SILICONFLOW_API_KEY');
  }
  const cleanB64 = String(audioBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanB64) {
    throw new Error('未收到有效音频数据');
  }
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length < 256) {
    throw new Error('录音时间太短，请按住或说话时间长一点');
  }
  const safeMime = String(mimeType || 'audio/mp4').split(';')[0].trim() || 'audio/mp4';
  const ext = guessAudioExt(safeMime);

  const form = new FormData();
  form.append('model', SILICONFLOW_ASR_MODEL);
  form.append('file', new Blob([buffer], { type: safeMime }), `recording.${ext}`);

  const resp = await fetch(SILICONFLOW_ASR_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SILICONFLOW_API_KEY}`
    },
    body: form
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`语音识别接口失败 (${resp.status}) ${errText.slice(0, 160)}`);
  }

  const data = await resp.json();
  // 去掉 SenseVoice 可能返回的 <|zh|><|NEUTRAL|> 等富文本标记
  const text = String(data && data.text ? data.text : '')
    .replace(/<\|[^|]*\|>/g, '')
    .trim();
  return text;
}

// ---------- Static File Server ----------
function serveStatic(req, res, urlPath) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath);
  } catch (_) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const segments = cleanPath.split('/').filter(Boolean);
  // 禁止访问任何隐藏文件/目录（.env/.git/.gitignore 等）及内部目录/源码
  if (
    segments.some((s) => s.startsWith('.') || s === '..') ||
    cleanPath.startsWith('/data/') ||
    cleanPath.startsWith('/backups/') ||
    cleanPath.startsWith('/deploy/') ||
    cleanPath === '/server.js' ||
    cleanPath === '/unified-auth.js' ||
    cleanPath === '/package.json'
  ) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  const filePath = path.join(ROOT, path.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, ''));
  if (!filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=86400'
    });
    res.end(data);
  });
}

// ---------- Router ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      const acc = unifiedAuth.loadAccount();
      const authed = unifiedAuth.isRequestAuthed(req);
      sendJson(res, 200, {
        ok: true,
        mode: 'cloud',
        version: 'v1.2.1',
        authRequired: unifiedAuth.isPasswordRequired(acc),
        authenticated: authed,
        user: authed ? unifiedAuth.publicUser(acc) : null,
        ocrConfigured: Boolean(ZHIPU_API_KEY),
        model: ZHIPU_MODEL,
        asrConfigured: Boolean(SILICONFLOW_API_KEY),
        asrModel: SILICONFLOW_ASR_MODEL
      });
      return;
    }

    if (await unifiedAuth.handleAccountRoutes(req, res, pathname, req.method)) {
      return;
    }

    if (pathname === '/api/data' && req.method === 'GET') {
      if (!requireAuth(req, res)) return;
      sendJson(res, 200, readStore());
      return;
    }

    if (pathname === '/api/data' && req.method === 'PUT') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req, 5 * 1024 * 1024);
      const saved = writeStore(body);
      sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt, count: saved.expenses.length });
      return;
    }

    if (pathname === '/api/ocr-orders' && req.method === 'POST') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req, 20 * 1024 * 1024);
      const images = Array.isArray(body.images) ? body.images.slice(0, 12) : [];
      if (images.length === 0) {
        sendJson(res, 400, { error: '请先选择至少一张订单截图' });
        return;
      }
      const result = await recognizeOrdersFromImages(images);
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (pathname === '/api/asr' && req.method === 'POST') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req, 10 * 1024 * 1024);
      const text = await transcribeAudio(body.audioBase64, body.mimeType);
      sendJson(res, 200, { ok: true, text });
      return;
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    sendJson(res, 500, { error: err.message || '服务器内部错误' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`随手记后端已启动: http://${HOST}:${PORT}`);
  console.log(`- 访问密码保护: ${APP_PASSWORD ? '已开启' : '未设置（建议在 .env 中设置 APP_PASSWORD）'}`);
  console.log(`- 截图识别 API: ${ZHIPU_API_KEY ? `已配置 (${ZHIPU_MODEL})` : '未配置（请在 .env 中填入 ZHIPU_API_KEY）'}`);
  console.log(`- 语音转写 API: ${SILICONFLOW_API_KEY ? `已配置 (${SILICONFLOW_ASR_MODEL})` : '未配置（请在 .env 中填入 SILICONFLOW_API_KEY）'}`);
});
